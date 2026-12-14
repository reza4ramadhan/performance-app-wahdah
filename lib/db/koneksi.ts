// Pembuat koneksi tanpa "server-only", supaya bisa dipakai skrip (migrate, seed, impor).
//
// Aplikasi (Vercel): kueri biasa lewat driver HTTP Neon, tanpa koneksi yang bertahan antarpermintaan. Dokumentasi Neon:
// koneksi WebSocket tidak boleh hidup lebih lama dari satu permintaan di lingkungan serverless; pool bersama yang
// dipakai ulang membuat kueri sesekali gagal dengan "Connection terminated unexpectedly". Transaksi interaktif butuh
// WebSocket, jadi setiap db.transaction() membuka pool sendiri dan menutupnya saat transaksi selesai.
//
// Skrip (proses lokal yang berjalan lama): satu pool WebSocket biasa, seperti node-postgres.
// Node 22+ punya WebSocket bawaan, jadi paket `ws` tidak diperlukan lagi.

import { mkdirSync } from "node:fs";
import path from "node:path";
import { neon, Pool } from "@neondatabase/serverless";
import { drizzle as drizzleHttp } from "drizzle-orm/neon-http";
import { drizzle as drizzleWs } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type Db = ReturnType<typeof drizzleWs<typeof schema>>;

export const FOLDER_MIGRASI = path.join(process.cwd(), "drizzle");
/** IKP_PGLITE_DIR bisa diisi untuk memisahkan basis data uji dari basis data pengembangan. */
export const FOLDER_PGLITE = process.env.IKP_PGLITE_DIR ? path.resolve(process.env.IKP_PGLITE_DIR) : path.join(process.cwd(), "data", "pglite");

function poolWs(url: string) {
  const pool = new Pool({ connectionString: url });
  // Koneksi yang terputus memancarkan "error" di pool; tanpa pendengar, Node mematikan proses.
  pool.on("error", (e: Error) => console.error("[db] koneksi WebSocket terputus:", e.message));
  return pool;
}

/** Transaksi di pool WebSocket yang hanya hidup selama transaksi itu. */
async function transaksiSekaliPakai<T>(url: string, jalankan: (db: Db) => Promise<T>): Promise<T> {
  const pool = poolWs(url);
  try {
    return await jalankan(drizzleWs({ client: pool, schema }));
  } finally {
    await pool.end();
  }
}

/**
 * Klien aplikasi: driver HTTP untuk semua kueri, `transaction` diganti agar memakai pool sekali pakai.
 * Tipe `Db` sama dengan driver WebSocket: API kueri Drizzle untuk PostgreSQL identik di kedua driver.
 */
function dbAplikasi(url: string): Db {
  const db = drizzleHttp({ client: neon(url), schema });
  const transaction: Db["transaction"] = (fn, config) => transaksiSekaliPakai(url, (ws) => ws.transaction(fn, config));
  return Object.assign(db, { transaction }) as unknown as Db;
}

/**
 * Neon bila `url` diisi; selain itu PGlite lokal yang langsung dimigrasi.
 * `aplikasi: true` untuk aplikasi di Vercel (HTTP + transaksi sekali pakai); tanpa itu, pool WebSocket untuk skrip.
 */
export async function buatDb(url: string | undefined, opsi: { aplikasi?: boolean } = {}): Promise<{ db: Db; tutup: () => Promise<void>; jenis: "neon" | "pglite" }> {
  if (url && opsi.aplikasi) return { db: dbAplikasi(url), tutup: async () => {}, jenis: "neon" };
  if (url) {
    const pool = poolWs(url);
    return { db: drizzleWs({ client: pool, schema }), tutup: () => pool.end(), jenis: "neon" };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  mkdirSync(path.dirname(FOLDER_PGLITE), { recursive: true });
  const client = new PGlite(FOLDER_PGLITE);
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: FOLDER_MIGRASI });
  return { db: db as unknown as Db, tutup: () => client.close(), jenis: "pglite" };
}
