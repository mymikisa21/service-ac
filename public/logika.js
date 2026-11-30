/* Logika inti Buku Service AC (tanpa tampilan).
 * Dipakai bersama oleh tampilan (browser), API (Cloudflare) dan tes. */

var TINDAKAN = ["Pasang", "Bersihkan / cuci AC", "Isi freon", "Perbaikan", "Ganti sparepart", "Cek / pemeriksaan", "Pindah lokasi", "Bongkar"];
// Hanya pasang dan bersihkan yang menghitung ulang jadwal bersihkan berikutnya.
var RESET_JADWAL = ["Pasang", "Bersihkan / cuci AC"];
var MAKS_BULAN = 6; // jadwal bersihkan paling lama 6 bulan sekali
var PILIHAN_BULAN = [1, 2, 3, 6]; // pilihan jadwal bersihkan per AC (bulan)
var LOKASI_TETAP = ["Kedinding", "Pakuwon City", "Pucang", "Wiyung", "Sidoarjo"];
var BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function pad(n) { return (n < 10 ? "0" : "") + n; }

// "YYYY-MM-DD" untuk tanggal lokal hari ini (atau Date yang diberikan)
function tanggalIso(d) {
  d = d || new Date();
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

function validTanggal(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var p = s.split("-").map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
}

// Tambah bulan; tanggal 31 Jan + 1 bulan = 28/29 Feb (tidak meluber ke Maret)
function tambahBulan(iso, bulan) {
  var p = iso.split("-").map(Number);
  var total = p[0] * 12 + (p[1] - 1) + bulan;
  var y = Math.floor(total / 12), m = total % 12;
  var akhir = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return y + "-" + pad(m + 1) + "-" + pad(Math.min(p[2], akhir));
}

function selisihHari(dariIso, keIso) {
  var a = dariIso.split("-").map(Number), b = keIso.split("-").map(Number);
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}

function formatTanggal(iso) {
  if (!validTanggal(iso)) return "-";
  var p = iso.split("-").map(Number);
  return p[2] + " " + BULAN[p[1] - 1] + " " + p[0];
}

function formatRupiah(n) {
  n = Math.round(Number(n) || 0);
  return "Rp " + String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

// Terima "150.000", "150000", "Rp 150.000" -> 150000. Kosong -> 0. Tidak valid -> null.
function bacaRupiah(s) {
  if (s === undefined || s === null) return 0;
  var t = String(s).replace(/rp/i, "").replace(/[\s.]/g, "").replace(",", ".");
  if (t === "") return 0;
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  return Math.round(Number(t));
}

function urutRiwayat(list) {
  return list.slice().sort(function (a, b) {
    if (a.tanggal !== b.tanggal) return a.tanggal < b.tanggal ? 1 : -1;
    return (b.dibuat || 0) - (a.dibuat || 0);
  });
}

/**
 * Hitung status satu unit AC.
 * unit: {intervalBulan, tanggalPasang}
 * riwayat: catatan milik unit ini
 * hasil: {status: "aman"|"segera"|"terlambat"|"nonaktif"|"belum", jatuhTempo, sisaHari, terakhir}
 */
function statusUnit(unit, riwayat, hariIni, batasSegera) {
  hariIni = hariIni || tanggalIso();
  batasSegera = batasSegera == null ? 14 : batasSegera;
  var urut = urutRiwayat(riwayat || []);
  var terakhir = urut[0] || null;
  if (terakhir && (terakhir.tindakan === "Bongkar")) {
    return { status: "nonaktif", jatuhTempo: null, sisaHari: null, terakhir: terakhir };
  }
  var dasar = null;
  for (var i = 0; i < urut.length; i++) {
    if (RESET_JADWAL.indexOf(urut[i].tindakan) >= 0) { dasar = urut[i].tanggal; break; }
  }
  if (!dasar && validTanggal(unit.tanggalPasang)) dasar = unit.tanggalPasang;
  if (!dasar) return { status: "belum", jatuhTempo: null, sisaHari: null, terakhir: terakhir };
  var interval = Number(unit.intervalBulan) > 0 ? Math.min(Number(unit.intervalBulan), MAKS_BULAN) : MAKS_BULAN;
  var jatuh = tambahBulan(dasar, interval);
  var sisa = selisihHari(hariIni, jatuh);
  var st = sisa < 0 ? "terlambat" : (sisa <= batasSegera ? "segera" : "aman");
  return { status: st, jatuhTempo: jatuh, sisaHari: sisa, terakhir: terakhir };
}

function validasiUnit(u, semuaUnit, idSendiri) {
  var e = [];
  var kode = (u.kode || "").trim();
  if (!kode) e.push("Kode barang wajib diisi.");
  else if (kode.length > 40) e.push("Kode barang maksimal 40 huruf.");
  else if ((semuaUnit || []).some(function (x) { return x.id !== idSendiri && (x.kode || "").trim().toLowerCase() === kode.toLowerCase(); }))
    e.push("Kode barang \"" + kode + "\" sudah dipakai AC lain.");
  if (!(u.lokasi || "").trim()) e.push("Lokasi wajib diisi.");
  if (!(u.merk || "").trim()) e.push("Merk AC wajib diisi.");
  if (!(u.pk || "").trim()) e.push("Besar AC (PK) wajib diisi.");
  var iv = Number(u.intervalBulan);
  if (PILIHAN_BULAN.indexOf(iv) < 0) e.push("Jadwal bersihkan harus " + PILIHAN_BULAN.join(", ").replace(/, (\d+)$/, " atau $1") + " bulan sekali.");
  if (u.tanggalPasang && !validTanggal(u.tanggalPasang)) e.push("Tanggal pasang tidak valid.");
  return e;
}

function validasiRiwayat(r, hariIni) {
  var e = [];
  hariIni = hariIni || tanggalIso();
  if (!r.unitId) e.push("Pilih AC yang diservis.");
  if (!validTanggal(r.tanggal)) e.push("Tanggal tidak valid.");
  else if (r.tanggal > hariIni) e.push("Tanggal tidak boleh di masa depan.");
  if (TINDAKAN.indexOf(r.tindakan) < 0) e.push("Pilih tindakan.");
  if (r.biaya === null || r.biaya < 0) e.push("Biaya harus angka, contoh 150000.");
  if (r.sisaFreon !== null && r.sisaFreon !== undefined && !(r.sisaFreon >= 0 && r.sisaFreon <= 1000)) e.push("Sisa freon harus angka psi, contoh 70.");
  if ((r.catatan || "").length > 500) e.push("Catatan maksimal 500 huruf.");
  return e;
}

// Sisa freon dalam psi: "" -> null (tidak diukur), "65,5" -> 65.5, teks lain -> NaN
function bacaFreon(s) {
  if (s === undefined || s === null) return null;
  var t = String(s).replace(/psi/i, "").replace(/\s/g, "").replace(",", ".");
  if (t === "") return null;
  if (!/^\d+(\.\d+)?$/.test(t)) return NaN;
  return Math.round(Number(t) * 10) / 10;
}

function formatFreon(v) {
  return v === null || v === undefined || v === "" ? "" : String(v).replace(".", ",") + " psi";
}

function totalBiaya(list) {
  return (list || []).reduce(function (s, r) { return s + (Number(r.biaya) || 0); }, 0);
}

function csvSel(v) {
  var s = v == null ? "" : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // cegah formula Excel
  return /[",;\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

// Cadangan / laporan dalam format CSV (dibuka di Excel)
function buatCsv(units, riwayat) {
  var peta = {};
  units.forEach(function (u) { peta[u.id] = u; });
  var baris = [["tanggal", "kode barang", "lokasi", "merk ac", "besar ac", "tindakan", "teknisi", "sisa freon (psi)", "biaya", "catatan"]];
  urutRiwayat(riwayat).forEach(function (r) {
    var u = peta[r.unitId] || {};
    baris.push([r.tanggal, u.kode, u.lokasi, u.merk, u.pk, r.tindakan, r.teknisi, r.sisaFreon == null ? "" : r.sisaFreon, Number(r.biaya) || 0, r.catatan]);
  });
  return "﻿" + baris.map(function (b) { return b.map(csvSel).join(","); }).join("\r\n");
}

// "pakuwon city " -> "Pakuwon City" (lokasi tetap); lokasi lain dirapikan spasinya saja
function normalLokasi(s) {
  var t = String(s || "").trim().replace(/\s+/g, " ");
  for (var i = 0; i < LOKASI_TETAP.length; i++) if (LOKASI_TETAP[i].toLowerCase() === t.toLowerCase()) return LOKASI_TETAP[i];
  return t;
}

// Kelompokkan unit per lokasi: 5 lokasi tetap selalu ada (urutan tetap), lokasi lain menyusul urut abjad
function grupLokasi(units) {
  var peta = {}, urut = LOKASI_TETAP.slice();
  LOKASI_TETAP.forEach(function (l) { peta[l] = []; });
  var lain = [];
  (units || []).forEach(function (u) {
    var l = normalLokasi(u.lokasi) || "Tanpa lokasi";
    if (!peta[l]) { peta[l] = []; lain.push(l); }
    peta[l].push(u);
  });
  return urut.concat(lain.sort()).map(function (l) { return { lokasi: l, units: peta[l] }; });
}

export {
  LOKASI_TETAP,
  normalLokasi,
  grupLokasi,
  TINDAKAN,
  MAKS_BULAN,
  PILIHAN_BULAN,
  RESET_JADWAL,
  tanggalIso,
  validTanggal,
  tambahBulan,
  selisihHari,
  formatTanggal,
  formatRupiah,
  bacaRupiah,
  bacaFreon,
  formatFreon,
  urutRiwayat,
  statusUnit,
  validasiUnit,
  validasiRiwayat,
  totalBiaya,
  buatCsv
};
