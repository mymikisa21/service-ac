/* API Buku Service AC (dijalankan Cloudflare Pages Functions di /api/*).
 *
 *   GET    /api/saya            siapa yang login + levelnya
 *   GET    /api/data            semua AC + riwayat
 *   POST   /api/units           tambah AC            (admin)
 *   PUT    /api/units/:id       ubah AC              (admin)
 *   DELETE /api/units/:id       hapus AC tanpa riwayat (supervisor)
 *   POST   /api/riwayat         catat service, termasuk sisa freon (semua karyawan)
 *   DELETE /api/riwayat/:id     hapus catatan        (admin)
 */
import * as L from "../public/logika.js";
import { pemakai, boleh } from "./auth.js";

const MAKS_BODY = 16 * 1024;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}
const gagal = (status, pesan, rincian) => json({ error: pesan, rincian: rincian || [] }, status);

function idBaru() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 20);
}

function teks(v, maks) {
  return String(v == null ? "" : v).trim().slice(0, maks);
}

async function bacaBody(request) {
  const tipe = request.headers.get("content-type") || "";
  if (!tipe.includes("application/json")) throw new Error("Format data harus JSON.");
  const isi = await request.text();
  if (isi.length > MAKS_BODY) throw new Error("Data terlalu besar.");
  const data = JSON.parse(isi);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Format data tidak valid.");
  return data;
}

// Baris database -> bentuk yang dipakai tampilan dan logika.js
const keUnit = (r) => ({
  id: r.id, kode: r.kode, lokasi: r.lokasi, merk: r.merk, pk: r.pk, intervalBulan: r.interval_bulan,
  tanggalPasang: r.tanggal_pasang || "", catatan: r.catatan, dibuat: r.dibuat,
});
const keRiwayat = (r) => ({
  id: r.id, unitId: r.unit_id, tanggal: r.tanggal, tindakan: r.tindakan, teknisi: r.teknisi,
  biaya: r.biaya, sisaFreon: r.sisa_freon == null ? null : r.sisa_freon, catatan: r.catatan, dibuat: r.dibuat, dibuatOleh: r.dibuat_oleh,
});

async function semuaUnit(db) {
  const { results } = await db.prepare("SELECT * FROM units ORDER BY kode_kecil").all();
  return results.map(keUnit);
}

function rapikanUnit(b) {
  return {
    kode: teks(b.kode, 40),
    lokasi: L.normalLokasi(teks(b.lokasi, 80)),
    merk: teks(b.merk, 40),
    pk: teks(b.pk, 20),
    intervalBulan: Number(b.intervalBulan),
    tanggalPasang: teks(b.tanggalPasang, 10),
    catatan: teks(b.catatan, 300),
  };
}

export async function handle(request, env, deps = {}) {
  const url = new URL(request.url);
  const bagian = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const [sumber, id] = bagian;
  const metode = request.method;
  const db = env.DB;
  const hariIni = deps.hariIni || L.tanggalIso(new Date(Date.now() + 7 * 3600_000)); // tanggal WIB

  const user = await pemakai(request, env, deps.fetch || fetch);
  if (!user) return gagal(401, "Silakan login dulu.");
  if (!db) return gagal(500, "Database belum dihubungkan (binding DB).");

  // Lindungi dari permintaan lintas situs: tulis hanya dari halaman sendiri
  if (metode !== "GET") {
    const asal = request.headers.get("Origin");
    if (asal && asal !== url.origin) return gagal(403, "Permintaan ditolak.");
  }

  try {
    if (sumber === "saya" && metode === "GET") return json(user);

    if (sumber === "data" && metode === "GET") {
      const units = await semuaUnit(db);
      const { results } = await db.prepare("SELECT * FROM riwayat ORDER BY tanggal DESC, dibuat DESC LIMIT 5000").all();
      return json({ units, riwayat: results.map(keRiwayat), saya: user });
    }

    if (sumber === "units") {
      if (metode === "POST" && !id) {
        if (!boleh(user.level, "kelolaAc")) return gagal(403, "Hanya admin atau supervisor yang bisa menambah AC.");
        const u = rapikanUnit(await bacaBody(request));
        const err = L.validasiUnit(u, await semuaUnit(db));
        if (u.tanggalPasang && u.tanggalPasang > hariIni) err.push("Tanggal pasang tidak boleh di masa depan.");
        if (err.length) return gagal(400, "Data AC belum benar.", err);
        const unitId = idBaru(), waktu = Date.now();
        const perintah = [db.prepare(
          "INSERT INTO units (id, kode, kode_kecil, lokasi, merk, pk, interval_bulan, tanggal_pasang, catatan, dibuat, dibuat_oleh) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        ).bind(unitId, u.kode, u.kode.toLowerCase(), u.lokasi, u.merk, u.pk, u.intervalBulan, u.tanggalPasang || null, u.catatan, waktu, user.email)];
        // Tanggal pasang otomatis tercatat sebagai riwayat "Pasang"
        if (u.tanggalPasang) perintah.push(db.prepare(
          "INSERT INTO riwayat (id, unit_id, tanggal, tindakan, teknisi, biaya, catatan, dibuat, dibuat_oleh) VALUES (?,?,?,?,?,?,?,?,?)",
        ).bind(idBaru(), unitId, u.tanggalPasang, "Pasang", "", 0, "", waktu, user.email));
        await db.batch(perintah);
        return json({ id: unitId }, 201);
      }
      if (metode === "PUT" && id) {
        if (!boleh(user.level, "kelolaAc")) return gagal(403, "Hanya admin atau supervisor yang bisa mengubah data AC.");
        const ada = await db.prepare("SELECT id FROM units WHERE id = ?").bind(id).first();
        if (!ada) return gagal(404, "AC tidak ditemukan.");
        const u = rapikanUnit(await bacaBody(request));
        const err = L.validasiUnit(u, await semuaUnit(db), id);
        if (u.tanggalPasang && u.tanggalPasang > hariIni) err.push("Tanggal pasang tidak boleh di masa depan.");
        if (err.length) return gagal(400, "Data AC belum benar.", err);
        await db.prepare(
          "UPDATE units SET kode=?, kode_kecil=?, lokasi=?, merk=?, pk=?, interval_bulan=?, tanggal_pasang=?, catatan=?, diubah=?, diubah_oleh=? WHERE id=?",
        ).bind(u.kode, u.kode.toLowerCase(), u.lokasi, u.merk, u.pk, u.intervalBulan, u.tanggalPasang || null, u.catatan, Date.now(), user.email, id).run();
        return json({ id });
      }
      if (metode === "DELETE" && id) {
        if (!boleh(user.level, "hapusAc")) return gagal(403, "Hanya supervisor yang bisa menghapus AC.");
        const n = await db.prepare("SELECT COUNT(*) AS n FROM riwayat WHERE unit_id = ?").bind(id).first();
        if (n && n.n > 0) return gagal(409, "AC yang sudah punya riwayat tidak bisa dihapus. Catat tindakan Bongkar bila AC tidak dipakai lagi.");
        await db.prepare("DELETE FROM units WHERE id = ?").bind(id).run();
        return json({ ok: true });
      }
    }

    if (sumber === "riwayat") {
      if (metode === "POST" && !id) {
        if (!boleh(user.level, "catatRiwayat")) return gagal(403, "Anda tidak punya izin mencatat.");
        const b = await bacaBody(request);
        const r = {
          unitId: teks(b.unitId, 40),
          tanggal: teks(b.tanggal, 10),
          tindakan: teks(b.tindakan, 40),
          teknisi: teks(b.teknisi, 60),
          biaya: b.biaya === "" || b.biaya == null ? 0 : (Number.isFinite(Number(b.biaya)) ? Math.round(Number(b.biaya)) : null),
          sisaFreon: typeof b.sisaFreon === "number" ? b.sisaFreon : L.bacaFreon(b.sisaFreon),
          catatan: String(b.catatan == null ? "" : b.catatan).trim(),
        };
        const err = L.validasiRiwayat(r, hariIni);
        if (r.unitId && !(await db.prepare("SELECT id FROM units WHERE id = ?").bind(r.unitId).first())) err.push("AC tidak ditemukan.");
        if (err.length) return gagal(400, "Catatan belum benar.", err);
        const rid = idBaru();
        await db.prepare(
          "INSERT INTO riwayat (id, unit_id, tanggal, tindakan, teknisi, biaya, sisa_freon, catatan, dibuat, dibuat_oleh) VALUES (?,?,?,?,?,?,?,?,?,?)",
        ).bind(rid, r.unitId, r.tanggal, r.tindakan, r.teknisi, r.biaya, r.sisaFreon, r.catatan, Date.now(), user.email).run();
        return json({ id: rid }, 201);
      }
      if (metode === "DELETE" && id) {
        if (!boleh(user.level, "hapusRiwayat")) return gagal(403, "Hanya admin atau supervisor yang bisa menghapus catatan.");
        await db.prepare("DELETE FROM riwayat WHERE id = ?").bind(id).run();
        return json({ ok: true });
      }
    }

    return gagal(404, "Alamat tidak dikenal.");
  } catch (e) {
    if (e instanceof SyntaxError) return gagal(400, "Format data tidak valid.");
    if (e && /UNIQUE/i.test(String(e.message))) return gagal(409, "Kode barang sudah dipakai AC lain.");
    if (e && /harus JSON|terlalu besar|tidak valid/.test(e.message)) return gagal(400, e.message);
    console.error(e);
    return gagal(500, "Terjadi kesalahan di server. Coba lagi.");
  }
}
