-- Jadwal bersihkan boleh 1, 2, 3 atau 6 bulan sekali.
-- SQLite tidak bisa mengubah CHECK, jadi tabel units dibangun ulang. Data tidak berubah.
PRAGMA defer_foreign_keys = true;

CREATE TABLE units_baru (
  id              TEXT PRIMARY KEY,
  kode            TEXT NOT NULL,
  kode_kecil      TEXT NOT NULL UNIQUE,
  lokasi          TEXT NOT NULL,
  merk            TEXT NOT NULL,
  pk              TEXT NOT NULL,
  interval_bulan  INTEGER NOT NULL DEFAULT 3 CHECK (interval_bulan IN (1, 2, 3, 6)),
  tanggal_pasang  TEXT,
  catatan         TEXT NOT NULL DEFAULT '',
  dibuat          INTEGER NOT NULL,
  dibuat_oleh     TEXT NOT NULL DEFAULT '',
  diubah          INTEGER,
  diubah_oleh     TEXT
);

INSERT INTO units_baru (id, kode, kode_kecil, lokasi, merk, pk, interval_bulan, tanggal_pasang, catatan, dibuat, dibuat_oleh, diubah, diubah_oleh)
  SELECT id, kode, kode_kecil, lokasi, merk, pk, interval_bulan, tanggal_pasang, catatan, dibuat, dibuat_oleh, diubah, diubah_oleh FROM units;

DROP TABLE units;
ALTER TABLE units_baru RENAME TO units;

PRAGMA defer_foreign_keys = false;
