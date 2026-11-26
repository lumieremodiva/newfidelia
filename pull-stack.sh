#!/usr/bin/env bash
# ==============================================================================
# Fidelia POS - Pull dari GitHub lalu deploy ulang stack Docker Compose
# ==============================================================================
# Pemakaian:
#   ./pull-stack.sh                # ambil update origin/main, build & restart stack
#   ./pull-stack.sh --no-start     # hanya ambil update, container tidak disentuh
#   ./pull-stack.sh --reset        # perubahan lokal disimpan ke git stash, lalu
#                                  # disamakan paksa dengan origin/main
#   ./pull-stack.sh --help
#
# Variabel opsional: REMOTE=origin BRANCH=main
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

REMOTE="${REMOTE:-origin}"
BRANCH="${BRANCH:-main}"
RESET_MODE=0
DO_START=1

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
Fidelia POS - pull-stack.sh

Mengambil commit terbaru dari GitHub, lalu membangun ulang dan me-restart
stack Docker Compose (postgres + backend + frontend).

Pemakaian: ./pull-stack.sh [opsi]

Opsi:
  --no-start          Hanya pull kode, container tidak disentuh.
  --reset             Paksa sama dengan remote. Perubahan lokal yang belum
                      di-commit disimpan dulu ke git stash (bisa dipulihkan
                      dengan `git stash pop`), lalu hard reset ke remote.
  --branch=<nama>     Branch remote yang diambil (default: main).
  --remote=<nama>     Remote git yang dipakai (default: origin).
  -h, --help          Tampilkan bantuan ini.

Variabel lingkungan:
  REMOTE, BRANCH      Sama seperti opsi di atas.

Catatan: kalau .env belum ada, script ini menjalankan ./start.sh lebih dulu
untuk membuat rahasia awal dan build pertama.
EOF
}

for arg in "$@"; do
    case "$arg" in
        --reset|--hard) RESET_MODE=1 ;;
        --no-start|--pull-only) DO_START=0 ;;
        --branch=*) BRANCH="${arg#*=}" ;;
        --remote=*) REMOTE="${arg#*=}" ;;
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

wait_for_backend() {
    local port cid health _i
    port="$(read_env_value BACKEND_PORT)"
    port="${port:-8080}"
    for _i in $(seq 1 60); do
        cid="$(docker compose ps -q backend 2>/dev/null || true)"
        health=""
        if [ -n "$cid" ]; then
            health="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$cid" 2>/dev/null || true)"
        fi
        if [ "$health" = "healthy" ] && http_ok "http://127.0.0.1:${port}/health"; then
            return 0
        fi
        sleep 2
    done
    return 1
}

# ------------------------------------------------------------------------------
# Validasi awal
# ------------------------------------------------------------------------------
git rev-parse --is-inside-work-tree > /dev/null 2>&1 \
    || die "Folder $(pwd) bukan repository git."

git remote get-url "$REMOTE" > /dev/null 2>&1 \
    || die "Remote '$REMOTE' tidak ditemukan. Tambahkan dengan: git remote add $REMOTE <url>"

if [ "$DO_START" -eq 1 ]; then
    command -v docker > /dev/null 2>&1 \
        || die "Docker belum terpasang. Unduh di https://www.docker.com/products/docker-desktop/"
    docker info > /dev/null 2>&1 \
        || die "Docker Desktop belum menyala. Buka Docker Desktop lalu jalankan script ini lagi."
    docker compose version > /dev/null 2>&1 \
        || die "'docker compose' (Compose v2) tidak tersedia. Perbarui Docker Desktop."
fi

git symbolic-ref -q HEAD > /dev/null \
    || die "HEAD sedang detached. Jalankan: git checkout $BRANCH"

# ------------------------------------------------------------------------------
# 1. Ambil update dari GitHub
# ------------------------------------------------------------------------------
info "==> [1/4] Mengambil update dari $REMOTE/$BRANCH ..."
git fetch --prune "$REMOTE"
git rev-parse --verify --quiet "$REMOTE/$BRANCH" > /dev/null \
    || die "Branch '$REMOTE/$BRANCH' tidak ditemukan di remote."

DIRTY="$(git status --porcelain --untracked-files=no || true)"
if [ -n "$DIRTY" ]; then
    if [ "$RESET_MODE" -eq 0 ]; then
        printf '%s\n' "$DIRTY"
        die "Ada perubahan lokal yang belum di-commit. Jalankan ./push-main.sh dulu, atau ./pull-stack.sh --reset (perubahan lokal disimpan ke git stash)."
    fi
    warn "    Perubahan lokal disimpan ke git stash ..."
    git stash push --include-untracked -m "pull-stack autostash $(date '+%Y-%m-%d %H:%M:%S')" > /dev/null \
        || die "Gagal menyimpan perubahan lokal ke stash."
    warn "    Pulihkan kapan saja dengan: git stash pop"
fi

BEFORE="$(git rev-parse --short HEAD)"
if ! git merge --ff-only "$REMOTE/$BRANCH" > /dev/null 2>&1; then
    if [ "$RESET_MODE" -eq 1 ]; then
        warn "    Riwayat lokal berbeda - dipaksa sama dengan $REMOTE/$BRANCH."
        git reset --hard "$REMOTE/$BRANCH"
    else
        die "Riwayat lokal berbeda dari $REMOTE/$BRANCH (fast-forward tidak mungkin). Jalankan ./pull-stack.sh --reset, atau selesaikan manual: git rebase $REMOTE/$BRANCH"
    fi
fi
AFTER="$(git rev-parse --short HEAD)"

if [ "$BEFORE" = "$AFTER" ]; then
    say "    Sudah paling baru (commit $AFTER)."
else
    say "    Update $BEFORE -> $AFTER:"
    git log --oneline -n 20 "$BEFORE..HEAD" | sed 's/^/      /'
fi

if [ "$DO_START" -eq 0 ]; then
    say "${GREEN}==> Selesai (hanya pull, container tidak diubah).${NC}"
    exit 0
fi

# ------------------------------------------------------------------------------
# 2. Build & restart stack
# ------------------------------------------------------------------------------
if [ ! -f .env ]; then
    warn "    File .env belum ada - menjalankan ./start.sh untuk membuat rahasia awal & build pertama."
    [ -f start.sh ] || die "File start.sh tidak ditemukan dan .env belum ada."
    exec bash ./start.sh
fi

info "==> [2/4] Build & restart stack Docker Compose (postgres, backend, frontend) ..."
if ! docker compose up -d --build --remove-orphans; then
    say "${RED}[ERROR] Gagal menyalakan container. Periksa pesan di atas.${NC}"
    say "${YELLOW}Bantuan: docker compose logs --tail=80${NC}"
    exit 1
fi

# ------------------------------------------------------------------------------
# 3. Tunggu backend sehat
# ------------------------------------------------------------------------------
info "==> [3/4] Menunggu backend sehat (migrasi database & inisialisasi awal) ..."
if ! wait_for_backend; then
    say "${RED}[ERROR] Backend belum sehat setelah 120 detik.${NC}"
    say "${YELLOW}Jalankan: docker compose logs --tail=80 backend${NC}"
    exit 1
fi

FRONTEND_PORT_VALUE="$(read_env_value FRONTEND_PORT)"
BACKEND_PORT_VALUE="$(read_env_value BACKEND_PORT)"

say "${GREEN}==> [4/4] Selesai. Stack sudah memakai kode terbaru.${NC}"
say "    Commit     : $AFTER  ($REMOTE/$BRANCH)"
say "    Web        : http://localhost:${FRONTEND_PORT_VALUE:-5173}"
say "    API (lokal): http://127.0.0.1:${BACKEND_PORT_VALUE:-8080}"
say "    Cek status : docker compose ps  /  docker compose logs -f backend"
