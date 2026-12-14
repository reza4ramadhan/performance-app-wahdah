// Pembuat koneksi tanpa "server-only", supaya bisa dipakai skrip (migrate, seed, impor).

import { mkdirSync } from "node:fs";
import path from "node:path";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "./schema";

export type Db = ReturnType<typeof drizzleNeon<typeof schema>>;

export const FOLDER_MIGRASI = path.join(process.cwd(), "drizzle");
/** Koneksi Neon menganggur lebih lama dari ini ditutup pool. */
const IDLE_MS = 5_000;
/** IKP_PGLITE_DIR bisa diisi untuk memisahkan basis data uji dari basis data pengembangan. */
export const FOLDER_PGLITE = process.env.IKP_PGLITE_DIR ? path.resolve(process.env.IKP_PGLITE_DIR) : path.join(process.cwd(), "data", "pglite");

/** Neon bila `url` diisi; selain itu PGlite lokal yang langsung dimigrasi. */
export async function buatDb(url: string | undefined): Promise<{ db: Db; tutup: () => Promise<void>; jenis: "neon" | "pglite" }> {
  if (url) {
    neonConfig.webSocketConstructor = ws;
    // Satu pool dipakai ulang antarpermintaan (Vercel Fluid Compute), sedangkan koneksi menganggur bisa diputus
    // Neon atau saat fungsi dibekukan. Koneksi menganggur ditutup setelah IDLE_MS agar tidak dipakai dalam keadaan mati.
    const pool = new Pool({ connectionString: url, idleTimeoutMillis: IDLE_MS });
    // Koneksi menganggur yang terputus memancarkan "error" di pool. Tanpa pendengar, Node menganggapnya
    // uncaught exception dan proses mati. Pool sudah membuang koneksi itu; cukup dicatat.
    pool.on("error", (e: Error) => console.error("[db] koneksi menganggur terputus:", e.message));
    // Vercel: tunda pembekuan fungsi sampai koneksi menganggur ditutup (no-op di luar Vercel, mis. skrip dan uji).
    attachDatabasePool(pool);
    return { db: drizzleNeon({ client: pool, schema }), tutup: () => pool.end(), jenis: "neon" };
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
