#!/bin/sh
# ==============================================================================
# Fidelia POS backend entrypoint
# ==============================================================================
# Docker creates named volumes owned by root. The application runs as the unprivileged
# `fidelia` user, so the uploads directory must be handed over before dropping privileges.
# This keeps the container non-root at runtime while remaining compatible with volumes that
# were created by a previous root-based deployment.
# ==============================================================================
set -e

UPLOAD_DIR="${UPLOAD_DIR:-/app/uploads}"
ATT_DIR="${ATTENDANCE_UPLOAD_DIR:-${UPLOAD_DIR}/attendances}"

if [ "$(id -u)" = "0" ]; then
    mkdir -p "$ATT_DIR"
    # Only touch ownership of the uploads tree, never of the binary or migrations.
    chown -R fidelia:fidelia "$UPLOAD_DIR" 2>/dev/null || true
    chmod 750 "$UPLOAD_DIR" "$ATT_DIR" 2>/dev/null || true

    echo "[entrypoint] dropping privileges to user 'fidelia'"
    exec su-exec fidelia:fidelia /app/server
fi

exec /app/server
