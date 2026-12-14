// Penghitung percobaan di tabel `rate_limit` (dipakai lib/batas-login.ts dan lib/reset-wa.ts).
// Jendela bergeser dari percobaan terakhir: hitungan kembali ke 0 bila tidak ada percobaan selama `jendelaMs`.

import "server-only";
import { eq, sql } from "drizzle-orm";
import { schema as s, type Db } from "./db";

/** Jumlah percobaan dalam jendela yang masih berlaku. */
export async function hitung(db: Db, key: string, jendelaMs: number) {
  const [r] = await db.select().from(s.rateLimit).where(eq(s.rateLimit.key, key));
  if (!r || Date.now() - r.lastRequest > jendelaMs) return 0;
  return r.count;
}

/**
 * Tambah satu percobaan, atomik di basis data: permintaan yang datang bersamaan masing-masing terhitung
 * (sebelumnya dibaca lalu ditulis ulang dari JavaScript, sehingga beberapa kegagalan serentak bisa tercatat satu).
 * Mengembalikan hitungan sesudah ditambah.
 */
export async function naikkan(db: Db, key: string, jendelaMs: number) {
  const kini = Date.now();
  const [r] = await db
    .insert(s.rateLimit)
    .values({ id: key, key, count: 1, lastRequest: kini })
    .onConflictDoUpdate({
      target: s.rateLimit.key,
      set: {
        count: sql`case when ${kini} - ${s.rateLimit.lastRequest} > ${jendelaMs} then 1 else ${s.rateLimit.count} + 1 end`,
        lastRequest: kini,
      },
    })
    .returning({ count: s.rateLimit.count });
  return r.count;
}
