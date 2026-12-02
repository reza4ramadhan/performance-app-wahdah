// Kirim web push (VAPID) ke semua perangkat seorang pegawai. Langganan kedaluwarsa dihapus.

import "server-only";
import { eq, inArray } from "drizzle-orm";
import webpush from "web-push";
import { getDb, schema as s } from "./db";

let siap = false;
function konfigurasi() {
  if (siap) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subjek = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subjek) return false;
  webpush.setVapidDetails(subjek, pub, priv);
  siap = true;
  return true;
}

export type PesanPush = { title: string; body: string; url?: string; tag?: string };

/** Mengembalikan jumlah notifikasi yang terkirim. */
export async function kirimPush(pegawaiIds: string[], pesan: PesanPush) {
  if (!pegawaiIds.length || !konfigurasi()) return 0;
  const db = await getDb();
  const langganan = await db.select().from(s.pushSubscription).where(inArray(s.pushSubscription.pegawaiId, pegawaiIds));
  let terkirim = 0;
  await Promise.all(
    langganan.map(async (l) => {
      try {
        await webpush.sendNotification({ endpoint: l.endpoint, keys: l.keys }, JSON.stringify(pesan), { TTL: 60 * 60 * 6 });
        terkirim++;
      } catch (e) {
        const kode = (e as { statusCode?: number }).statusCode;
        if (kode === 404 || kode === 410) await db.delete(s.pushSubscription).where(eq(s.pushSubscription.id, l.id));
      }
    }),
  );
  return terkirim;
}

/**
 * Notifikasi kejadian dari Server Action (ditolak, delegasi baru, dll.): tidak pernah menggagalkan aksinya.
 * Pegawai yang memicu aksi tidak diberi tahu dirinya sendiri (`kecuali`).
 */
export async function beritahu(pegawaiIds: (string | null | undefined)[], pesan: PesanPush, kecuali?: string) {
  const ids = [...new Set(pegawaiIds.filter((x): x is string => !!x && x !== kecuali))];
  try {
    return await kirimPush(ids, pesan);
  } catch (e) {
    console.error("[push]", e);
    return 0;
  }
}
