-- Data awal dari buku laporan Excel (sudah tercatat di versi pertama program)
INSERT INTO units (id, kode, kode_kecil, lokasi, merk, pk, interval_bulan, tanggal_pasang, catatan, dibuat, dibuat_oleh)
VALUES ('chg2pk', 'CHG2pk', 'chg2pk', 'Pakuwon City', 'changhong', '2 pk', 3, '2026-09-19', '', 1795996800000, 'impor-excel');

INSERT INTO riwayat (id, unit_id, tanggal, tindakan, teknisi, biaya, catatan, dibuat, dibuat_oleh)
VALUES ('chg2pk-pasang', 'chg2pk', '2026-09-19', 'Pasang', '', 0, 'Dari buku laporan Excel', 1795996800000, 'impor-excel');
