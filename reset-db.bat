@echo off
setlocal EnableExtensions EnableDelayedExpansion
title Fidelia POS - Reset Database
chcp 65001 >nul

rem Selalu bekerja dari folder script ini.
cd /d "%~dp0"

set "MODE=schema"
set "WITH_UPLOADS=0"
set "DO_BACKUP=1"
set "BACKUP_DIR=backups"
set "ASSUME_YES=0"
set "DRY_RUN=0"
set "BACKUP_FILE="
set "DB_USER=postgres"
set "DB_NAME=fidelia-pos"

:parse_args
if "%~1"=="" goto args_done
if /i "%~1"=="--volume" (
    set "MODE=volume"
    shift
    goto parse_args
)
if /i "%~1"=="--hard" (
    set "MODE=volume"
    shift
    goto parse_args
)
if /i "%~1"=="--schema" (
    set "MODE=schema"
    shift
    goto parse_args
)
if /i "%~1"=="--soft" (
    set "MODE=schema"
    shift
    goto parse_args
)
if /i "%~1"=="--with-uploads" (
    set "WITH_UPLOADS=1"
    shift
    goto parse_args
)
if /i "%~1"=="--no-backup" (
    set "DO_BACKUP=0"
    shift
    goto parse_args
)
if /i "%~1"=="--backup-dir" (
    set "BACKUP_DIR=%~2"
    shift
    shift
    goto parse_args
)
if /i "%~1"=="-y" (
    set "ASSUME_YES=1"
    shift
    goto parse_args
)
if /i "%~1"=="--dry-run" (
    set "DRY_RUN=1"
    shift
    goto parse_args
)
if /i "%~1"=="--yes" (
    set "ASSUME_YES=1"
    shift
    goto parse_args
)
if /i "%~1"=="-h" goto usage
if /i "%~1"=="--help" goto usage
for /f "tokens=1,* delims==" %%A in ("%~1") do (
    if /i "%%A"=="--backup-dir" set "BACKUP_DIR=%%B"
)
echo [ERROR] Argumen tidak dikenal: %~1
goto usage_fail

:args_done
rem --- Validasi awal -------------------------------------------------------------
where docker >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Docker belum terpasang di komputer ini.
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

if not exist ".env" (
    echo [ERROR] File .env belum ada. Jalankan start.bat dulu supaya database dibuat.
    goto fail
)

if not exist "docker-compose.yml" (
    echo [ERROR] docker-compose.yml tidak ditemukan. Jalankan script ini dari folder proyek.
    goto fail
)

rem --- Baca konfigurasi dari .env (tanpa mengeksekusinya) ------------------------
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"DB_USER=" ".env"`) do set "DB_USER=%%B"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"DB_NAME=" ".env"`) do set "DB_NAME=%%B"
if "!DB_USER!"=="" set "DB_USER=postgres"
if "!DB_NAME!"=="" set "DB_NAME=fidelia-pos"

rem --- Nama project & volume ----------------------------------------------------
set "PROJECT="
for /f "tokens=2" %%A in ('docker compose config 2^>nul ^| findstr /b /c:"name:"') do set "PROJECT=%%A"
if "!PROJECT!"=="" for %%P in ("%CD%") do set "PROJECT=%%~nxP"
set "DB_VOLUME=!PROJECT!_postgres_data"
set "UPLOADS_VOLUME=!PROJECT!_backend_uploads"

rem --- Konfirmasi ----------------------------------------------------------------
echo.
echo ====================================================
echo    PERINGATAN: SEMUA DATA AKAN DIHAPUS PERMANEN
echo ====================================================
echo   Database      : !DB_NAME! (user !DB_USER!)
if "!MODE!"=="volume" (
    echo   Mode          : RESET TOTAL - volume database dihapus
    echo                   !DB_VOLUME!
) else (
    echo   Mode          : kosongkan skema - volume tetap
    echo                   !DB_VOLUME!
)
if "!WITH_UPLOADS!"=="1" echo   Foto absensi  : IKUT DIHAPUS (!UPLOADS_VOLUME!)
if "!DO_BACKUP!"=="1" (
    echo   Backup        : ya, ke !BACKUP_DIR!\fidelia-tanggal.sql
) else (
    echo   Backup        : TIDAK DIBUAT (--no-backup^)
)
echo   Yang hilang   : transaksi, pelanggan, stok, absensi, payroll, user
echo                   (kecuali Super Admin yang dibuat ulang dari .env).
echo.

if "!DRY_RUN!"=="1" goto dry_run

if "!ASSUME_YES!"=="1" goto confirmed
set "ANSWER="
set /p "ANSWER=Ketik RESET untuk melanjutkan (selain itu dibatalkan): "
if /i not "!ANSWER!"=="RESET" (
    echo.
    echo Dibatalkan. Tidak ada yang diubah.
    goto fail_exit
)
echo.

:dry_run
echo [DRY RUN] Tidak ada yang diubah. Rencana langkah:
if "!DO_BACKUP!"=="1" (
    echo   1. pg_dump database !DB_NAME! ke !BACKUP_DIR!\fidelia-tanggal.sql
) else (
    echo   1. backup dilewati
)
echo   2. hentikan container backend
if "!MODE!"=="volume" (
    echo   3. docker compose down lalu hapus volume !DB_VOLUME!
) else (
    echo   3. DROP SCHEMA public CASCADE lalu buat ulang di database !DB_NAME!
)
if "!WITH_UPLOADS!"=="1" (
    echo   4. hapus isi atau volume !UPLOADS_VOLUME! - foto absensi
) else (
    echo   4. foto absensi dibiarkan
)
echo   5. docker compose up -d lalu tunggu backend sehat
docker volume inspect "!DB_VOLUME!" >nul 2>nul
if errorlevel 1 (
    echo   Volume !DB_VOLUME!: belum ada
) else (
    echo   Volume !DB_VOLUME!: ADA
)
goto done

:confirmed
rem --- 1. Backup -----------------------------------------------------------------
if "!DO_BACKUP!"=="0" (
    echo [1/5] Backup dilewati (--no-backup^).
    goto after_backup
)

echo [1/5] Membuat backup database (pg_dump) ...
docker compose up -d postgres >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Gagal menyalakan container postgres untuk backup.
    goto fail
)

set /a PG_TRIES=0
:pg_wait
set /a PG_TRIES+=1
docker compose exec -T postgres pg_isready -U !DB_USER! -d !DB_NAME! >nul 2>nul
if not errorlevel 1 goto pg_ready
if !PG_TRIES! geq 30 (
    echo [ERROR] PostgreSQL belum siap, backup dibatalkan. Tidak ada yang diubah.
    goto fail
)
timeout /t 2 /nobreak >nul
goto pg_wait

:pg_ready
if not exist "!BACKUP_DIR!" mkdir "!BACKUP_DIR!"
set "TS=unknown"
for /f "delims=" %%T in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "TS=%%T"
set "BACKUP_FILE=!BACKUP_DIR!\fidelia-!TS!.sql"
docker compose exec -T postgres pg_dump -U !DB_USER! -d !DB_NAME! --clean --if-exists --no-owner > "!BACKUP_FILE!"
if errorlevel 1 (
    if exist "!BACKUP_FILE!" del /q "!BACKUP_FILE!"
    echo [ERROR] pg_dump gagal. Reset dibatalkan supaya tidak kehilangan data.
    goto fail
)
set "BACKUP_SIZE=0"
for %%F in ("!BACKUP_FILE!") do set "BACKUP_SIZE=%%~zF"
if "!BACKUP_SIZE!"=="0" (
    del /q "!BACKUP_FILE!"
    echo [ERROR] File backup kosong. Reset dibatalkan.
    goto fail
)
echo     Backup tersimpan: !BACKUP_FILE! ^(!BACKUP_SIZE! byte^)

:after_backup
rem --- 2. Hentikan backend -------------------------------------------------------
echo [2/5] Menghentikan backend ...
docker compose stop backend >nul 2>nul

rem --- 3. Kosongkan data ---------------------------------------------------------
if "!MODE!"=="volume" goto reset_volume

echo [3/5] Mengosongkan skema database ...
docker compose up -d postgres >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Gagal menyalakan container postgres.
    goto fail
)

set /a PG_TRIES=0
:pg_wait2
set /a PG_TRIES+=1
docker compose exec -T postgres pg_isready -U !DB_USER! -d !DB_NAME! >nul 2>nul
if not errorlevel 1 goto pg_ready2
if !PG_TRIES! geq 30 (
    echo [ERROR] PostgreSQL belum siap, reset dibatalkan.
    goto fail
)
timeout /t 2 /nobreak >nul
goto pg_wait2

:pg_ready2
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U !DB_USER! -d !DB_NAME! ^
    -c "DROP SCHEMA IF EXISTS public CASCADE;" ^
    -c "CREATE SCHEMA public;" ^
    -c "GRANT ALL ON SCHEMA public TO public;" ^
    -c "CREATE EXTENSION IF NOT EXISTS 'uuid-ossp';"
if errorlevel 1 (
    echo [WARN] Gagal mengosongkan skema. Menyalakan kembali stack supaya aplikasi tetap bisa dipakai ...
    docker compose up -d >nul 2>nul
    echo [ERROR] Reset dibatalkan. Data lama tidak berubah.
    goto fail
)
echo     Skema public dibuat ulang, semua tabel lama hilang.
goto after_reset

:reset_volume
echo [3/5] Menghapus volume database dan container ...
docker compose down >nul 2>nul
docker volume inspect "!DB_VOLUME!" >nul 2>nul
if errorlevel 1 (
    echo     Volume !DB_VOLUME! tidak ada, sudah bersih.
) else (
    docker volume rm "!DB_VOLUME!" >nul
    if errorlevel 1 (
        echo [ERROR] Gagal menghapus volume !DB_VOLUME!.
        goto fail
    )
    echo     Volume !DB_VOLUME! dihapus.
)

:after_reset
rem --- 4. Uploads opsional -------------------------------------------------------
if "!WITH_UPLOADS!"=="0" (
    echo [4/5] Foto absensi dibiarkan, pakai --with-uploads untuk menghapus.
    goto after_uploads
)

echo [4/5] Menghapus foto absensi ...
set "UPLOADS_DONE=0"
if "!MODE!"=="volume" (
    docker volume inspect "!UPLOADS_VOLUME!" >nul 2>nul
    if not errorlevel 1 (
        docker volume rm "!UPLOADS_VOLUME!" >nul 2>nul
        if not errorlevel 1 (
            echo     Volume !UPLOADS_VOLUME! dihapus.
            set "UPLOADS_DONE=1"
        )
    )
)
if "!UPLOADS_DONE!"=="1" goto after_uploads
docker volume inspect "!UPLOADS_VOLUME!" >nul 2>nul
if errorlevel 1 (
    echo     Volume !UPLOADS_VOLUME! tidak ada.
    goto after_uploads
)
docker run --rm -v "!UPLOADS_VOLUME!:/data" --entrypoint sh postgres:16-alpine -c "rm -rf /data/* /data/.[!.]* /data/..?* 2>/dev/null; exit 0"
if errorlevel 1 (
    echo [WARN] Isi volume uploads gagal dikosongkan sepenuhnya.
) else (
    echo     Isi !UPLOADS_VOLUME! dikosongkan.
)

:after_uploads
rem --- 5. Nyalakan stack + tunggu backend sehat ----------------------------------
echo [5/5] Menyalakan stack dan menunggu backend menyiapkan skema ...
docker compose up -d
if errorlevel 1 (
    echo [ERROR] Gagal menyalakan container.
    echo Periksa: docker compose logs --tail=80 backend
    goto fail
)

set "FRONTEND_PORT=5173"
set "BACKEND_PORT=8080"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"FRONTEND_PORT=" ".env"`) do set "FRONTEND_PORT=%%B"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"BACKEND_PORT=" ".env"`) do set "BACKEND_PORT=%%B"
set "ADMIN_USER="
set "ADMIN_PASS="
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"SEED_SUPERADMIN_USERNAME=" ".env"`) do set "ADMIN_USER=%%B"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"SEED_SUPERADMIN_PASSWORD=" ".env"`) do set "ADMIN_PASS=%%B"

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
echo.
echo ====================================================
echo    DATABASE FIDELIA POS BERHASIL DI-RESET
echo ====================================================
echo   Database    : !DB_NAME! - kosong, skema dibuat ulang otomatis
echo   Web         : http://localhost:!FRONTEND_PORT!
echo   API (lokal) : http://127.0.0.1:!BACKEND_PORT!
echo.
echo   Akun Super Admin dari .env:
echo     Username : !ADMIN_USER!
echo     Password : !ADMIN_PASS!
echo   Ganti password ini setelah login pertama.
if defined BACKUP_FILE (
    echo.
    echo   Backup sebelum reset: !BACKUP_FILE!
    echo   Pulihkan bila perlu:
    echo     docker compose exec -T postgres psql -U !DB_USER! -d !DB_NAME! ^< !BACKUP_FILE!
)
if "!WITH_UPLOADS!"=="0" (
    echo.
    echo   Catatan: foto absensi lama masih ada di volume uploads
    echo            pakai --with-uploads untuk menghapusnya.
)
echo ====================================================
goto done

:usage
echo Fidelia POS - reset-db.bat
echo.
echo Mengosongkan database Fidelia POS lalu menyalakan ulang backend supaya
echo skema dan akun Super Admin dibuat ulang dari isi .env.
echo.
echo Pemakaian: reset-db.bat [opsi]
echo.
echo Opsi:
echo   --volume            Hapus volume database - reset total seperti
echo                       instalasi baru. Tanpa opsi ini hanya skema yang
echo                       dikosongkan.
echo   --with-uploads      Ikut hapus foto absensi - volume backend_uploads.
echo   --no-backup         Jangan buat backup pg_dump - tidak disarankan.
echo   --dry-run           Tampilkan rencana volume, database, dan urutan
echo                       langkah tanpa mengubah apa pun.
echo   --backup-dir ^<dir^>  Folder backup, default backups.
echo   -y, --yes           Lewati konfirmasi ketik RESET.
echo   -h, --help          Tampilkan bantuan ini.
echo.
echo Contoh:
echo   reset-db.bat --volume --yes     reset total tanpa konfirmasi
echo   reset-db.bat --with-uploads     kosongkan data dan foto absensi
echo.
echo Backup dibuat otomatis sebelum reset, dan reset dibatalkan bila backup
echo gagal. Setelah reset, kredensial Super Admin diambil dari .env.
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

:fail_exit
pause
exit /b 1
