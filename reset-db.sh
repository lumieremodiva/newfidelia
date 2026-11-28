#!/usr/bin/env bash
# ==============================================================================
# Fidelia POS - Reset Database (kosongkan data, bukan kode)
# ==============================================================================
# Dua mode:
#   default (skema)  : kosongkan semua tabel di volume yang ada. Cepat, image
#                      tidak dibangun ulang, container database tidak dihapus.
#   --volume         : hapus volume database sepenuhnya (reset total seperti
#                      instalasi baru).
#
# Data selalu di-backup dulu (pg_dump) kecuali memakai --no-backup.
#
# Pemakaian:
#   ./reset-db.sh                    # reset skema + backup otomatis
#   ./reset-db.sh --volume           # hapus volume database (reset total)
#   ./reset-db.sh --with-uploads     # ikut hapus foto absensi
#   ./reset-db.sh --no-backup -y     # tanpa backup & tanpa konfirmasi
#   ./reset-db.sh --help
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

MODE="schema"          # schema | volume
WITH_UPLOADS=0
DO_BACKUP=1
BACKUP_DIR="backups"
ASSUME_YES=0
DRY_RUN=0
WAIT_SECONDS=120

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

say() { printf '%b\n' "$*"; }
info() { say "${BLUE}$*${NC}"; }
warn() { say "${YELLOW}$*${NC}"; }
die() { say "${RED}[ERROR] $*${NC}"; exit 1; }

usage() {
    cat <<'EOF'
Fidelia POS - reset-db.sh

Mengosongkan database Fidelia POS lalu menyalakan ulang backend supaya skema
dan akun Super Admin dibuat ulang dari isi .env.

Pemakaian: ./reset-db.sh [opsi]

Opsi:
  --volume            Hapus volume database (reset total, seperti instalasi
                      baru). Tanpa opsi ini hanya skema yang dikosongkan.
  --with-uploads      Ikut hapus foto absensi (volume backend_uploads).
  --no-backup         Jangan buat backup pg_dump (tidak disarankan).
  --backup-dir=<dir>  Folder penyimpanan backup (default: ./backups).
  --dry-run           Tampilkan rencana (volume, database, urutan langkah)
                      tanpa mengubah apa pun.
  -y, --yes           Lewati konfirmasi ketik "RESET".
  -h, --help          Tampilkan bantuan ini.

Contoh:
  ./reset-db.sh --dry-run             # lihat rencana dulu
  ./reset-db.sh --volume --yes        # reset total tanpa konfirmasi
  ./reset-db.sh     --with-uploads    # kosongkan data + foto absensi

Setelah reset, kredensial Super Admin adalah SEED_SUPERADMIN_USERNAME /
SEED_SUPERADMIN_PASSWORD di .env (dipakai saat akun dibuat ulang).
EOF
}

for arg in "$@"; do
    case "$arg" in
        --volume|--hard) MODE="volume" ;;
        --schema|--soft) MODE="schema" ;;
        --with-uploads) WITH_UPLOADS=1 ;;
        --no-backup) DO_BACKUP=0 ;;
        --backup-dir=*) BACKUP_DIR="${arg#*=}" ;;
        --dry-run) DRY_RUN=1 ;;
        -y|--yes) ASSUME_YES=1 ;;
        -h|--help) usage; exit 0 ;;
        *) die "Argumen tidak dikenal: $arg (lihat --help)" ;;
    esac
done

# ------------------------------------------------------------------------------
# Helper
# ------------------------------------------------------------------------------
read_env_value() {
    # Mengambil nilai KEY=... terakhir dari .env tanpa mengeksekusi isinya.
    local key="$1" value=""
    if [ -f .env ]; then
        value="$(grep -E "^${key}=" .env 2>/dev/null | tail -n 1 | cut -d '=' -f 2- | tr -d '\r' || true)"
    fi
    printf '%s' "$value"
}

http_ok() {
    if command -v curl > /dev/null 2>&1; then
        curl -fsS --max-time 3 "$1" > /dev/null 2>&1
    elif command -v wget > /dev/null 2>&1; then
        wget -q -O /dev/null --timeout=3 "$1" > /dev/null 2>&1
    else
        return 1
    fi
}

container_health() {
    local cid health=""
    cid="$(docker compose ps -q backend 2>/dev/null || true)"
    if [ -n "$cid" ]; then
        health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$cid" 2>/dev/null || true)"
    fi
    printf '%s' "$health"
}

wait_for_backend() {
    local port health _i
    port="$(read_env_value BACKEND_PORT)"
    port="${port:-8080}"
    for _i in $(seq 1 $((WAIT_SECONDS / 2))); do
        health="$(container_health)"
        if [ "$health" = "healthy" ] && http_ok "http://127.0.0.1:${port}/health"; then
            return 0
        fi
        sleep 2
    done
    return 1
}

volume_exists() {
    docker volume inspect "$1" > /dev/null 2>&1
}

clear_volume_contents() {
    # Mengosongkan isi volume tanpa menghapus volumenya. Memakai image yang
    # sudah ada di mesin (postgres) supaya tidak perlu mengunduh apa pun.
    local vol="$1" img=""
    for candidate in postgres:16-alpine busybox:latest; do
        if docker image inspect "$candidate" > /dev/null 2>&1; then
            img="$candidate"
            break
        fi
    done
    [ -n "$img" ] || { warn "    Tidak ada image untuk membersihkan volume $vol - dilewati."; return 1; }
    docker run --rm -v "${vol}:/data" --entrypoint sh "$img" \
        -c 'rm -rf /data/* /data/.[!.]* /data/..?* 2>/dev/null; exit 0'
}

# ------------------------------------------------------------------------------
# Validasi awal
# ------------------------------------------------------------------------------
command -v docker > /dev/null 2>&1 \
    || die "Docker belum terpasang. Unduh di https://www.docker.com/products/docker-desktop/"
docker info > /dev/null 2>&1 \
    || die "Docker Desktop belum menyala. Buka Docker Desktop lalu jalankan script ini lagi."
docker compose version > /dev/null 2>&1 \
    || die "'docker compose' (Compose v2) tidak tersedia. Perbarui Docker Desktop."
[ -f .env ] \
    || die "File .env belum ada. Jalankan ./start.sh dulu supaya database dan rahasia dibuat."
[ -f docker-compose.yml ] \
    || die "docker-compose.yml tidak ditemukan. Jalankan script ini dari folder proyek."

DB_USER="$(read_env_value DB_USER)"
DB_NAME="$(read_env_value DB_NAME)"
DB_USER="${DB_USER:-postgres}"
DB_NAME="${DB_NAME:-fidelia-pos}"

PROJECT="$(docker compose config 2>/dev/null | sed -n 's/^name:[[:space:]]*//p' | head -n 1)"
PROJECT="${PROJECT:-$(basename "$PWD" | tr '[:upper:]' '[:lower:]')}"
DB_VOLUME="${PROJECT}_postgres_data"
UPLOADS_VOLUME="${PROJECT}_backend_uploads"

# ------------------------------------------------------------------------------
# Konfirmasi
# ------------------------------------------------------------------------------
say ""
say "${RED}====================================================${NC}"
say "${RED}   PERINGATAN: SEMUA DATA AKAN DIHAPUS PERMANEN     ${NC}"
say "${RED}====================================================${NC}"
say "  Database      : ${DB_NAME} (user ${DB_USER})"
if [ "$MODE" = "volume" ]; then
    say "  Mode          : ${RED}RESET TOTAL${NC} - volume database dihapus (${DB_VOLUME})"
else
    say "  Mode          : kosongkan skema - volume tetap (${DB_VOLUME})"
fi
if [ "$WITH_UPLOADS" -eq 1 ]; then
    say "  Foto absensi  : ${RED}IKUT DIHAPUS${NC} (${UPLOADS_VOLUME})"
fi
if [ "$DO_BACKUP" -eq 1 ]; then
    say "  Backup        : ya, ke ${BACKUP_DIR}/fidelia-<tanggal>.sql"
else
    say "  Backup        : ${RED}TIDAK DIBUAT${NC} (--no-backup)"
fi
say "  Yang hilang   : transaksi, pelanggan, stok, absensi, payroll, user (kecuali Super Admin baru)."
say ""

if [ "$DRY_RUN" -eq 1 ]; then
    say "${BLUE}==> DRY RUN - tidak ada yang diubah.${NC}"
    say "    Rencana langkah:"
    if [ "$DO_BACKUP" -eq 1 ]; then
        say "      1. pg_dump database ${DB_NAME} ke ${BACKUP_DIR}/fidelia-<tanggal>.sql"
    else
        say "      1. (backup dilewati)"
    fi
    say "      2. hentikan container backend"
    if [ "$MODE" = "volume" ]; then
        say "      3. docker compose down + hapus volume ${DB_VOLUME}"
    else
        say "      3. DROP SCHEMA public CASCADE lalu buat ulang di database ${DB_NAME}"
    fi
    if [ "$WITH_UPLOADS" -eq 1 ]; then
        say "      4. hapus isi/volume ${UPLOADS_VOLUME} (foto absensi)"
    else
        say "      4. (foto absensi dibiarkan)"
    fi
    say "      5. docker compose up -d + tunggu backend sehat"
    say "    Volume terdeteksi: $(volume_exists "$DB_VOLUME" && printf 'ADA' || printf 'belum ada')"
    exit 0
fi

if [ "$ASSUME_YES" -ne 1 ]; then
    [ -t 0 ] || die "Tidak ada input interaktif. Jalankan ulang dengan --yes bila yakin."
    printf "Ketik %bRESET%b untuk melanjutkan (selain itu dibatalkan): " "$RED" "$NC"
    read -r answer
    [ "$answer" = "RESET" ] || { say ""; say "Dibatalkan. Tidak ada yang diubah."; exit 1; }
    say ""
fi

# ------------------------------------------------------------------------------
# 1. Backup
# ------------------------------------------------------------------------------
BACKUP_FILE=""
if [ "$DO_BACKUP" -eq 1 ]; then
    info "==> [1/5] Membuat backup database (pg_dump) ..."
    docker compose up -d postgres > /dev/null 2>&1 \
        || die "Gagal menyalakan container postgres untuk backup."

    PG_READY=0
    for _i in $(seq 1 30); do
        if docker compose exec -T postgres sh -c "pg_isready -U \"$DB_USER\" -d \"$DB_NAME\"" > /dev/null 2>&1; then
            PG_READY=1
            break
        fi
        sleep 2
    done
    [ "$PG_READY" -eq 1 ] || die "PostgreSQL belum siap, backup dibatalkan. Tidak ada yang diubah."

    mkdir -p "$BACKUP_DIR"
    BACKUP_FILE="$BACKUP_DIR/fidelia-$(date '+%Y%m%d-%H%M%S').sql"
    if ! docker compose exec -T postgres pg_dump -U "$DB_USER" -d "$DB_NAME" \
            --clean --if-exists --no-owner > "$BACKUP_FILE"; then
        rm -f "$BACKUP_FILE"
        die "pg_dump gagal. Reset dibatalkan supaya data tidak hilang tanpa backup."
    fi
    if [ ! -s "$BACKUP_FILE" ]; then
        rm -f "$BACKUP_FILE"
        die "File backup kosong. Reset dibatalkan."
    fi
    say "    Backup tersimpan: ${GREEN}${BACKUP_FILE}${NC} ($(wc -c < "$BACKUP_FILE" | tr -d ' ') byte)"
else
    info "==> [1/5] Backup dilewati (--no-backup)."
fi

# ------------------------------------------------------------------------------
# 2. Hentikan backend (hindari koneksi aktif saat skema/volume dihapus)
# ------------------------------------------------------------------------------
info "==> [2/5] Menghentikan backend ..."
docker compose stop backend > /dev/null 2>&1 || true

# ------------------------------------------------------------------------------
# 3. Kosongkan data
# ------------------------------------------------------------------------------
if [ "$MODE" = "volume" ]; then
    info "==> [3/5] Menghapus volume database & container ..."
    docker compose down > /dev/null 2>&1 || true

    if volume_exists "$DB_VOLUME"; then
        docker volume rm "$DB_VOLUME" > /dev/null || die "Gagal menghapus volume $DB_VOLUME."
        say "    Volume ${DB_VOLUME} dihapus."
    else
        warn "    Volume ${DB_VOLUME} tidak ada (sudah bersih)."
    fi
else
    info "==> [3/5] Mengosongkan skema database ..."
    docker compose up -d postgres > /dev/null 2>&1 \
        || die "Gagal menyalakan container postgres."

    PG_READY=0
    for _i in $(seq 1 30); do
        if docker compose exec -T postgres sh -c "pg_isready -U \"$DB_USER\" -d \"$DB_NAME\"" > /dev/null 2>&1; then
            PG_READY=1
            break
        fi
        sleep 2
    done
    [ "$PG_READY" -eq 1 ] || die "PostgreSQL belum siap, reset dibatalkan."

    # Catatan: schema dibuat oleh user DB itu sendiri, jadi otomatis menjadi
    # owner-nya. GRANT ke PUBLIC dipertahankan agar perilaku sama dengan
    # database baru (dan extension uuid-ossp dipulihkan sebelum backend start).
    if ! docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U "$DB_USER" -d "$DB_NAME" <<'SQL'
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
GRANT ALL ON SCHEMA public TO public;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
SQL
    then
        set +e
        warn "    Gagal mengosongkan skema. Menyalakan kembali stack supaya aplikasi tetap bisa dipakai ..."
        docker compose up -d > /dev/null 2>&1
        set -e
        die "Reset dibatalkan. Data lama tidak berubah (backup: ${BACKUP_FILE:-tidak ada})."
    fi
    say "    Skema public dibuat ulang (semua tabel lama hilang)."
fi

# ------------------------------------------------------------------------------
# 4. Uploads (opsional)
# ------------------------------------------------------------------------------
if [ "$WITH_UPLOADS" -eq 1 ]; then
    info "==> [4/5] Menghapus foto absensi ..."
    UPLOADS_DONE=0
    if [ "$MODE" = "volume" ] && volume_exists "$UPLOADS_VOLUME"; then
        if docker volume rm "$UPLOADS_VOLUME" > /dev/null 2>&1; then
            say "    Volume ${UPLOADS_VOLUME} dihapus."
            UPLOADS_DONE=1
        fi
    fi
    if [ "$UPLOADS_DONE" -eq 0 ]; then
        if volume_exists "$UPLOADS_VOLUME"; then
            clear_volume_contents "$UPLOADS_VOLUME" && say "    Isi ${UPLOADS_VOLUME} dikosongkan."
        else
            warn "    Volume ${UPLOADS_VOLUME} tidak ada."
        fi
    fi
else
    info "==> [4/5] Foto absensi dibiarkan (pakai --with-uploads untuk menghapus)."
fi

# ------------------------------------------------------------------------------
# 5. Nyalakan stack + tunggu backend sehat
# ------------------------------------------------------------------------------
info "==> [5/5] Menyalakan stack & menunggu backend menyiapkan skema ..."
if ! docker compose up -d; then
    say "${RED}[ERROR] Gagal menyalakan container.${NC}"
    say "${YELLOW}Periksa: docker compose logs --tail=80 backend${NC}"
    exit 1
fi

if ! wait_for_backend; then
    say "${RED}[ERROR] Backend belum sehat setelah ${WAIT_SECONDS} detik.${NC}"
    say "${YELLOW}Jalankan: docker compose logs --tail=80 backend${NC}"
    exit 1
fi

ADMIN_USER="$(read_env_value SEED_SUPERADMIN_USERNAME)"
ADMIN_PASS="$(read_env_value SEED_SUPERADMIN_PASSWORD)"
FRONTEND_PORT_VALUE="$(read_env_value FRONTEND_PORT)"
BACKEND_PORT_VALUE="$(read_env_value BACKEND_PORT)"

say ""
say "${GREEN}====================================================${NC}"
say "${GREEN}   DATABASE FIDELIA POS BERHASIL DI-RESET            ${NC}"
say "${GREEN}====================================================${NC}"
say "  Database    : ${DB_NAME} (kosong, skema dibuat ulang otomatis)"
say "  Web         : http://localhost:${FRONTEND_PORT_VALUE:-5173}"
say "  API (lokal) : http://127.0.0.1:${BACKEND_PORT_VALUE:-8080}"
say ""
say "  Akun Super Admin dari .env:"
say "    Username : ${GREEN}${ADMIN_USER:-admin}${NC}"
say "    Password : ${GREEN}${ADMIN_PASS:-<lihat .env>}${NC}"
say "  ${YELLOW}Ganti password ini setelah login pertama.${NC}"
if [ -n "$BACKUP_FILE" ]; then
    say ""
    say "  Backup sebelum reset: ${BACKUP_FILE}"
    say "  Pulihkan bila perlu:"
    say "    docker compose exec -T postgres psql -U ${DB_USER} -d ${DB_NAME} < ${BACKUP_FILE}"
fi
if [ "$WITH_UPLOADS" -eq 0 ]; then
    say ""
    say "  ${YELLOW}Catatan: foto absensi lama masih ada di volume uploads (pakai --with-uploads).${NC}"
fi
say "${GREEN}====================================================${NC}"
