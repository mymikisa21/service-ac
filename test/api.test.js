import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, createSign } from "node:crypto";
import { handle } from "../src/api.js";
import { resetCacheKunci, levelUntuk, boleh } from "../src/auth.js";
import { buatD1 } from "./d1-tiruan.js";

const HARI_INI = "2026-11-30";
const ASAL = "https://ac.contoh.id";

// Kunci RSA palsu untuk meniru Cloudflare Access
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };
const fetchKunci = async () => new Response(JSON.stringify({ keys: [jwk] }), { status: 200 });
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function token(payload, kunci = privateKey) {
  const kepala = b64({ alg: "RS256", kid: "k1", typ: "JWT" }) + "." + b64(payload);
  const ttd = createSign("RSA-SHA256").update(kepala).sign(kunci).toString("base64url");
  return kepala + "." + ttd;
}

function envBaru(opts) {
  return {
    DB: buatD1(opts),
    ACCESS_TEAM_DOMAIN: "kpj.cloudflareaccess.com",
    ACCESS_AUD: "aud-123",
    SUPERVISOR_EMAILS: "bos@kpj.id",
    ADMIN_EMAILS: "admin@kpj.id, Admin2@kpj.id",
  };
}
function tokenUntuk(email, extra = {}) {
  return token({ email, aud: ["aud-123"], iss: "https://kpj.cloudflareaccess.com", exp: Math.floor(Date.now() / 1000) + 600, ...extra });
}
async function panggil(env, metode, path, { email = "bos@kpj.id", body, jwt, origin = ASAL } = {}) {
  const headers = { "Cf-Access-Jwt-Assertion": jwt === undefined ? tokenUntuk(email) : jwt };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (origin) headers.Origin = origin;
  const req = new Request(ASAL + path, { method: metode, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await handle(req, env, { fetch: fetchKunci, hariIni: HARI_INI });
  return { status: res.status, data: await res.json() };
}
const AC = { kode: "DKN1pk", lokasi: "wiyung", merk: "Daikin", pk: "1 pk", intervalBulan: 3, tanggalPasang: "2026-08-01" };

test.beforeEach(() => resetCacheKunci());

test("level dari email dan izin per level", () => {
  const env = envBaru();
  assert.equal(levelUntuk("BOS@kpj.id", env), "supervisor");
  assert.equal(levelUntuk("admin2@kpj.id", env), "admin");
  assert.equal(levelUntuk("teknisi@kpj.id", env), "karyawan");
  assert.ok(boleh("karyawan", "catatRiwayat"));
  assert.ok(!boleh("karyawan", "kelolaAc"));
  assert.ok(boleh("admin", "hapusRiwayat"));
  assert.ok(!boleh("admin", "hapusAc"));
  assert.ok(boleh("supervisor", "hapusAc"));
});

test("tanpa login atau token palsu ditolak", async () => {
  const env = envBaru();
  assert.equal((await panggil(env, "GET", "/api/data", { jwt: "" })).status, 401);
  assert.equal((await panggil(env, "GET", "/api/data", { jwt: "abc.def.ghi" })).status, 401);
  const lain = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
  assert.equal((await panggil(env, "GET", "/api/data", { jwt: token({ email: "x@y", aud: ["aud-123"], exp: 9999999999 }, lain) })).status, 401);
  assert.equal((await panggil(env, "GET", "/api/data", { jwt: tokenUntuk("bos@kpj.id", { aud: ["aud-lain"] }) })).status, 401);
  assert.equal((await panggil(env, "GET", "/api/data", { jwt: tokenUntuk("bos@kpj.id", { exp: 1000 }) })).status, 401);
});

test("data awal dari Excel ikut terbaca", async () => {
  const env = envBaru({ dataAwal: true });
  const r = await panggil(env, "GET", "/api/data");
  assert.equal(r.status, 200);
  assert.equal(r.data.units[0].kode, "CHG2pk");
  assert.equal(r.data.units[0].lokasi, "Pakuwon City");
  assert.equal(r.data.riwayat[0].tindakan, "Pasang");
  assert.deepEqual(r.data.saya, { email: "bos@kpj.id", level: "supervisor" });
});

test("tambah AC: lokasi dirapikan, tanggal pasang jadi riwayat, kode tidak boleh dobel", async () => {
  const env = envBaru();
  const r = await panggil(env, "POST", "/api/units", { email: "admin@kpj.id", body: AC });
  assert.equal(r.status, 201);
  const d = (await panggil(env, "GET", "/api/data")).data;
  assert.equal(d.units[0].lokasi, "Wiyung");
  assert.equal(d.riwayat.length, 1);
  assert.equal(d.riwayat[0].dibuatOleh, "admin@kpj.id");
  const dobel = await panggil(env, "POST", "/api/units", { email: "admin@kpj.id", body: { ...AC, kode: "dkn1PK" } });
  assert.equal(dobel.status, 400);
  assert.match(dobel.data.rincian[0], /sudah dipakai/);
});

test("validasi AC di server: wajib isi, jadwal hanya 1/2/3/6 bulan, tanggal tidak di masa depan", async () => {
  const env = envBaru();
  const r = await panggil(env, "POST", "/api/units", { body: { kode: "", lokasi: "", merk: "", pk: "", intervalBulan: 4, tanggalPasang: "2026-12-25" } });
  assert.equal(r.status, 400);
  assert.equal(r.data.rincian.length, 6);
});

test("karyawan boleh mencatat service tapi tidak boleh tambah/hapus", async () => {
  const env = envBaru();
  const { data: { id } } = await panggil(env, "POST", "/api/units", { body: AC });
  assert.equal((await panggil(env, "POST", "/api/units", { email: "teknisi@kpj.id", body: { ...AC, kode: "X" } })).status, 403);
  const c = await panggil(env, "POST", "/api/riwayat", { email: "teknisi@kpj.id", body: { unitId: id, tanggal: HARI_INI, tindakan: "Bersihkan / cuci AC", teknisi: "Budi", biaya: 150000, sisaFreon: "68", catatan: "Filter kotor" } });
  assert.equal(c.status, 201);
  const tersimpan = (await panggil(env, "GET", "/api/data")).data.riwayat.find((r) => r.id === c.data.id);
  assert.equal(tersimpan.sisaFreon, 68);
  assert.equal((await panggil(env, "POST", "/api/riwayat", { body: { unitId: id, tanggal: HARI_INI, tindakan: "Isi freon", sisaFreon: "banyak" } })).status, 400);
  assert.equal((await panggil(env, "DELETE", "/api/riwayat/" + c.data.id, { email: "teknisi@kpj.id" })).status, 403);
  assert.equal((await panggil(env, "DELETE", "/api/riwayat/" + c.data.id, { email: "admin@kpj.id" })).status, 200);
});

test("validasi catatan service di server", async () => {
  const env = envBaru();
  const { data: { id } } = await panggil(env, "POST", "/api/units", { body: AC });
  const salah = await panggil(env, "POST", "/api/riwayat", { body: { unitId: id, tanggal: "2026-12-01", tindakan: "Lain", biaya: "abc" } });
  assert.equal(salah.status, 400);
  assert.equal(salah.data.rincian.length, 3);
  const hilang = await panggil(env, "POST", "/api/riwayat", { body: { unitId: "tidak-ada", tanggal: HARI_INI, tindakan: "Cek / pemeriksaan" } });
  assert.deepEqual(hilang.data.rincian, ["AC tidak ditemukan."]);
});

test("ubah AC dan hapus AC hanya bila belum ada riwayat (supervisor)", async () => {
  const env = envBaru();
  const { data: { id } } = await panggil(env, "POST", "/api/units", { body: { ...AC, tanggalPasang: "" } });
  assert.equal((await panggil(env, "PUT", "/api/units/" + id, { email: "admin@kpj.id", body: { ...AC, lokasi: "sidoarjo", intervalBulan: 6 } })).status, 200);
  const u = (await panggil(env, "GET", "/api/data")).data.units[0];
  assert.equal(u.lokasi, "Sidoarjo");
  assert.equal(u.intervalBulan, 6);
  assert.equal((await panggil(env, "DELETE", "/api/units/" + id, { email: "admin@kpj.id" })).status, 403);
  await panggil(env, "POST", "/api/riwayat", { body: { unitId: id, tanggal: HARI_INI, tindakan: "Cek / pemeriksaan" } });
  assert.equal((await panggil(env, "DELETE", "/api/units/" + id)).status, 409);
});

test("permintaan dari situs lain ditolak", async () => {
  const env = envBaru();
  assert.equal((await panggil(env, "POST", "/api/units", { body: AC, origin: "https://jahat.com" })).status, 403);
});

test("mode coba lokal tanpa Cloudflare Access", async () => {
  const env = { DB: buatD1(), DEV_MODE: "1" };
  const r = await panggil(env, "GET", "/api/saya", { jwt: "" });
  assert.equal(r.data.level, "supervisor");
});
