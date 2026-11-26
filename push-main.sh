#!/usr/bin/env bash
# ==============================================================================
# Fidelia POS - Commit perubahan lokal lalu push ke branch main di GitHub
# ==============================================================================
# Pemakaian:
#   ./push-main.sh                       # commit semua perubahan + push ke main
#   ./push-main.sh "pesan commit"        # dengan pesan commit sendiri
#   ./push-main.sh -m "pesan commit"
#   ./push-main.sh --dry-run             # lihat apa yang akan di-commit, tanpa aksi
#   ./push-main.sh --help
#
# Variabel opsional: REMOTE=origin BRANCH=main
# ==============================================================================

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

REMOTE="${REMOTE:-origin}"
BRANCH="${BRANCH:-main}"
MSG=""
DRY_RUN=0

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
Fidelia POS - push-main.sh

Menambahkan semua perubahan (git add -A), membuat commit, menyelaraskan
dengan remote (rebase bila remote lebih maju), lalu push ke branch main.

Pemakaian: ./push-main.sh [opsi] [pesan commit]

Opsi:
  -m, --message "teks"   Pesan commit. Tanpa opsi ini dipakai pesan otomatis
                         "Update Fidelia POS <tanggal jam>".
  --dry-run              Hanya menampilkan perubahan & pesan commit, tanpa
                         mengubah index, commit, atau remote.
  --branch=<nama>        Branch tujuan di GitHub (default: main).
  --remote=<nama>        Remote git yang dipakai (default: origin).
  -h, --help             Tampilkan bantuan ini.

Variabel lingkungan:
  REMOTE, BRANCH         Sama seperti opsi di atas.

Keamanan: script menolak jalan bila file rahasia (.env) ikut terlacak git.
Bila push ditolak karena ditolak server/kredensial, login dulu dengan
`gh auth login` (remote memakai credential helper GitHub CLI).
EOF
}

while [ $# -gt 0 ]; do
    case "$1" in
        --dry-run) DRY_RUN=1 ;;
        --branch=*) BRANCH="${1#*=}" ;;
        --remote=*) REMOTE="${1#*=}" ;;
        -m|--message)
            [ $# -ge 2 ] || die "Opsi $1 butuh teks pesan commit."
            MSG="$2"
            shift
            ;;
        -h|--help) usage; exit 0 ;;
        --)
            shift
            if [ $# -gt 0 ]; then MSG="$*"; fi
            break
            ;;
        -*) die "Argumen tidak dikenal: $1 (lihat --help)" ;;
        *) MSG="${MSG:+$MSG }$1" ;;
    esac
    shift
done

# ------------------------------------------------------------------------------
# Validasi awal
# ------------------------------------------------------------------------------
git rev-parse --is-inside-work-tree > /dev/null 2>&1 \
    || die "Folder $(pwd) bukan repository git."

git remote get-url "$REMOTE" > /dev/null 2>&1 \
    || die "Remote '$REMOTE' tidak ditemukan. Tambahkan dengan: git remote add $REMOTE <url>"

git symbolic-ref -q HEAD > /dev/null \
    || die "HEAD sedang detached (bukan di branch). Jalankan: git checkout $BRANCH"

# Jangan pernah meng-commit file rahasia, walau .gitignore salah diubah.
for secret in .env backend/.env; do
    if git ls-files --error-unmatch "$secret" > /dev/null 2>&1; then
        die "File rahasia '$secret' terlacak git. Hapus dari index dulu: git rm --cached '$secret'"
    fi
done

while IFS= read -r staged; do
    [ -n "$staged" ] || continue
    case "${staged##*/}" in
        .env) die "File rahasia '$staged' ter-stage. Batalkan dengan: git restore --staged '$staged'" ;;
    esac
done < <(git diff --cached --name-only)

if [ "$DRY_RUN" -eq 1 ]; then
    say "${BLUE}==> DRY RUN - tidak ada yang diubah.${NC}"
    if [ -z "$(git status --porcelain)" ]; then
        say "    Tidak ada perubahan lokal."
    else
        git status --short
    fi
    say "    Pesan commit: ${MSG:-(otomatis: Update Fidelia POS <tanggal jam>)}"
    say "    Tujuan push : $REMOTE/$BRANCH"
    exit 0
fi

# ------------------------------------------------------------------------------
# 1. Stage + commit
# ------------------------------------------------------------------------------
info "==> [1/4] Menambahkan perubahan (git add -A) ..."
git add -A

STAGED_FILES="$(git diff --cached --name-only)"
if [ -n "$STAGED_FILES" ]; then
    say "    File dalam commit ini:"
    printf '%s\n' "$STAGED_FILES" | sed 's/^/      /'
fi

if git diff --cached --quiet; then
    say "    Tidak ada perubahan baru untuk di-commit."
else
    if [ -z "$MSG" ]; then
        MSG="Update Fidelia POS $(date '+%Y-%m-%d %H:%M:%S')"
    fi
    git commit -m "$MSG" > /dev/null \
        || die "Commit gagal. Periksa git config user.name / user.email."
    say "    Commit dibuat: $(git log -1 --oneline)"
fi

# ------------------------------------------------------------------------------
# 2. Selaraskan dengan remote (rebase bila perlu)
# ------------------------------------------------------------------------------
info "==> [2/4] Sinkronisasi dengan $REMOTE/$BRANCH ..."
git fetch --prune "$REMOTE"

if git rev-parse --verify --quiet "$REMOTE/$BRANCH" > /dev/null; then
    BEHIND="$(git rev-list --count "HEAD..$REMOTE/$BRANCH")"
    if [ "$BEHIND" -gt 0 ]; then
        warn "    Remote lebih maju $BEHIND commit - rebase otomatis ..."
        if ! git rebase --autostash "$REMOTE/$BRANCH" > /dev/null 2>&1; then
            git rebase --abort > /dev/null 2>&1 || true
            die "Rebase konflik. Selesaikan manual: git rebase $REMOTE/$BRANCH, lalu ulangi script ini."
        fi
        say "    Rebase selesai."
    else
        say "    Sudah sejalan dengan $REMOTE/$BRANCH."
    fi
else
    warn "    Branch $REMOTE/$BRANCH belum ada di remote (push pertama)."
fi

# ------------------------------------------------------------------------------
# 3. Push ke GitHub
# ------------------------------------------------------------------------------
info "==> [3/4] Push ke $REMOTE/$BRANCH ..."
if ! git push "$REMOTE" "HEAD:$BRANCH"; then
    die "Push ditolak. Coba: git fetch $REMOTE, lalu git pull --rebase $REMOTE $BRANCH, lalu ulangi ./push-main.sh"
fi

# ------------------------------------------------------------------------------
# 4. Ringkasan
# ------------------------------------------------------------------------------
HEAD_SHORT="$(git rev-parse --short HEAD)"
REMOTE_URL="$(git remote get-url "$REMOTE")"

say "${GREEN}==> [4/4] Selesai.${NC}"
say "    Remote : $REMOTE_URL"
say "    Branch : $BRANCH"
say "    Commit : $HEAD_SHORT"
say "    Riwayat terakhir:"
git log --oneline -n 3 | sed 's/^/      /'

if git rev-parse --verify --quiet "$REMOTE/$BRANCH" > /dev/null \
    && [ "$(git rev-parse HEAD)" != "$(git rev-parse "$REMOTE/$BRANCH")" ]; then
    warn "    Catatan: HEAD lokal berbeda dengan $REMOTE/$BRANCH. Cek dengan: git log --oneline -5 $REMOTE/$BRANCH"
fi
