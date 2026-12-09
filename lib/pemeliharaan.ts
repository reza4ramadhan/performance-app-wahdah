// Mode pemeliharaan: aplikasi ditutup sementara untuk semua pengguna (mis. saat migrasi basis data).
//
// Nyalakan: di Vercel → Settings → Environment Variables (Production), isi lalu Redeploy:
//   MAINTENANCE_MODE=1
//   MAINTENANCE_PESAN=Diperkirakan selesai pukul 14.00 WITA.   (opsional, tampil di halaman pemeliharaan)
//   MAINTENANCE_KUNCI=<rahasia>                               (opsional, buat dengan: openssl rand -hex 16)
// Matikan: hapus MAINTENANCE_MODE (atau isi 0), lalu Redeploy.
//
// Lewati (untuk Admin yang menguji): buka https://<domain>/?kunci=<MAINTENANCE_KUNCI> sekali; cookie berlaku 12 jam.
// Selama pemeliharaan, pengingat push dari cron dilewati; cron perawatan data (tutup-periode, rutin) tetap jalan.

import { timingSafeEqual } from "node:crypto";

export const COOKIE_LEWATI = "ikp_lewati_pemeliharaan";
export const LEWATI_DETIK = 12 * 60 * 60;

export const pemeliharaanAktif = () => process.env.MAINTENANCE_MODE?.trim() === "1";

export const pesanPemeliharaan = () => process.env.MAINTENANCE_PESAN?.trim() || null;

/** true bila `kiriman` sama dengan MAINTENANCE_KUNCI. Tanpa kunci di env, tidak ada yang bisa melewati. */
export function kunciSah(kiriman: string | null | undefined): boolean {
  const kunci = process.env.MAINTENANCE_KUNCI?.trim();
  if (!kunci || !kiriman || kiriman.length !== kunci.length) return false;
  return timingSafeEqual(Buffer.from(kiriman), Buffer.from(kunci));
}
