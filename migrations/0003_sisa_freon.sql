-- Sisa freon (tekanan, satuan psi) yang diukur teknisi saat service. Boleh kosong.
ALTER TABLE riwayat ADD COLUMN sisa_freon REAL CHECK (sisa_freon IS NULL OR (sisa_freon >= 0 AND sisa_freon <= 1000));
