#!/bin/bash

# ==============================================================================
# Fidelia POS - One-Click Stop Script
# ==============================================================================
# `stop` hanya mem-pause container. `down` (default di sini) menghentikan dan
# menghapus container supaya perubahan docker-compose.yml/.env benar-benar
# diterapkan saat start berikutnya. Volume database TIDAK dihapus.
# ==============================================================================

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${BLUE}====================================================${NC}"
echo -e "${BLUE}       MEMATIKAN APLIKASI FIDELIA POS (DOCKER)      ${NC}"
echo -e "${BLUE}====================================================${NC}"

if ! command -v docker &> /dev/null; then
    echo -e "${RED}[ERROR] Docker tidak ditemukan. Aplikasi tidak mungkin berjalan tanpa Docker.${NC}"
    exit 1
fi

if ! docker info &> /dev/null; then
    echo -e "${RED}[ERROR] Docker Desktop belum berjalan, jadi tidak ada container yang perlu dihentikan.${NC}"
    exit 1
fi

echo -e "${YELLOW}Menghentikan & menghapus container (volume database tetap aman)...${NC}"
if ! docker compose down; then
    echo -e "${RED}[ERROR] Gagal menghentikan container. Periksa pesan di atas.${NC}"
    exit 1
fi

echo -e "${GREEN}====================================================${NC}"
echo -e "${GREEN}   Aplikasi Fidelia POS berhasil dimatikan.${NC}"
echo -e "${GREEN}   Data database & foto absensi tetap tersimpan.${NC}"
echo -e "${GREEN}====================================================${NC}"
