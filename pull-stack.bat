@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Fidelia POS - Pull dari GitHub dan Deploy Stack
chcp 65001 >nul

rem Selalu bekerja dari folder script ini.
cd /d "%~dp0"

set "REMOTE=origin"
set "BRANCH=main"
set "RESET_MODE=0"
set "DO_START=1"
set "AFTER=?"
set "BEFORE=?"

:parse_args
if "%~1"=="" goto args_done
if /i "%~1"=="--reset" (
    set "RESET_MODE=1"
    shift
    goto parse_args
)
if /i "%~1"=="--hard" (
    set "RESET_MODE=1"
    shift
    goto parse_args
)
if /i "%~1"=="--no-start" (
    set "DO_START=0"
    shift
    goto parse_args
)
if /i "%~1"=="--pull-only" (
    set "DO_START=0"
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
for /f "tokens=1,* delims==" %%A in ("%~1") do (
    if /i "%%A"=="--branch" set "BRANCH=%%B"
    if /i "%%A"=="--remote" set "REMOTE=%%B"
)
if /i "%~1"=="-h" goto usage
if /i "%~1"=="--help" goto usage
echo [ERROR] Argumen tidak dikenal: %~1
goto usage_fail

:args_done
echo ====================================================
echo    FIDELIA POS - PULL DARI GITHUB ^& DEPLOY STACK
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

rem --- Validasi Docker hanya bila stack akan dijalankan ---------------------------
if "!DO_START!"=="1" (
    where docker >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] Docker belum terinstall di komputer ini.
        echo Silakan install Docker Desktop: https://www.docker.com/products/docker-desktop/
        goto fail
    )
    docker info >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] Docker Desktop belum berjalan. Buka Docker Desktop lalu ulangi.
        goto fail
    )
    docker compose version >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] "docker compose" tidak tersedia. Perbarui Docker Desktop.
        goto fail
    )
)

rem --- 1. Ambil update dari GitHub ------------------------------------------------
echo [1/4] Mengambil update dari !REMOTE!/!BRANCH! ...
git fetch --prune "!REMOTE!"
if errorlevel 1 (
    echo [ERROR] git fetch gagal. Periksa koneksi internet dan akses ke GitHub.
    goto fail
)

git rev-parse --verify --quiet "!REMOTE!/!BRANCH!" >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Branch "!REMOTE!/!BRANCH!" tidak ditemukan di remote.
    goto fail
)

set "DIRTY="
for /f "delims=" %%L in ('git status --porcelain -uno') do set "DIRTY=1"
if defined DIRTY (
    if "!RESET_MODE!"=="1" (
        echo     Perubahan lokal disimpan ke git stash ...
        git stash push --include-untracked -m "pull-stack autostash" >nul
        if errorlevel 1 (
            echo [ERROR] Gagal menyimpan perubahan lokal ke stash.
            goto fail
        )
        echo     Pulihkan kapan saja dengan: git stash pop
    ) else (
        git status --short -uno
        echo [ERROR] Ada perubahan lokal yang belum di-commit.
        echo         Commit dan push dulu dengan push-main.bat, atau jalankan
        echo         pull-stack.bat --reset untuk menyimpan ke git stash.
        goto fail
    )
)

for /f "delims=" %%H in ('git rev-parse --short HEAD') do set "BEFORE=%%H"

git merge --ff-only "!REMOTE!/!BRANCH!" >nul 2>nul
if errorlevel 1 (
    if "!RESET_MODE!"=="1" (
        echo     Riwayat lokal berbeda - dipaksa sama dengan !REMOTE!/!BRANCH!.
        git reset --hard "!REMOTE!/!BRANCH!"
        if errorlevel 1 (
            echo [ERROR] git reset --hard gagal.
            goto fail
        )
    ) else (
        echo [ERROR] Riwayat lokal berbeda dari !REMOTE!/!BRANCH!.
        echo         Jalankan pull-stack.bat --reset, atau selesaikan manual:
        echo         git rebase !REMOTE!/!BRANCH!
        goto fail
    )
)

for /f "delims=" %%H in ('git rev-parse --short HEAD') do set "AFTER=%%H"

if "!BEFORE!"=="!AFTER!" (
    echo     Sudah paling baru, commit !AFTER!.
) else (
    echo     Update !BEFORE! -^> !AFTER!:
    git log --oneline "!BEFORE!..HEAD"
)

if "!DO_START!"=="0" (
    echo.
    echo Selesai - hanya pull, container tidak diubah.
    goto done
)

rem --- 2. Build dan restart stack -------------------------------------------------
if not exist ".env" (
    echo     File .env belum ada - menjalankan start.bat untuk membuat rahasia awal.
    call "%~dp0start.bat"
    exit /b !ERRORLEVEL!
)

echo [2/4] Build dan restart stack Docker Compose ...
docker compose up -d --build --remove-orphans
if errorlevel 1 (
    echo [ERROR] Gagal menyalakan container. Periksa pesan di atas.
    echo Bantuan: docker compose logs --tail=80
    goto fail
)

rem --- 3. Tunggu backend sehat ----------------------------------------------------
echo [3/4] Menunggu backend sehat, migrasi database dan inisialisasi awal ...
set "FRONTEND_PORT=5173"
set "BACKEND_PORT=8080"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"FRONTEND_PORT=" ".env"`) do set "FRONTEND_PORT=%%B"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"BACKEND_PORT=" ".env"`) do set "BACKEND_PORT=%%B"

set /a TRIES=0
:wait_loop
set /a TRIES+=1
set "HEALTH="
set "CID="
set "HTTP_OK=0"
for /f "delims=" %%C in ('docker compose ps -q backend 2^>nul') do set "CID=%%C"
if defined CID (
    for /f "delims=" %%S in ('docker inspect -f "{{if .State.Health}}{{.State.Health.Status}}{{end}}" !CID! 2^>nul') do set "HEALTH=%%S"
)
curl -fsS --max-time 3 "http://127.0.0.1:!BACKEND_PORT!/health" >nul 2>nul
if not errorlevel 1 set "HTTP_OK=1"
if "!HEALTH!"=="healthy" if "!HTTP_OK!"=="1" goto wait_ready
if !TRIES! geq 60 goto wait_fail
timeout /t 2 /nobreak >nul
goto wait_loop

:wait_fail
echo [ERROR] Backend belum sehat setelah 120 detik.
echo Jalankan "docker compose logs --tail=80 backend" untuk melihat penyebabnya.
goto fail

:wait_ready
echo [4/4] Selesai. Stack sudah memakai kode terbaru.
echo ====================================================
echo    STACK FIDELIA POS BERHASIL DIPERBARUI
echo ====================================================
echo    Commit : !AFTER!  -  !REMOTE!/!BRANCH!
echo    Web    : http://localhost:!FRONTEND_PORT!
echo    API    : http://127.0.0.1:!BACKEND_PORT!
echo ====================================================
echo Cek status : docker compose ps
echo Lihat log  : docker compose logs -f backend
goto done

:usage
echo Fidelia POS - pull-stack.bat
echo.
echo Mengambil commit terbaru dari GitHub lalu membangun ulang dan me-restart
echo stack Docker Compose - postgres, backend, frontend.
echo.
echo Pemakaian: pull-stack.bat [opsi]
echo.
echo Opsi:
echo   --no-start         Hanya pull kode, container tidak disentuh.
echo   --reset            Paksa sama dengan remote. Perubahan lokal disimpan
echo                      dulu ke git stash, lalu hard reset ke remote.
echo   --branch ^<nama^>   Branch remote yang diambil, default main.
echo   --remote ^<nama^>   Remote git yang dipakai, default origin.
echo   -h, --help         Tampilkan bantuan ini.
echo.
echo Variabel lingkungan REMOTE dan BRANCH sama seperti opsi di atas.
echo.
echo Catatan: kalau .env belum ada, script ini menjalankan start.bat lebih
echo dulu untuk membuat rahasia awal dan build pertama.
echo.
pause
exit /b 0

:usage_fail
pause
exit /b 2

:done
pause
exit /b 0

:fail
pause
exit /b 1
