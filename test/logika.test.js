import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../public/logika.js";

test("tambahBulan menjaga akhir bulan", () => {
  assert.equal(L.tambahBulan("2026-09-19", 3), "2026-12-19");
  assert.equal(L.tambahBulan("2026-11-30", 3), "2027-02-28");
  assert.equal(L.tambahBulan("2027-11-30", 3), "2028-02-29");
  assert.equal(L.tambahBulan("2026-01-31", 1), "2026-02-28");
});

test("validTanggal", () => {
  assert.ok(L.validTanggal("2026-02-28"));
  assert.ok(!L.validTanggal("2026-02-30"));
  assert.ok(!L.validTanggal("19 septembr 2026"));
});

test("status: dihitung dari tanggal pasang bila belum ada riwayat", () => {
  const s = L.statusUnit({ intervalBulan: 3, tanggalPasang: "2026-09-19" }, [], "2026-11-30");
  assert.equal(s.jatuhTempo, "2026-12-19");
  assert.equal(s.sisaHari, 19);
  assert.equal(s.status, "aman");
});

test("status: segera dan terlambat", () => {
  const u = { intervalBulan: 3, tanggalPasang: "2026-09-19" };
  assert.equal(L.statusUnit(u, [], "2026-12-10").status, "segera");
  assert.equal(L.statusUnit(u, [], "2026-12-20").status, "terlambat");
  assert.equal(L.statusUnit(u, [], "2026-12-19").status, "segera");
});

test("status: bersihkan mereset jadwal, freon & cek tidak", () => {
  const u = { intervalBulan: 3, tanggalPasang: "2026-01-01" };
  const r = [
    { tanggal: "2026-10-01", tindakan: "Bersihkan / cuci AC" },
    { tanggal: "2026-11-15", tindakan: "Cek / pemeriksaan" },
    { tanggal: "2026-11-20", tindakan: "Isi freon" },
  ];
  const s = L.statusUnit(u, r, "2026-11-30");
  assert.equal(s.jatuhTempo, "2027-01-01");
  assert.equal(s.terakhir.tindakan, "Isi freon");
});

test("status: dibongkar = tidak aktif; tanpa data = belum", () => {
  assert.equal(L.statusUnit({ intervalBulan: 3 }, [{ tanggal: "2026-11-01", tindakan: "Bongkar" }], "2026-11-30").status, "nonaktif");
  assert.equal(L.statusUnit({ intervalBulan: 3 }, [], "2026-11-30").status, "belum");
});

test("rupiah", () => {
  assert.equal(L.formatRupiah(1500000), "Rp 1.500.000");
  assert.equal(L.bacaRupiah("Rp 150.000"), 150000);
  assert.equal(L.bacaRupiah(""), 0);
  assert.equal(L.bacaRupiah("abc"), null);
  assert.equal(L.totalBiaya([{ biaya: 150000 }, { biaya: 75000 }, {}]), 225000);
});

test("validasi unit: wajib isi & kode unik", () => {
  const ada = [{ id: "a", kode: "CHG2pk" }];
  assert.deepEqual(L.validasiUnit({ kode: "X1", lokasi: "a", merk: "b", pk: "1 pk", intervalBulan: 3 }, ada), []);
  assert.ok(L.validasiUnit({ kode: "chg2PK", lokasi: "a", merk: "b", pk: "1", intervalBulan: 3 }, ada)[0].includes("sudah dipakai"));
  assert.deepEqual(L.validasiUnit({ kode: "CHG2pk", lokasi: "a", merk: "b", pk: "1", intervalBulan: 3 }, ada, "a"), []);
  assert.equal(L.validasiUnit({ kode: "", lokasi: "", merk: "", pk: "", intervalBulan: 0 }, []).length, 5);
});

test("validasi riwayat", () => {
  const ok = { unitId: "a", tanggal: "2026-11-30", tindakan: "Isi freon", biaya: 0 };
  assert.deepEqual(L.validasiRiwayat(ok, "2026-11-30"), []);
  assert.equal(L.validasiRiwayat({ ...ok, tanggal: "2026-12-01" }, "2026-11-30").length, 1);
  assert.equal(L.validasiRiwayat({ ...ok, biaya: null }, "2026-11-30").length, 1);
  assert.equal(L.validasiRiwayat({ ...ok, tindakan: "Lain" }, "2026-11-30").length, 1);
  assert.deepEqual(L.validasiRiwayat({ ...ok, sisaFreon: 70 }, "2026-11-30"), []);
  assert.deepEqual(L.validasiRiwayat({ ...ok, sisaFreon: null }, "2026-11-30"), []);
  assert.equal(L.validasiRiwayat({ ...ok, sisaFreon: NaN }, "2026-11-30").length, 1);
  assert.equal(L.validasiRiwayat({ ...ok, sisaFreon: -5 }, "2026-11-30").length, 1);
});

test("baca dan tampilkan sisa freon", () => {
  assert.equal(L.bacaFreon(""), null);
  assert.equal(L.bacaFreon("70"), 70);
  assert.equal(L.bacaFreon("65,5 psi"), 65.5);
  assert.ok(Number.isNaN(L.bacaFreon("banyak")));
  assert.equal(L.formatFreon(65.5), "65,5 psi");
  assert.equal(L.formatFreon(null), "");
});

test("CSV: urut terbaru dulu, aman untuk Excel", () => {
  const csv = L.buatCsv(
    [{ id: "a", kode: "CHG2pk", lokasi: "pakuwon city", merk: "changhong", pk: "2 pk" }],
    [
      { unitId: "a", tanggal: "2026-09-19", tindakan: "Pasang", biaya: 0 },
      { unitId: "a", tanggal: "2026-11-01", tindakan: "Bersihkan / cuci AC", biaya: 75000, catatan: "=HACK, kotor" },
    ]);
  const baris = csv.replace("﻿", "").split("\r\n");
  assert.equal(baris.length, 3);
  assert.ok(baris[1].startsWith("2026-11-01,CHG2pk"));
  assert.ok(baris[1].endsWith("\"'=HACK, kotor\""));
});

test("jadwal bersihkan: pilihan 1, 2, 3 atau 6 bulan", () => {
  const base = { kode: "A", lokasi: "a", merk: "b", pk: "1 pk" };
  assert.equal(L.validasiUnit({ ...base, intervalBulan: 4 }, []).length, 1);
  assert.equal(L.validasiUnit({ ...base, intervalBulan: 12 }, []).length, 1);
  assert.deepEqual(L.validasiUnit({ ...base, intervalBulan: 2 }, []), []);
  assert.deepEqual(L.validasiUnit({ ...base, intervalBulan: 6 }, []), []);
  assert.equal(L.statusUnit({ intervalBulan: 6, tanggalPasang: "2026-09-19" }, [], "2026-11-30").jatuhTempo, "2027-03-19");
  assert.equal(L.statusUnit({ intervalBulan: 12, tanggalPasang: "2026-09-19" }, [], "2026-11-30").jatuhTempo, "2027-03-19");
  assert.equal(L.statusUnit({ intervalBulan: 2, tanggalPasang: "2026-09-19" }, [], "2026-11-30").jatuhTempo, "2026-11-19");
});

test("lokasi: dirapikan dan dikelompokkan, 5 lokasi tetap selalu muncul", () => {
  assert.equal(L.normalLokasi("  pakuwon   city "), "Pakuwon City");
  assert.equal(L.normalLokasi("gudang baru"), "gudang baru");
  const g = L.grupLokasi([{ lokasi: "pakuwon city" }, { lokasi: "Pakuwon City" }, { lokasi: "Gresik" }, { lokasi: "" }]);
  assert.deepEqual(g.map(x => x.lokasi), ["Kedinding", "Pakuwon City", "Pucang", "Wiyung", "Sidoarjo", "Gresik", "Tanpa lokasi"]);
  assert.equal(g[1].units.length, 2);
  assert.equal(g[0].units.length, 0);
});
