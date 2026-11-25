@echo off
setlocal
title Fidelia POS - Stop Script

cd /d "%~dp0"

echo ====================================================
echo       MEMATIKAN APLIKASI FIDELIA POS (DOCKER)
echo ====================================================

where docker >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Docker tidak ditemukan.
    pause
    exit /b 1
)

docker info >nul 2>nul
if errorlevel 1 (
    echo [ERROR] Docker Desktop belum berjalan, jadi tidak ada container yang perlu dihentikan.
    pause
    exit /b 1
)

echo Menghentikan ^& menghapus container (volume database tetap aman)...
docker compose down
if errorlevel 1 (
    echo [ERROR] Gagal menghentikan container. Periksa pesan di atas.
    pause
    exit /b 1
)

echo ====================================================
echo    Aplikasi Fidelia POS berhasil dimatikan.
echo    Data database ^& foto absensi tetap tersimpan.
echo ====================================================
pause
