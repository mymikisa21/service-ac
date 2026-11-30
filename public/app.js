/* Tampilan Buku Service AC. Data diambil dari /api (lihat src/api.js). */
import * as L from "./logika.js";

(function () {
  "use strict";
  var state = { units: [], riwayat: [], loadedU: false, loadedR: false, saya: null, filter: { q: "", lokasi: "", status: "" }, rFilter: { unit: "", bulan: "" }, draftUnit: null };
  var $view = document.getElementById("view");

  // ---------- util ----------
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function toast(msg) {
    var r = document.getElementById("toast-root");
    r.innerHTML = '<div class="toast" role="status">' + esc(msg) + "</div>";
    clearTimeout(toast.t); toast.t = setTimeout(function () { r.innerHTML = ""; }, 2600);
  }
  var STATUS_LABEL = { terlambat: "Lewat jadwal", segera: "Segera bersihkan", aman: "Aman", nonaktif: "Dibongkar", belum: "Belum ada jadwal" };
  var URUT_STATUS = { terlambat: 0, segera: 1, belum: 2, aman: 3, nonaktif: 4 };
  function riwayatUnit(id) { return state.riwayat.filter(function (r) { return r.unitId === id; }); }
  function unitById(id) { return state.units.find(function (u) { return u.id === id; }); }
  function infoUnit(u) { return L.statusUnit(u, riwayatUnit(u.id), L.tanggalIso()); }
  function teksJatuh(s) {
    if (s.status === "nonaktif") return "AC sudah dibongkar";
    if (!s.jatuhTempo) return "Isi tanggal pasang agar jadwal muncul";
    if (s.sisaHari < 0) return "Telat bersihkan " + (-s.sisaHari) + " hari (jadwal " + L.formatTanggal(s.jatuhTempo) + ")";
    if (s.sisaHari === 0) return "Jadwal bersihkan hari ini";
    return "Bersihkan berikutnya " + L.formatTanggal(s.jatuhTempo) + " (" + s.sisaHari + " hari lagi)";
  }
  var CEK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  // Hak akses (sama dengan src/auth.js; server tetap memeriksa ulang)
  var LEVEL = { karyawan: 1, admin: 2, supervisor: 3 };
  var IZIN = { catatRiwayat: "karyawan", kelolaAc: "admin", hapusRiwayat: "admin", hapusAc: "supervisor" };
  function bisa(aksi) { return !!state.saya && (LEVEL[state.saya.level] || 0) >= LEVEL[IZIN[aksi]]; }
  function pill(st) { return '<span class="pill ' + st + '">' + STATUS_LABEL[st] + "</span>"; }
  function unitCard(u) {
    var s = infoUnit(u);
    return '<button class="unit ' + s.status + '" data-open="' + esc(u.id) + '">' +
      '<span class="kode">' + esc(u.kode) + "</span>" + pill(s.status) +
      '<span class="meta">' + esc(L.normalLokasi(u.lokasi)) + " · " + esc(u.merk) + " " + esc(u.pk) + (u.contoh ? ' <span class="sample">contoh</span>' : "") + "</span>" +
      '<span class="due">' + esc(teksJatuh(s)) + "</span></button>";
  }
  function lokasiList() {
    return L.grupLokasi(state.units).map(function (g) { return g.lokasi; }).filter(function (l) { return l !== "Tanpa lokasi"; });
  }
  function emptyIcon() { return '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><rect x="2" y="5" width="20" height="9" rx="2"/><path d="M6 11h12M7 17v2M12 17v3M17 17v2"/></svg>'; }
  function loading() { return !(state.loadedU && state.loadedR); }

  // ---------- views ----------
  function viewBeranda() {
    if (loading()) return '<div class="empty">Memuat data AC…</div>';
    if (!state.units.length) {
      return '<div class="panel empty">' + emptyIcon() + '<h2 style="margin-top:8px">Belum ada AC terdaftar</h2><p>Mulai dengan menambahkan AC pertama: kode barang, lokasi, merk dan besar PK.</p><button class="btn primary" data-act="add-unit">+ Tambah AC</button></div>';
    }
    var grup = L.grupLokasi(state.units);
    var pilih = state.lokasiBeranda || "";
    if (pilih && !grup.some(function (g) { return g.lokasi === pilih; })) pilih = state.lokasiBeranda = "";
    var units = pilih ? grup.find(function (g) { return g.lokasi === pilih; }).units : state.units;
    var ids = {}; units.forEach(function (u) { ids[u.id] = 1; });
    var infos = units.map(function (u) { return { u: u, s: infoUnit(u) }; });
    var hit = function (st) { return infos.filter(function (x) { return x.s.status === st; }).length; };
    var aktif = infos.filter(function (x) { return x.s.status !== "nonaktif"; }).length;
    var perlu = infos.filter(function (x) { return x.s.status === "terlambat" || x.s.status === "segera"; })
      .sort(function (a, b) { return a.s.sisaHari - b.s.sisaHari; });
    var bulanIni = L.tanggalIso().slice(0, 7);
    var rLok = state.riwayat.filter(function (r) { return ids[r.unitId]; });
    var rBulan = rLok.filter(function (r) { return (r.tanggal || "").slice(0, 7) === bulanIni; });
    var terbaru = L.urutRiwayat(rLok).slice(0, 5);
    var dimana = pilih ? " di " + esc(pilih) : "";

    // pemisah lokasi
    var h = '<div class="stack"><div class="loc-tabs" role="tablist" aria-label="Pilih lokasi">' +
      '<button role="tab" aria-selected="' + (!pilih) + '" data-lok="">Semua lokasi <span>' + state.units.length + "</span></button>" +
      grup.map(function (g) { return '<button role="tab" aria-selected="' + (g.lokasi === pilih) + '" data-lok="' + esc(g.lokasi) + '">' + esc(g.lokasi) + " <span>" + g.units.length + "</span></button>"; }).join("") + "</div>";

    h += '<div class="summary">' +
      '<button data-goto-status=""><b>' + aktif + "</b><span>AC aktif" + dimana + "</span></button>" +
      '<button class="late" data-goto-status="terlambat"><b>' + hit("terlambat") + "</b><span>Lewat jadwal</span></button>" +
      '<button class="soon" data-goto-status="segera"><b>' + hit("segera") + "</b><span>Segera (≤14 hari)</span></button>" +
      '<button class="ok" data-goto-status="aman"><b>' + hit("aman") + "</b><span>Aman</span></button></div>";

    var telat = hit("terlambat");
    if (perlu.length) h += '<div class="reminder" role="status"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg><div><b>Pengingat bersihkan AC' + dimana + '</b><div class="small">' +
      (telat ? telat + " AC sudah lewat jadwal 3 bulan belum dibersihkan. " : "") + (perlu.length - telat ? (perlu.length - telat) + " AC harus dibersihkan dalam 14 hari." : "") + "</div></div></div>";

    h += '<div class="stack"><h2>Perlu dibersihkan' + dimana + "</h2>";
    h += perlu.length ? perlu.map(function (x) { return '<div class="due-item">' + unitCard(x.u) + (bisa("catatRiwayat") ? '<button class="btn" data-bersih="' + esc(x.u.id) + '">' + CEK + "Sudah dibersihkan hari ini</button>" : "") + "</div>"; }).join("") : '<div class="panel muted">Semua AC' + dimana + " sudah dibersihkan sesuai jadwal. Tidak ada yang jatuh tempo dalam 14 hari.</div>";
    h += "</div>";

    if (!pilih) {
      // ringkasan tiap lokasi
      h += '<div class="stack"><h2>Per lokasi</h2><div class="loc-grid">' + grup.map(function (g) {
        var st = g.units.map(function (u) { return infoUnit(u).status; });
        var n = function (k) { return st.filter(function (x) { return x === k; }).length; };
        var lt = n("terlambat"), sg = n("segera");
        return '<button class="loc-card' + (lt ? " has-late" : sg ? " has-soon" : !g.units.length ? " is-empty" : "") + '" data-lok="' + esc(g.lokasi) + '"><b>' + esc(g.lokasi) + '</b><span class="muted small">' + (g.units.length ? g.units.length + " AC" : "Belum ada AC") + "</span>" +
          '<span class="row" style="gap:6px">' + (lt ? '<span class="pill terlambat">' + lt + " lewat</span>" : "") + (sg ? '<span class="pill segera">' + sg + " segera</span>" : "") + (!lt && !sg && g.units.length ? '<span class="pill aman">Semua aman</span>' : "") + "</span></button>";
      }).join("") + "</div></div>";
    } else {
      h += '<div class="stack"><div class="row spread"><h2>Semua AC di ' + esc(pilih) + " (" + units.length + ")</h2>" + (bisa("kelolaAc") ? '<button class="btn ghost" data-act="add-unit">+ Tambah AC</button>' : "") + "</div>";
      h += units.length ? infos.slice().sort(function (a, b) { return (URUT_STATUS[a.s.status] - URUT_STATUS[b.s.status]) || a.u.kode.localeCompare(b.u.kode); }).map(function (x) { return unitCard(x.u); }).join("") : '<div class="panel muted">Belum ada AC di lokasi ini.</div>';
      h += "</div>";
    }

    h += '<div class="panel stack"><div class="row spread"><h2>Bulan ini' + dimana + '</h2><span class="muted small">' + rBulan.length + " catatan</span></div>" +
      '<div class="row spread"><span class="muted">Total biaya service</span><b class="mono">' + L.formatRupiah(L.totalBiaya(rBulan)) + "</b></div></div>";

    h += '<div class="stack"><div class="row spread"><h2>Catatan terbaru</h2><a class="btn ghost" href="#riwayat">Lihat semua</a></div>';
    h += terbaru.length ? '<div class="panel"><ul class="timeline">' + terbaru.map(itemTimeline).join("") + "</ul></div>" : '<div class="panel muted">Belum ada catatan service' + dimana + ".</div>";
    h += "</div></div>";
    return h;
  }

  function itemTimeline(r, tanpaUnit) {
    var u = unitById(r.unitId) || { kode: "(AC terhapus)", lokasi: "" };
    return "<li><div class=\"when\">" + L.formatTanggal(r.tanggal) + (r.teknisi ? " · " + esc(r.teknisi) : "") + "</div>" +
      "<div><b>" + esc(r.tindakan) + "</b>" + (tanpaUnit === true ? "" : ' <span class="mono small">' + esc(u.kode) + '</span> <span class="muted small">' + esc(u.lokasi) + "</span>") +
      (r.sisaFreon != null ? ' · <span class="mono small">Freon ' + esc(L.formatFreon(r.sisaFreon)) + "</span>" : "") +
      (Number(r.biaya) ? ' · <span class="mono small">' + L.formatRupiah(r.biaya) + "</span>" : "") + "</div>" +
      (r.catatan ? '<div class="muted small">' + esc(r.catatan) + "</div>" : "") + "</li>";
  }

  function viewDaftar() {
    if (loading()) return '<div class="empty">Memuat data AC…</div>';
    var f = state.filter;
    var lok = lokasiList();
    var list = state.units.map(function (u) { return { u: u, s: infoUnit(u) }; }).filter(function (x) {
      var q = f.q.trim().toLowerCase();
      if (q && [x.u.kode, x.u.lokasi, x.u.merk, x.u.pk].join(" ").toLowerCase().indexOf(q) < 0) return false;
      if (f.lokasi && L.normalLokasi(x.u.lokasi) !== f.lokasi) return false;
      if (f.status && x.s.status !== f.status) return false;
      return true;
    }).sort(function (a, b) { return (URUT_STATUS[a.s.status] - URUT_STATUS[b.s.status]) || ((a.s.sisaHari || 0) - (b.s.sisaHari || 0)) || a.u.kode.localeCompare(b.u.kode); });

    var h = '<div class="stack"><div class="row spread"><h2>Daftar AC <span class="muted small">(' + state.units.length + ")</span></h2>" +
      (bisa("kelolaAc") ? '<button class="btn primary" data-act="add-unit">+ Tambah AC</button>' : "") + "</div>";
    h += '<div class="toolbar"><input id="f-q" type="search" placeholder="Cari kode, lokasi, merk…" value="' + esc(f.q) + '" aria-label="Cari AC">' +
      '<select id="f-lokasi" aria-label="Filter lokasi"><option value="">Semua lokasi</option>' + lok.map(function (l) { return '<option' + (l === f.lokasi ? " selected" : "") + ">" + esc(l) + "</option>"; }).join("") + "</select>" +
      '<select id="f-status" aria-label="Filter status"><option value="">Semua status</option>' + Object.keys(STATUS_LABEL).map(function (k) { return '<option value="' + k + '"' + (k === f.status ? " selected" : "") + ">" + STATUS_LABEL[k] + "</option>"; }).join("") + "</select></div>";
    if (!state.units.length) h += '<div class="panel empty">' + emptyIcon() + "<p>Belum ada AC. Tekan <b>+ Tambah AC</b> untuk mulai.</p></div>";
    else if (!list.length) h += '<div class="panel empty">Tidak ada AC yang cocok dengan pencarian.</div>';
    else h += list.map(function (x) { return unitCard(x.u); }).join("");
    return h + "</div>";
  }

  function viewCatat(prefUnit) {
    if (loading()) return '<div class="empty">Memuat data AC…</div>';
    if (!state.units.length) return '<div class="panel empty">' + emptyIcon() + '<p>Tambahkan AC dulu sebelum mencatat service.</p><button class="btn primary" data-act="add-unit">+ Tambah AC</button></div>';
    if (!bisa("catatRiwayat")) return '<div class="panel">Akun Anda belum diberi izin mencatat. Hubungi admin.</div>';
    var aktif = state.units.filter(function (u) { return infoUnit(u).status !== "nonaktif"; }).sort(function (a, b) { return a.kode.localeCompare(b.kode); });
    var opsi = aktif.map(function (u) { return '<option value="' + esc(u.id) + '"' + (u.id === prefUnit ? " selected" : "") + ">" + esc(u.kode) + " · " + esc(u.lokasi) + " (" + esc(u.merk) + " " + esc(u.pk) + ")</option>"; }).join("");
    return '<form id="form-catat" class="panel stack" novalidate>' +
      '<h2>Catat service / tindakan AC</h2>' +
      '<label class="f">AC yang dikerjakan<select id="c-unit" required><option value="">Pilih AC…</option>' + opsi + "</select></label>" +
      '<div class="f" role="group" aria-labelledby="lbl-tindakan"><span id="lbl-tindakan" style="font-weight:600;font-size:.9rem">Tindakan</span><div class="chips">' +
      L.TINDAKAN.map(function (t, i) { return '<label><input type="radio" name="c-tindakan" id="c-t' + i + '" value="' + esc(t) + '"><span>' + esc(t) + "</span></label>"; }).join("") + "</div></div>" +
      '<div class="grid2"><label class="f">Tanggal<input id="c-tanggal" type="date" max="' + L.tanggalIso() + '" value="' + L.tanggalIso() + '" required></label>' +
      '<label class="f">Nama teknisi / petugas<input id="c-teknisi" type="text" maxlength="60" autocomplete="off" list="dl-teknisi" placeholder="cth. Pak Budi"></label></div>' +
      '<datalist id="dl-teknisi">' + teknisiList().map(function (t) { return "<option value=\"" + esc(t) + "\">"; }).join("") + "</datalist>" +
      '<label class="f">Sisa freon (psi) <small>Hasil ukur manometer. Kosongkan bila tidak diukur</small><input id="c-freon" type="text" inputmode="decimal" placeholder="cth. 70"></label>' +
      '<label class="f">Biaya (Rp) <small>Kosongkan bila gratis / garansi</small><input id="c-biaya" type="text" inputmode="numeric" placeholder="cth. 150000"></label>' +
      '<label class="f">Catatan <small>Kerusakan, sparepart yang diganti, keluhan, dll.</small><textarea id="c-catatan" maxlength="500"></textarea></label>' +
      '<div id="c-err"></div><button class="btn primary block" type="submit" id="c-simpan">Simpan catatan</button></form>';
  }
  function teknisiList() { var s = {}; state.riwayat.forEach(function (r) { if (r.teknisi) s[r.teknisi] = 1; }); return Object.keys(s).sort(); }

  function viewRiwayat() {
    if (loading()) return '<div class="empty">Memuat riwayat…</div>';
    var f = state.rFilter;
    var bulanSet = {}; state.riwayat.forEach(function (r) { if (r.tanggal) bulanSet[r.tanggal.slice(0, 7)] = 1; });
    var bulan = Object.keys(bulanSet).sort().reverse();
    var list = L.urutRiwayat(state.riwayat.filter(function (r) {
      return (!f.unit || r.unitId === f.unit) && (!f.bulan || (r.tanggal || "").slice(0, 7) === f.bulan);
    }));
    var namaBulan = function (ym) { var p = ym.split("-"); return L.formatTanggal(ym + "-01").replace(/^1 /, ""); };
    var h = '<div class="stack"><div class="row spread"><h2>Riwayat service</h2>' +
      '<button class="btn" data-act="export"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>Unduh Excel (CSV)</button></div>';
    h += '<div class="toolbar"><select id="r-unit" aria-label="Filter AC"><option value="">Semua AC</option>' +
      state.units.slice().sort(function (a, b) { return a.kode.localeCompare(b.kode); }).map(function (u) { return '<option value="' + esc(u.id) + '"' + (u.id === f.unit ? " selected" : "") + ">" + esc(u.kode) + " · " + esc(u.lokasi) + "</option>"; }).join("") + "</select>" +
      '<select id="r-bulan" aria-label="Filter bulan"><option value="">Semua bulan</option>' + bulan.map(function (b) { return '<option value="' + b + '"' + (b === f.bulan ? " selected" : "") + ">" + namaBulan(b) + "</option>"; }).join("") + "</select></div>";
    h += '<div class="row spread panel"><span class="muted">' + list.length + " catatan</span><span>Total biaya <b class=\"mono\">" + L.formatRupiah(L.totalBiaya(list)) + "</b></span></div>";
    if (!list.length) return h + '<div class="panel empty">Belum ada catatan' + (f.unit || f.bulan ? " untuk pilihan ini" : "") + ".</div></div>";
    h += '<div class="tablebox"><table><thead><tr><th>Tanggal</th><th>Kode</th><th>Lokasi</th><th>Tindakan</th><th>Teknisi</th><th class="num">Sisa freon</th><th class="num">Biaya</th><th>Catatan</th>' + (bisa("hapusRiwayat") ? "<th></th>" : "") + "</tr></thead><tbody>" +
      list.map(function (r) {
        var u = unitById(r.unitId) || { kode: "(terhapus)", lokasi: "" };
        return "<tr><td style=\"white-space:nowrap\">" + L.formatTanggal(r.tanggal) + '</td><td class="mono">' + esc(u.kode) + "</td><td>" + esc(u.lokasi) + "</td><td>" + esc(r.tindakan) + "</td><td>" + esc(r.teknisi || "-") + '</td><td class="num" style="white-space:nowrap">' + (r.sisaFreon != null ? esc(L.formatFreon(r.sisaFreon)) : "-") + '</td><td class="num">' + (Number(r.biaya) ? L.formatRupiah(r.biaya) : "-") + "</td><td>" + esc(r.catatan || "") + "</td>" +
          (bisa("hapusRiwayat") ? '<td><button class="btn ghost" data-del-r="' + esc(r.id) + '" aria-label="Hapus catatan">Hapus</button></td>' : "") + "</tr>";
      }).join("") + "</tbody></table></div></div>";
    return h;
  }

  // ---------- detail & form AC (lembar bawah) ----------
  function openSheet(html) {
    document.getElementById("sheet-root").innerHTML = '<div class="sheet-bg" data-close-bg><div class="sheet" role="dialog" aria-modal="true">' + html + "</div></div>";
    var first = document.querySelector(".sheet input, .sheet button"); if (first) first.focus();
  }
  function closeSheet() { document.getElementById("sheet-root").innerHTML = ""; state.sheet = null; }

  function sheetDetail(id) {
    var u = unitById(id); if (!u) return closeSheet();
    state.sheet = { type: "detail", id: id };
    var s = infoUnit(u), rw = L.urutRiwayat(riwayatUnit(id));
    var h = '<div class="stack"><div class="row spread"><div><span class="mono" style="font-size:1.15rem;font-weight:600">' + esc(u.kode) + "</span> " + pill(s.status) + '</div><button class="btn ghost" data-act="close">Tutup</button></div>' +
      '<div class="panel stack small">' +
      row("Lokasi", esc(u.lokasi)) + row("Merk", esc(u.merk)) + row("Besar AC", esc(u.pk)) +
      row("Tanggal pasang", u.tanggalPasang ? L.formatTanggal(u.tanggalPasang) : "-") + row("Jadwal bersihkan", "tiap " + Math.min(Number(u.intervalBulan) || 3, L.MAKS_BULAN) + " bulan") +
      row("Bersihkan berikutnya", esc(teksJatuh(s))) + row("Total biaya", '<span class="mono">' + L.formatRupiah(L.totalBiaya(rw)) + "</span>") +
      (u.catatan ? row("Catatan", esc(u.catatan)) : "") + "</div>";
    var bisaCatat = bisa("catatRiwayat") && s.status !== "nonaktif";
    if (bisaCatat || bisa("kelolaAc")) h += '<div class="row">' + (bisaCatat ? '<a class="btn primary" style="flex:1" href="#catat" data-catat-unit="' + esc(id) + '">+ Catat service</a>' : "") + (bisa("kelolaAc") ? '<button class="btn" style="flex:1" data-edit-unit="' + esc(id) + '">Ubah data AC</button>' : "") + "</div>";
    if (bisaCatat) h += '<button class="btn block" data-bersih="' + esc(id) + '">' + CEK + "Sudah dibersihkan hari ini</button>";
    h += "<h3>Riwayat AC ini (" + rw.length + ")</h3>";
    h += rw.length ? '<div class="panel"><ul class="timeline">' + rw.map(function (r) { return itemTimeline(r, true); }).join("") + "</ul></div>" : '<div class="panel muted">Belum ada catatan untuk AC ini.</div>';
    openSheet(h + "</div>");
    function row(k, v) { return '<div class="row spread" style="flex-wrap:nowrap;align-items:flex-start"><span class="muted">' + k + '</span><span style="text-align:right">' + v + "</span></div>"; }
  }

  function sheetUnitForm(id) {
    var u = id ? unitById(id) : null;
    state.sheet = { type: "form", id: id || null };
    var v = u || { kode: "", lokasi: "", merk: "", pk: "", intervalBulan: 3, tanggalPasang: "", catatan: "" };
    var adaRiwayat = id && riwayatUnit(id).length > 0;
    var h = '<form id="form-unit" class="stack" novalidate><div class="row spread"><h2>' + (u ? "Ubah data AC" : "Tambah AC baru") + '</h2><button type="button" class="btn ghost" data-act="close">Batal</button></div>' +
      '<div class="grid2"><label class="f">Kode barang<input id="u-kode" maxlength="40" required value="' + esc(v.kode) + '" placeholder="cth. CHG2pk" autocapitalize="off"></label>' +
      '<label class="f">Lokasi<input id="u-lokasi" maxlength="80" required list="dl-lokasi" value="' + esc(v.lokasi) + '" placeholder="cth. pakuwon city"></label></div>' +
      '<datalist id="dl-lokasi">' + lokasiList().map(function (l) { return '<option value="' + esc(l) + '">'; }).join("") + "</datalist>" +
      '<div class="grid2"><label class="f">Merk AC<input id="u-merk" maxlength="40" required list="dl-merk" value="' + esc(v.merk) + '" placeholder="cth. changhong"></label>' +
      '<label class="f">Besar AC<select id="u-pk">' + ["", "1/2 pk", "3/4 pk", "1 pk", "1,5 pk", "2 pk", "2,5 pk", "3 pk", "5 pk"].concat(v.pk && ["1/2 pk", "3/4 pk", "1 pk", "1,5 pk", "2 pk", "2,5 pk", "3 pk", "5 pk"].indexOf(v.pk) < 0 ? [v.pk] : []).map(function (p) { return '<option value="' + esc(p) + '"' + (p === v.pk ? " selected" : "") + ">" + (p ? esc(p) : "Pilih…") + "</option>"; }).join("") + "</select></label></div>" +
      '<datalist id="dl-merk">' + ["Changhong", "Daikin", "Panasonic", "Sharp", "LG", "Samsung", "Gree", "Midea", "Polytron", "Aqua"].map(function (m) { return '<option value="' + m + '">'; }).join("") + "</datalist>" +
      '<div class="grid2"><label class="f">Tanggal pasang <small>' + (u ? "Opsional" : "Otomatis tercatat di riwayat sebagai \"Pasang\"") + '</small><input id="u-pasang" type="date" max="' + L.tanggalIso() + '" value="' + esc(v.tanggalPasang || "") + '"></label>' +
      '<label class="f">Bersihkan AC tiap <small>bulan (paling lama 3 bulan)</small><select id="u-interval">' + [1, 2, 3].map(function (n) { return '<option value="' + n + '"' + (n === Math.min(Number(v.intervalBulan) || 3, L.MAKS_BULAN) ? " selected" : "") + ">" + n + " bulan sekali</option>"; }).join("") + "</select></label></div>" +
      '<label class="f">Catatan <small>Opsional, cth. ruangan, nomor seri</small><textarea id="u-catatan" maxlength="300">' + esc(v.catatan || "") + "</textarea></label>" +
      '<div id="u-err"></div><button class="btn primary block" type="submit" id="u-simpan">Simpan AC</button>' +
      (u && bisa("hapusAc") ? (adaRiwayat ? '<p class="muted small">AC yang sudah punya riwayat tidak bisa dihapus. Bila AC sudah tidak dipakai, catat tindakan <b>Bongkar</b>.</p>' : '<button type="button" class="btn danger block" id="u-hapus" data-del-unit="' + esc(id) + '">Hapus AC ini</button>') : "") +
      "</form>";
    openSheet(h);
  }

  // ---------- render & router ----------
  function currentView() { var v = (location.hash || "").replace("#", ""); return ["beranda", "ac", "catat", "riwayat"].indexOf(v) >= 0 ? v : "beranda"; }
  function render() {
    var v = currentView();
    document.querySelectorAll("nav.tabs a").forEach(function (a) { if (a.dataset.view === v) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    // jangan menimpa form yang sedang diisi
    if (v === "catat" && document.getElementById("form-catat") && state.rendered === "catat") return refreshSheet();
    var active = document.activeElement && document.activeElement.id;
    var caret = active && document.activeElement.selectionStart;
    if (v === "beranda") $view.innerHTML = viewBeranda();
    else if (v === "ac") $view.innerHTML = viewDaftar();
    else if (v === "catat") $view.innerHTML = viewCatat(state.prefUnit);
    else $view.innerHTML = viewRiwayat();
    state.rendered = loading() ? null : v;
    if (active && /^(f-q)$/.test(active)) { var el = document.getElementById(active); if (el) { el.focus(); try { el.setSelectionRange(caret, caret); } catch (e) {} } }
    refreshSheet();
  }
  function refreshSheet() { if (state.sheet && state.sheet.type === "detail") sheetDetail(state.sheet.id); }
  window.addEventListener("hashchange", function () { state.rendered = null; closeSheet(); render(); window.scrollTo(0, 0); });

  // ---------- events ----------
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-open],[data-act],[data-edit-unit],[data-catat-unit],[data-goto-status],[data-lok],[data-bersih],[data-del-r],[data-del-unit],[data-close-bg]");
    if (!t) return;
    if (t.hasAttribute("data-close-bg") && e.target !== t) return;
    if (t.hasAttribute("data-close-bg")) return closeSheet();
    if (t.dataset.open) return sheetDetail(t.dataset.open);
    if (t.dataset.editUnit) return sheetUnitForm(t.dataset.editUnit);
    if (t.dataset.catatUnit) { state.prefUnit = t.dataset.catatUnit; closeSheet(); state.rendered = null; if (currentView() === "catat") render(); return; }
    if (t.hasAttribute("data-goto-status")) { state.filter.status = t.dataset.gotoStatus; location.hash = "#ac"; return; }
    if (t.hasAttribute("data-lok")) { state.lokasiBeranda = t.dataset.lok; render(); return; }
    if (t.dataset.bersih) return tandaiBersih(t, t.dataset.bersih);
    if (t.dataset.delR) return hapusRiwayat(t, t.dataset.delR);
    if (t.dataset.delUnit) return hapusUnit(t, t.dataset.delUnit);
    var a = t.dataset.act;
    if (a === "close") closeSheet();
    else if (a === "add-unit") sheetUnitForm(null);
    else if (a === "export") exportCsv();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && state.sheet) closeSheet(); });
  document.addEventListener("input", function (e) {
    if (e.target.id === "f-q") { state.filter.q = e.target.value; render(); }
  });
  document.addEventListener("change", function (e) {
    var id = e.target.id;
    if (id === "f-lokasi") { state.filter.lokasi = e.target.value; render(); }
    else if (id === "f-status") { state.filter.status = e.target.value; render(); }
    else if (id === "r-unit") { state.rFilter.unit = e.target.value; render(); }
    else if (id === "r-bulan") { state.rFilter.bulan = e.target.value; render(); }
  });
  document.addEventListener("submit", function (e) {
    e.preventDefault();
    if (e.target.id === "form-unit") simpanUnit();
    else if (e.target.id === "form-catat") simpanRiwayat();
  });

  function showErrors(boxId, errs) {
    var b = document.getElementById(boxId);
    b.innerHTML = errs.length ? '<div class="errors" role="alert"><ul>' + errs.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul></div>" : "";
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ""; }
  // ---------- komunikasi dengan server ----------
  async function api(metode, path, body) {
    var opsi = { method: metode, headers: {}, credentials: "same-origin" };
    if (body !== undefined) { opsi.headers["content-type"] = "application/json"; opsi.body = JSON.stringify(body); }
    var res;
    try { res = await fetch("/api/" + path, opsi); }
    catch (e) { throw { pesan: ["Tidak ada koneksi internet. Coba lagi."] }; }
    var data = null;
    try { data = await res.json(); } catch (e) {}
    if (res.status === 401 || (!data && res.redirected)) { location.reload(); throw { pesan: ["Sesi login habis, silakan login lagi."] }; }
    if (!res.ok || !data) throw { pesan: data && data.rincian && data.rincian.length ? data.rincian : [(data && data.error) || "Gagal menghubungi server. Coba lagi."] };
    return data;
  }
  function pesanErr(err) { return (err && err.pesan) || ["Gagal menyimpan. Coba lagi."]; }

  async function simpanUnit() {
    var id = state.sheet && state.sheet.id;
    var u = { kode: val("u-kode").trim(), lokasi: L.normalLokasi(val("u-lokasi")), merk: val("u-merk").trim(), pk: val("u-pk").trim(), intervalBulan: Number(val("u-interval")), tanggalPasang: val("u-pasang"), catatan: val("u-catatan").trim() };
    var errs = L.validasiUnit(u, state.units, id);
    showErrors("u-err", errs); if (errs.length) return;
    var btn = document.getElementById("u-simpan"); btn.disabled = true; btn.textContent = "Menyimpan…";
    try {
      if (id) {
        await api("PUT", "units/" + encodeURIComponent(id), u);
        state.sheet = null; await muat();
        toast("Data AC disimpan");
        sheetDetail(id);
      } else {
        await api("POST", "units", u);
        closeSheet(); await muat();
        toast("AC " + u.kode + " ditambahkan");
      }
    } catch (err) { showErrors("u-err", pesanErr(err)); btn.disabled = false; btn.textContent = "Simpan AC"; }
  }

  async function simpanRiwayat() {
    var pilih = document.querySelector('input[name="c-tindakan"]:checked');
    var r = { unitId: val("c-unit"), tanggal: val("c-tanggal"), tindakan: pilih ? pilih.value : "", teknisi: val("c-teknisi").trim().slice(0, 60), biaya: L.bacaRupiah(val("c-biaya")), sisaFreon: L.bacaFreon(val("c-freon")), catatan: val("c-catatan").trim() };
    var errs = L.validasiRiwayat(r, L.tanggalIso());
    showErrors("c-err", errs); if (errs.length) return;
    var btn = document.getElementById("c-simpan"); btn.disabled = true; btn.textContent = "Menyimpan…";
    try {
      await api("POST", "riwayat", r);
      var u = unitById(r.unitId);
      state.prefUnit = null; state.rendered = null; location.hash = "#ac";
      await muat();
      toast("Tersimpan: " + r.tindakan + " · " + (u ? u.kode : ""));
      setTimeout(function () { sheetDetail(r.unitId); }, 200);
    } catch (err) { showErrors("c-err", pesanErr(err)); btn.disabled = false; btn.textContent = "Simpan catatan"; }
  }

  // Satu ketukan: catat "Bersihkan / cuci AC" hari ini (admin bisa menghapus di Riwayat bila salah)
  async function tandaiBersih(btn, id) {
    if (btn.disabled) return;
    btn.disabled = true; btn.textContent = "Menyimpan…";
    try {
      await api("POST", "riwayat", { unitId: id, tanggal: L.tanggalIso(), tindakan: "Bersihkan / cuci AC", teknisi: "", biaya: 0, catatan: "" });
      await muat();
      var u = unitById(id); toast((u ? u.kode : "AC") + " dicatat sudah dibersihkan hari ini");
    } catch (err) { toast(pesanErr(err)[0]); btn.disabled = false; btn.textContent = "Sudah dibersihkan hari ini"; }
  }

  // Hapus perlu ditekan dua kali (pengganti dialog konfirmasi)
  function konfirmasi(btn, teks) {
    if (btn.dataset.yakin) return true;
    btn.dataset.yakin = "1"; var asli = btn.textContent; btn.textContent = teks;
    setTimeout(function () { if (btn.isConnected) { delete btn.dataset.yakin; btn.textContent = asli; } }, 3500);
    return false;
  }
  async function hapusRiwayat(btn, id) {
    if (!konfirmasi(btn, "Yakin? Tekan lagi")) return;
    try { await api("DELETE", "riwayat/" + encodeURIComponent(id)); await muat(); toast("Catatan dihapus"); } catch (err) { toast(pesanErr(err)[0]); }
  }
  async function hapusUnit(btn, id) {
    if (riwayatUnit(id).length) return;
    if (!konfirmasi(btn, "Yakin hapus? Tekan lagi")) return;
    try { await api("DELETE", "units/" + encodeURIComponent(id)); closeSheet(); await muat(); toast("AC dihapus"); } catch (err) { toast(pesanErr(err)[0]); }
  }

  function exportCsv() {
    var csv = L.buatCsv(state.units, state.riwayat);
    var url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    var a = document.createElement("a");
    a.href = url; a.download = "riwayat-service-ac-" + L.tanggalIso() + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  // ---------- data ----------
  var NAMA_LEVEL = { karyawan: "Karyawan", admin: "Admin", supervisor: "Supervisor" };
  function setSync(t) { document.getElementById("sync").textContent = t; }
  function tampilSaya() {
    var el = document.getElementById("saya");
    if (!state.saya) { el.innerHTML = ""; return; }
    el.innerHTML = '<span class="lvl">' + esc(NAMA_LEVEL[state.saya.level] || "") + '</span><span class="small muted email">' + esc(state.saya.email) + '</span><a class="btn ghost small" href="/cdn-cgi/access/logout">Keluar</a>';
  }
  async function muat() {
    var d = await api("GET", "data");
    state.units = d.units || [];
    state.riwayat = d.riwayat || [];
    state.saya = d.saya || null;
    state.loadedU = state.loadedR = true;
    setSync("Terhubung · diperbarui " + new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }));
    document.getElementById("notice").innerHTML = "";
    tampilSaya();
    render();
  }
  // Pembaruan otomatis: dilewati saat aplikasi tersembunyi atau form AC sedang diisi
  async function muatDiam() {
    if (document.hidden || (state.sheet && state.sheet.type === "form")) return;
    try { await muat(); } catch (e) { setSync("Tidak terhubung. Mencoba lagi…"); }
  }
  render();
  muat().catch(function (err) {
    setSync("Gagal memuat data");
    document.getElementById("notice").innerHTML = '<div class="banner" style="margin-bottom:12px">' + esc(pesanErr(err)[0]) + "</div>";
  });
  setInterval(muatDiam, 30000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) muatDiam(); });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(function () {});
})();
