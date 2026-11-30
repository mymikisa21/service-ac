/* Login dan hak akses.
 *
 * Login ditangani Cloudflare Access (kode verifikasi ke email). Setiap
 * permintaan yang lolos membawa token JWT di header Cf-Access-Jwt-Assertion.
 * Di sini token itu diperiksa keasliannya (tanda tangan, audience, masa
 * berlaku), lalu email pemakai dipetakan ke level: supervisor, admin, karyawan.
 */

export const LEVEL = { karyawan: 1, admin: 2, supervisor: 3 };

// Apa yang boleh dilakukan tiap level (minimal level)
export const IZIN = {
  lihat: "karyawan",
  catatRiwayat: "karyawan",
  kelolaAc: "admin",        // tambah & ubah data AC
  hapusRiwayat: "admin",
  hapusAc: "supervisor",
};

export function boleh(level, aksi) {
  return (LEVEL[level] || 0) >= LEVEL[IZIN[aksi]];
}

function daftarEmail(s) {
  return String(s || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
}

export function levelUntuk(email, env) {
  const e = String(email || "").toLowerCase();
  if (daftarEmail(env.SUPERVISOR_EMAILS).includes(e)) return "supervisor";
  if (daftarEmail(env.ADMIN_EMAILS).includes(e)) return "admin";
  return "karyawan";
}

// ---------- verifikasi JWT Cloudflare Access (RS256) ----------
let cacheKunci = { domain: null, kunci: null, waktu: 0 };

function b64urlKeBytes(s) {
  s = s.replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4) s += "=";
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlKeJson(s) {
  return JSON.parse(new TextDecoder().decode(b64urlKeBytes(s)));
}

async function ambilKunci(domain, fetchFn) {
  const sekarang = Date.now();
  if (cacheKunci.domain === domain && cacheKunci.kunci && sekarang - cacheKunci.waktu < 3600_000) return cacheKunci.kunci;
  const res = await fetchFn(`https://${domain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("Gagal mengambil kunci Cloudflare Access");
  const { keys } = await res.json();
  const kunci = {};
  for (const jwk of keys || []) {
    kunci[jwk.kid] = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  }
  cacheKunci = { domain, kunci, waktu: sekarang };
  return kunci;
}

export function resetCacheKunci() {
  cacheKunci = { domain: null, kunci: null, waktu: 0 };
}

/** Kembalikan payload token bila sah, atau null. */
export async function periksaToken(token, env, fetchFn = fetch) {
  if (!token || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return null;
  const bagian = token.split(".");
  if (bagian.length !== 3) return null;
  let header, payload;
  try {
    header = b64urlKeJson(bagian[0]);
    payload = b64urlKeJson(bagian[1]);
  } catch {
    return null;
  }
  if (header.alg !== "RS256") return null;
  const kunci = (await ambilKunci(env.ACCESS_TEAM_DOMAIN, fetchFn))[header.kid];
  if (!kunci) return null;
  const sah = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5", kunci, b64urlKeBytes(bagian[2]),
    new TextEncoder().encode(bagian[0] + "." + bagian[1]),
  );
  if (!sah) return null;
  const detik = Math.floor(Date.now() / 1000);
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(env.ACCESS_AUD)) return null;
  if (typeof payload.exp !== "number" || payload.exp < detik) return null;
  if (payload.iss && payload.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) return null;
  if (!payload.email) return null;
  return payload;
}

/** Siapa yang membuat permintaan ini: {email, level} atau null bila belum login. */
export async function pemakai(request, env, fetchFn = fetch) {
  // Mode coba di komputer sendiri (wrangler pages dev). Jangan pernah diaktifkan di server sungguhan.
  if (env.DEV_MODE === "1") {
    const email = env.DEV_EMAIL || "dev@lokal";
    return { email, level: LEVEL[env.DEV_LEVEL] ? env.DEV_LEVEL : "supervisor" };
  }
  const payload = await periksaToken(request.headers.get("Cf-Access-Jwt-Assertion"), env, fetchFn);
  if (!payload) return null;
  const email = String(payload.email).toLowerCase();
  return { email, level: levelUntuk(email, env) };
}
