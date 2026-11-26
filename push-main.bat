@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Fidelia POS - Push ke GitHub main
chcp 65001 >nul

rem Selalu bekerja dari folder script ini.
cd /d "%~dp0"

set "REMOTE=origin"
set "BRANCH=main"
set "MSG="
set "DRY_RUN=0"
set "BEHIND=0"

:parse_args
if "%~1"=="" goto args_done
if /i "%~1"=="--dry-run" (
    set "DRY_RUN=1"
    shift
    goto parse_args
)
if /i "%~1"=="--branch" (
    set "BRANCH=%~2"
    shift
    shift
    goto parse_args
)
if /i "%~1"=="--remote" (
    set "REMOTE=%~2"
    shift
    shift
    goto parse_args
)
if /i "%~1"=="-m" (
    set "MSG=%~2"
    shift
    shift
    goto parse_args
)
if /i "%~1"=="--message" (
    set "MSG=%~2"
    shift
    shift
    goto parse_args
)
if /i "%~1"=="-h" goto usage
if /i "%~1"=="--help" goto usage
for /f "tokens=1,* delims==" %%A in ("%~1") do (
    if /i "%%A"=="--branch" set "BRANCH=%%B"
    if /i "%%A"=="--remote" set "REMOTE=%%B"
)
if defined MSG (
    set "MSG=!MSG! %~1"
) else (
    set "MSG=%~1"
)
shift
goto parse_args

:args_done
echo ====================================================
echo       FIDELIA POS - PUSH PERUBAHAN KE GITHUB
echo ====================================================

rem --- Validasi git ---------------------------------------------------------------
git rev-parse --is-inside-work-tree >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Folder ini bukan repository git.
    goto fail
)

git remote get-url "!REMOTE!" >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Remote "!REMOTE!" tidak ditemukan.
    goto fail
)

git symbolic-ref -q HEAD >nul 2>nul
if errorlevel 1 (
    echo [ERROR] HEAD sedang detached. Jalankan: git checkout !BRANCH!
    goto fail
)

rem --- Jangan pernah meng-commit file rahasia walau .gitignore salah -------------
git ls-files --error-unmatch .env >nul 2>nul
if not errorlevel 1 (
    echo [ERROR] File .env terlacak git. Hapus dari index dulu:
    echo         git rm --cached .env
    goto fail
)

git ls-files --error-unmatch backend/.env >nul 2>nul
if not errorlevel 1 (
    echo [ERROR] File backend/.env terlacak git. Hapus dari index dulu:
    echo         git rm --cached backend/.env
    goto fail
)

git diff --cached --name-only | findstr /l /e /c:".env" >nul
if not errorlevel 1 (
    echo [ERROR] Ada file .env yang ter-stage. Batalkan dengan:
    echo         git restore --staged .env
    goto fail
)

if "!DRY_RUN!"=="1" (
    echo [DRY RUN] Tidak ada yang diubah. Perubahan saat ini:
    git status --short
    if "!MSG!"=="" (
        echo Pesan commit: otomatis - Update Fidelia POS tanggal jam
    ) else (
        echo Pesan commit: !MSG!
    )
    echo Tujuan push : !REMOTE!/!BRANCH!
    goto done_now
)

rem --- 1. Stage dan commit --------------------------------------------------------
echo [1/4] Menambahkan perubahan - git add -A ...
git add -A
if errorlevel 1 (
    echo [ERROR] git add gagal.
    goto fail
)

git diff --cached --quiet
if errorlevel 1 goto do_commit
echo     Tidak ada perubahan baru untuk di-commit.
goto after_commit

:do_commit
if "!MSG!"=="" set "MSG=Update Fidelia POS %DATE% %TIME%"
git commit -m "!MSG!"
if errorlevel 1 (
    echo [ERROR] Commit gagal. Periksa git config user.name dan user.email.
    goto fail
)
set "LASTCOMMIT="
for /f "delims=" %%L in ('git log -1 --oneline') do set "LASTCOMMIT=%%L"
echo     Commit dibuat: !LASTCOMMIT!

:after_commit
rem --- 2. Selaraskan dengan remote ------------------------------------------------
echo [2/4] Sinkronisasi dengan !REMOTE!/!BRANCH! ...
git fetch --prune "!REMOTE!"
if errorlevel 1 (
    echo [ERROR] git fetch gagal. Periksa koneksi internet dan akses ke GitHub.
    goto fail
)

git rev-parse --verify --quiet "!REMOTE!/!BRANCH!" >nul 2>nul
if errorlevel 1 (
    echo     Branch !REMOTE!/!BRANCH! belum ada di remote, ini push pertama.
    goto do_push
)

for /f "delims=" %%N in ('git rev-list --count "HEAD..!REMOTE!/!BRANCH!"') do set "BEHIND=%%N"
if !BEHIND! leq 0 (
    echo     Sudah sejalan dengan !REMOTE!/!BRANCH!.
    goto do_push
)

echo     Remote lebih maju !BEHIND! commit - rebase otomatis ...
git rebase --autostash "!REMOTE!/!BRANCH!"
if errorlevel 1 (
    git rebase --abort >nul 2>nul
    echo [ERROR] Rebase konflik. Selesaikan manual:
    echo         git rebase !REMOTE!/!BRANCH!
    echo         lalu jalankan lagi push-main.bat
    goto fail
)
echo     Rebase selesai.

:do_push
rem --- 3. Push ke GitHub ----------------------------------------------------------
echo [3/4] Push ke !REMOTE!/!BRANCH! ...
git push "!REMOTE!" HEAD:!BRANCH!
if errorlevel 1 (
    echo [ERROR] Push ditolak. Coba:
    echo         git fetch !REMOTE!
    echo         git pull --rebase !REMOTE! !BRANCH!
    echo         lalu jalankan lagi push-main.bat
    echo Bila masalah kredensial, login dulu dengan: gh auth login
    goto fail
)

rem --- 4. Ringkasan ---------------------------------------------------------------
set "HEADC=?"
for /f "delims=" %%H in ('git rev-parse --short HEAD') do set "HEADC=%%H"
echo [4/4] Selesai.
echo ====================================================
echo    PERUBAHAN SUDAH TERKIRIM KE GITHUB
echo ----------------------------------------------------
echo    Branch : !BRANCH!
echo    Commit : !HEADC!
echo ====================================================
echo Riwayat terakhir:
git log --oneline -3
echo ====================================================
goto done

:usage
echo Fidelia POS - push-main.bat
echo.
echo Menambahkan semua perubahan dengan git add -A, membuat commit,
echo menyelaraskan dengan remote melalui rebase bila perlu, lalu push ke
echo branch main di GitHub.
echo.
echo Pemakaian: push-main.bat [opsi] [pesan commit]
echo.
echo Opsi:
echo   -m, --message "teks"  Pesan commit. Tanpa opsi ini dipakai pesan
echo                         otomatis "Update Fidelia POS tanggal jam".
echo   --dry-run             Hanya menampilkan perubahan dan pesan commit,
echo                         tanpa mengubah index, commit, atau remote.
echo   --branch ^<nama^>      Branch tujuan di GitHub, default main.
echo   --remote ^<nama^>      Remote git yang dipakai, default origin.
echo   -h, --help            Tampilkan bantuan ini.
echo.
echo Variabel lingkungan REMOTE dan BRANCH sama seperti opsi di atas.
echo.
echo Script menolak jalan bila file rahasia .env ikut terlacak git.
echo Bila push ditolak karena kredensial, login dulu dengan gh auth login.
echo.
pause
exit /b 0

:done_now
pause
exit /b 0

:done
pause
exit /b 0

:fail
pause
exit /b 1
