-- Struktur database Buku Service AC (Cloudflare D1 / SQLite)

CREATE TABLE units (
  id              TEXT PRIMARY KEY,
  kode            TEXT NOT NULL,
  kode_kecil      TEXT NOT NULL UNIQUE,      -- kode huruf kecil, agar kode tidak dobel
  lokasi          TEXT NOT NULL,
  merk            TEXT NOT NULL,
  pk              TEXT NOT NULL,
  interval_bulan  INTEGER NOT NULL DEFAULT 3 CHECK (interval_bulan BETWEEN 1 AND 3),
  tanggal_pasang  TEXT,                      -- YYYY-MM-DD
  catatan         TEXT NOT NULL DEFAULT '',
  dibuat          INTEGER NOT NULL,          -- milidetik sejak 1970
  dibuat_oleh     TEXT NOT NULL DEFAULT '',
  diubah          INTEGER,
  diubah_oleh     TEXT
);

CREATE TABLE riwayat (
  id           TEXT PRIMARY KEY,
  unit_id      TEXT NOT NULL REFERENCES units(id),
  tanggal      TEXT NOT NULL,                -- YYYY-MM-DD
  tindakan     TEXT NOT NULL,
  teknisi      TEXT NOT NULL DEFAULT '',
  biaya        INTEGER NOT NULL DEFAULT 0 CHECK (biaya >= 0),
  catatan      TEXT NOT NULL DEFAULT '',
  dibuat       INTEGER NOT NULL,
  dibuat_oleh  TEXT NOT NULL DEFAULT ''
);

CREATE INDEX riwayat_unit ON riwayat(unit_id, tanggal);
CREATE INDEX riwayat_tanggal ON riwayat(tanggal);
