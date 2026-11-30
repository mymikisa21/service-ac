// Tiruan Cloudflare D1 di atas node:sqlite, khusus untuk tes
import { DatabaseSync } from "node:sqlite";
import { readFileSync, readdirSync } from "node:fs";

export function buatD1({ dataAwal = false } = {}) {
  const sql = new DatabaseSync(":memory:");
  sql.exec("PRAGMA foreign_keys = ON;");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) {
    if (!dataAwal && f.includes("data_awal")) continue;
    // D1 menjalankan tiap file migrasi dalam satu transaksi (perlu untuk PRAGMA defer_foreign_keys)
    sql.exec("BEGIN; " + readFileSync(new URL(f, dir), "utf8") + "\nCOMMIT;");
  }
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    all: async () => ({ results: sql.prepare(q).all(...args).map((r) => ({ ...r })) }),
    first: async () => { const r = sql.prepare(q).get(...args); return r ? { ...r } : null; },
    run: async () => { sql.prepare(q).run(...args); return { success: true }; },
  });
  return {
    prepare: (q) => stmt(q),
    batch: async (list) => {
      sql.exec("BEGIN");
      try { for (const s of list) await s.run(); sql.exec("COMMIT"); } catch (e) { sql.exec("ROLLBACK"); throw e; }
      return [];
    },
  };
}
