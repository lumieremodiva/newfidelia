#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

dump=${1:-"fidelia 2014-2022.dump"}
if [[ ! -f "$dump" ]]; then
  echo "File dump tidak ditemukan: $dump" >&2
  exit 1
fi

work=$(mktemp)
trap 'rm -f "$work"' EXIT

# Restore only the three data streams the report uses. Do not apply dump SQL to the POS schema.
docker run --rm -i --network none postgres:17-alpine pg_restore \
  --file=- --data-only --no-owner --no-privileges \
  --table=transaksihd --table=transaksidtl --table=jasadtl < "$dump" |
  awk '
    BEGIN {
      allowed["COPY public.jasadtl (id, idhd, nama, harga, deskripsi, pajak) FROM stdin;"] = 1
      allowed["COPY public.transaksidtl (id, idhd, idjasa, qty, harga, biaya, diskon, therapist) FROM stdin;"] = 1
      allowed["COPY public.transaksihd (id, tanggal, nama, usrcrt, status, diskon, totalbiaya, jumlahbayar, pelangganbayar, kembalian, idmember) FROM stdin;"] = 1
    }
    !copy && allowed[$0] {
      delete allowed[$0]; sub(/^COPY public\./, "COPY pg_temp."); copy = 1; sections++; print; next
    }
    copy { print; if ($0 == "\\.") copy = 0 }
    END { if (sections != 3 || copy) exit 1 }
  ' > "$work"

{
  cat <<'SQL'
BEGIN;

CREATE TEMP TABLE jasadtl (
  id integer PRIMARY KEY, idhd integer, nama text, harga double precision,
  deskripsi text, pajak double precision
);
CREATE TEMP TABLE transaksidtl (
  id integer PRIMARY KEY, idhd text, idjasa integer, qty integer, harga double precision,
  biaya double precision, diskon numeric, therapist text
);
CREATE TEMP TABLE transaksihd (
  id text PRIMARY KEY, tanggal date, nama text, usrcrt text, status text, diskon double precision,
  totalbiaya double precision, jumlahbayar double precision, pelangganbayar double precision,
  kembalian double precision, idmember text
);
SQL
  cat "$work"
  cat <<'SQL'
CREATE SCHEMA IF NOT EXISTS fidelia_archive;

CREATE TABLE IF NOT EXISTS fidelia_archive.transactions (
  code text PRIMARY KEY,
  transaction_date date NOT NULL,
  customer_name text NOT NULL,
  status text NOT NULL,
  discount numeric NOT NULL,
  subtotal numeric NOT NULL,
  amount_paid numeric NOT NULL
);
CREATE INDEX IF NOT EXISTS archive_transactions_date_code
  ON fidelia_archive.transactions (transaction_date DESC, code DESC);
CREATE TABLE IF NOT EXISTS fidelia_archive.transaction_items (
  id integer PRIMARY KEY,
  transaction_code text NOT NULL REFERENCES fidelia_archive.transactions (code),
  name text NOT NULL,
  quantity integer NOT NULL,
  unit_price numeric NOT NULL,
  subtotal numeric NOT NULL,
  therapist text NOT NULL
);
CREATE INDEX IF NOT EXISTS archive_items_transaction
  ON fidelia_archive.transaction_items (transaction_code, id);

INSERT INTO fidelia_archive.transactions
SELECT id, tanggal, nama, status, diskon::numeric, totalbiaya::numeric, jumlahbayar::numeric
FROM pg_temp.transaksihd
WHERE tanggal >= DATE '2014-01-01' AND tanggal < DATE '2023-01-01'
ON CONFLICT (code) DO UPDATE SET
  transaction_date = EXCLUDED.transaction_date, customer_name = EXCLUDED.customer_name,
  status = EXCLUDED.status, discount = EXCLUDED.discount,
  subtotal = EXCLUDED.subtotal, amount_paid = EXCLUDED.amount_paid;

INSERT INTO fidelia_archive.transaction_items
SELECT d.id, d.idhd, COALESCE(j.nama, 'Item ' || d.idjasa), d.qty, d.harga::numeric,
       d.biaya::numeric, d.therapist
FROM pg_temp.transaksidtl d
JOIN pg_temp.transaksihd h ON h.id = d.idhd
LEFT JOIN pg_temp.jasadtl j ON j.id = d.idjasa
WHERE h.tanggal >= DATE '2014-01-01' AND h.tanggal < DATE '2023-01-01'
ON CONFLICT (id) DO UPDATE SET
  transaction_code = EXCLUDED.transaction_code, name = EXCLUDED.name, quantity = EXCLUDED.quantity,
  unit_price = EXCLUDED.unit_price, subtotal = EXCLUDED.subtotal, therapist = EXCLUDED.therapist;

COMMIT;
SELECT COUNT(*) AS transaksi, MIN(transaction_date) AS tanggal_awal, MAX(transaction_date) AS tanggal_akhir
FROM fidelia_archive.transactions;
SQL
} | docker compose exec -T postgres sh -c 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
