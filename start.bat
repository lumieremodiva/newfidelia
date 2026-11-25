@echo off
setlocal enabledelayedexpansion
title Fidelia POS - Start Script

rem Selalu bekerja dari folder script ini, bukan dari folder tempat perintah dipanggil.
cd /d "%~dp0"

set "ENV_FILE=.env"
set "FRONTEND_PORT=5173"
set "BACKEND_PORT=8080"
set "ADMIN_USER=admin"
set "ADMIN_PASS="

echo ====================================================
echo        MEMULAI APLIKASI FIDELIA POS (DOCKER)
echo ====================================================

where docker >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Docker belum terinstall di komputer ini!
    echo Silakan install Docker Desktop terlebih dahulu: https://www.docker.com/products/docker-desktop/
    pause
    exit /b 1
)

docker info >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Docker Desktop belum berjalan!
    echo Silakan buka aplikasi Docker Desktop terlebih dahulu, lalu jalankan script ini kembali.
    pause
    exit /b 1
)

docker compose version >nul 2>nul
if errorlevel 1 (
    echo [ERROR] "docker compose" tidak tersedia.
    echo Perbarui Docker Desktop agar plugin Docker Compose v2 tersedia.
    pause
    exit /b 1
)

rem --- Buat .env dengan rahasia acak bila belum ada -------------------------------
if not exist "%ENV_FILE%" (
    echo [1/4] File .env belum ada - membuat konfigurasi awal dengan rahasia acak...

    set "JWT_SECRET="
    for /f "usebackq delims=" %%A in (`powershell -NoProfile -Command "-join ((1..64) ^| ForEach-Object { '{0:x}' -f (Get-Random -Maximum 16) })"`) do set "JWT_SECRET=%%A"
    for /f "usebackq delims=" %%A in (`powershell -NoProfile -Command "-join ((48..57)+(65..90)+(97..122) ^| Get-Random -Count 16 ^| ForEach-Object {[char]$_})"`) do set "ADMIN_PASS=%%A"

    if "%JWT_SECRET%"=="" (
        echo [ERROR] Gagal membuat JWT_SECRET acak. Pastikan PowerShell tersedia.
        pause
        exit /b 1
    )

    > "%ENV_FILE%" echo # Dibuat otomatis oleh start.bat
    >> "%ENV_FILE%" echo # File ini berisi rahasia. Jangan di-commit dan jangan dibagikan.
    >> "%ENV_FILE%" echo JWT_SECRET=!JWT_SECRET!
    >> "%ENV_FILE%" echo SEED_SUPERADMIN_PASSWORD=!ADMIN_PASS!
    >> "%ENV_FILE%" echo.
    >> "%ENV_FILE%" echo DB_USER=postgres
    >> "%ENV_FILE%" echo DB_PASSWORD=postgres
    >> "%ENV_FILE%" echo DB_NAME=fidelia-pos
    >> "%ENV_FILE%" echo DB_PORT=5432
    >> "%ENV_FILE%" echo.
    >> "%ENV_FILE%" echo APP_ENV=production
    >> "%ENV_FILE%" echo FRONTEND_PORT=5173
    >> "%ENV_FILE%" echo BACKEND_PORT=8080
    >> "%ENV_FILE%" echo APP_URL=http://localhost:5173
    >> "%ENV_FILE%" echo JWT_EXPIRED_HOURS=24
    >> "%ENV_FILE%" echo MAX_UPLOAD_SIZE_MB=10
    >> "%ENV_FILE%" echo.
    >> "%ENV_FILE%" echo SEED_SUPERADMIN_EMAIL=admin@fideliapos.com
    >> "%ENV_FILE%" echo SEED_SUPERADMIN_USERNAME=admin
    >> "%ENV_FILE%" echo SEED_DEMO_DATA=false

    echo     .env dibuat.
)

rem --- Baca port & kredensial dari .env (tanpa mengeksekusinya) --------------------
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"FRONTEND_PORT=" "%ENV_FILE%"`) do set "FRONTEND_PORT=%%B"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"BACKEND_PORT=" "%ENV_FILE%"`) do set "BACKEND_PORT=%%B"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"SEED_SUPERADMIN_USERNAME=" "%ENV_FILE%"`) do set "ADMIN_USER=%%B"
for /f "usebackq tokens=1,* delims==" %%A in (`findstr /b /c:"SEED_SUPERADMIN_PASSWORD=" "%ENV_FILE%"`) do set "ADMIN_PASS=%%B"

rem --- Build & start ---------------------------------------------------------------
echo [2/4] Membangun ^& menyalakan container (Database, Backend, Frontend)...
docker compose up -d --build
if errorlevel 1 (
    echo [ERROR] Gagal menyalakan container. Periksa pesan di atas.
    echo Bantuan: jalankan "docker compose logs --tail=80" untuk melihat penyebabnya.
    pause
    exit /b 1
)

rem --- Tunggu backend sehat (maksimal ~2 menit) ------------------------------------
echo [3/4] Menunggu backend siap (migrasi database ^& inisialisasi awal)...
set "READY=0"
for /l %%i in (1,1,60) do (
    curl -fsS --max-time 3 "http://127.0.0.1:!BACKEND_PORT!/health" >nul 2>nul
    if not errorlevel 1 (
        set "READY=1"
        goto :ready
    )
    timeout /t 2 /nobreak >nul
)

:ready
if "!READY!"=="0" (
    echo [ERROR] Backend belum sehat setelah 120 detik.
    echo Jalankan "docker compose logs --tail=80 backend" untuk melihat penyebabnya.
    pause
    exit /b 1
)

echo [4/4] Selesai.
echo ====================================================
echo    APLIKASI FIDELIA POS BERHASIL DIJALANKAN!
echo ====================================================
echo Silakan buka browser Anda di link berikut:
echo  - Aplikasi Web (Kasir/Admin): http://localhost:!FRONTEND_PORT!
echo  - Backend API (lokal saja):    http://127.0.0.1:!BACKEND_PORT!
echo.
echo Kredensial Login (tersimpan di file .env):
echo   - Username: !ADMIN_USER!
echo   - Password: !ADMIN_PASS!
echo   Catatan: password di atas dipakai saat akun Super Admin baru dibuat.
echo   Jika database sudah pernah dipakai, gunakan password lama lalu ganti via menu Pengguna.
echo.
echo Untuk mematikan aplikasi, jalankan file: stop.bat
echo ====================================================
pause
