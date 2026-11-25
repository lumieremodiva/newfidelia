#!/bin/bash

# ==============================================================================
# Fidelia POS - One-Click Start Script
# ==============================================================================
# Membuat file .env berisi rahasia acak bila belum ada, membangun image, lalu
# menunggu sampai backend benar-benar sehat sebelum menyatakan "berhasil".
# ==============================================================================

set -euo pipefail

# Selalu bekerja dari folder script ini, bukan dari folder tempat perintah dipanggil.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

ENV_FILE=".env"

random_hex() {
    # 64 karakter hex (256 bit). Fallback ke /dev/urandom bila openssl tidak tersedia.
    if command -v openssl &> /dev/null; then
        openssl rand -hex 32
    else
        LC_ALL=C tr -dc 'a-f0-9' < /dev/urandom | head -c 64
    fi
}

random_password() {
    if command -v openssl &> /dev/null; then
        openssl rand -base64 18 | tr -dc 'A-Za-z0-9' | head -c 16
    else
        LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 16
    fi
}

ensure_env_file() {
    if [ -f "$ENV_FILE" ]; then
        return
    fi

    echo -e "${YELLOW}[1/4] File .env belum ada - membuat konfigurasi awal dengan rahasia acak...${NC}"
    local jwt_secret admin_password
    jwt_secret="$(random_hex)"
    admin_password="$(random_password)"

    cat > "$ENV_FILE" <<EOF
# Dibuat otomatis oleh start.sh pada $(date '+%Y-%m-%d %H:%M:%S')
# File ini berisi rahasia. Jangan di-commit dan jangan dibagikan.
JWT_SECRET=$jwt_secret
SEED_SUPERADMIN_PASSWORD=$admin_password

DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=fidelia-pos
DB_PORT=5432

APP_ENV=production
FRONTEND_PORT=5173
BACKEND_PORT=8080
APP_URL=http://localhost:5173
JWT_EXPIRED_HOURS=24
MAX_UPLOAD_SIZE_MB=10

SEED_SUPERADMIN_EMAIL=admin@fideliapos.com
SEED_SUPERADMIN_USERNAME=admin
SEED_DEMO_DATA=false
EOF

    chmod 600 "$ENV_FILE" 2>/dev/null || true
    echo -e "${GREEN}    .env dibuat (chmod 600).${NC}"
}

read_env_value() {
    # Mengambil nilai dari .env tanpa mengeksekusi isinya.
    local key="$1"
    [ -f "$ENV_FILE" ] || return 0
    grep -E "^${key}=" "$ENV_FILE" | tail -n 1 | cut -d '=' -f 2-
}

# 1. Docker tersedia?
if ! command -v docker &> /dev/null; then
    echo -e "${RED}[ERROR] Docker belum terinstall di komputer ini!${NC}"
    echo -e "${YELLOW}Silakan download & install Docker Desktop terlebih dahulu: https://www.docker.com/products/docker-desktop/${NC}"
    exit 1
fi

# 2. Docker daemon berjalan?
if ! docker info &> /dev/null; then
    echo -e "${RED}[ERROR] Docker Desktop belum dinyalakan!${NC}"
    echo -e "${YELLOW}Silakan buka aplikasi Docker Desktop terlebih dahulu, lalu jalankan script ini kembali.${NC}"
    exit 1
fi

# 3. Docker Compose v2 tersedia?
if ! docker compose version &> /dev/null; then
    echo -e "${RED}[ERROR] 'docker compose' tidak tersedia.${NC}"
    echo -e "${YELLOW}Perbarui Docker Desktop (Compose v2) atau install plugin docker-compose-plugin.${NC}"
    exit 1
fi

ensure_env_file

echo -e "${BLUE}====================================================${NC}"
echo -e "${BLUE}        MEMULAI APLIKASI FIDELIA POS (DOCKER)       ${NC}"
echo -e "${BLUE}====================================================${NC}"

# 4. Build + start (--build supaya perubahan kode benar-benar diterapkan)
echo -e "${YELLOW}[2/4] Membangun & menyalakan container (Database, Backend, Frontend)...${NC}"
if ! docker compose up -d --build; then
    echo -e "${RED}[ERROR] Gagal menyalakan container. Periksa pesan di atas.${NC}"
    echo -e "${YELLOW}Bantuan: jalankan 'docker compose logs --tail=80' untuk melihat penyebabnya.${NC}"
    exit 1
fi

# 5. Tunggu backend sehat (maksimal ~2 menit)
echo -e "${YELLOW}[3/4] Menunggu backend siap (migrasi database & inisialisasi awal)...${NC}"
READY=0
for _ in $(seq 1 60); do
    if docker compose ps --format json 2>/dev/null | grep -q '"Health":"healthy"' \
        && curl -fsS --max-time 3 "http://127.0.0.1:$(read_env_value BACKEND_PORT || echo 8080)/health" > /dev/null 2>&1; then
        READY=1
        break
    fi
    sleep 2
done

if [ "$READY" -ne 1 ]; then
    echo -e "${RED}[ERROR] Backend belum sehat setelah 120 detik.${NC}"
    echo -e "${YELLOW}Jalankan 'docker compose logs --tail=80 backend' untuk melihat penyebabnya.${NC}"
    exit 1
fi

# 6. Informasi akses
FRONTEND_PORT_VALUE="$(read_env_value FRONTEND_PORT)"
BACKEND_PORT_VALUE="$(read_env_value BACKEND_PORT)"
ADMIN_USER="$(read_env_value SEED_SUPERADMIN_USERNAME)"
ADMIN_PASS="$(read_env_value SEED_SUPERADMIN_PASSWORD)"

echo -e "${YELLOW}[4/4] Selesai.${NC}"
echo -e "${GREEN}====================================================${NC}"
echo -e "${GREEN}   APLIKASI FIDELIA POS BERHASIL DIJALANKAN!        ${NC}"
echo -e "${GREEN}====================================================${NC}"
echo -e "Silakan buka browser Anda di link berikut:"
echo -e "  ${BLUE}Aplikasi Web (Kasir/Admin):${NC} ${GREEN}http://localhost:${FRONTEND_PORT_VALUE:-5173}${NC}"
echo -e "  ${BLUE}Backend API (lokal saja):${NC}    ${GREEN}http://127.0.0.1:${BACKEND_PORT_VALUE:-8080}${NC}"
echo ""
echo -e "${YELLOW}Kredensial Login (tersimpan di file .env):${NC}"
echo -e "  - Username: ${GREEN}${ADMIN_USER:-admin}${NC}"
echo -e "  - Password: ${GREEN}${ADMIN_PASS:-<lihat .env>}${NC}"
echo -e "  ${YELLOW}Catatan: password di atas dipakai saat akun Super Admin baru dibuat.${NC}"
echo -e "  ${YELLOW}Jika database sudah pernah dipakai, gunakan password lama lalu ganti via menu Pengguna.${NC}"
echo ""
echo -e "${BLUE}Untuk mematikan aplikasi, jalankan file:${NC} ${YELLOW}./stop.sh${NC}"
echo -e "${GREEN}====================================================${NC}"
