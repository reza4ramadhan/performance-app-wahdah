// Data referensi yang jarang berubah (hari libur, parameter indikator, unit), disimpan dengan "use cache".
//
// Cache ini ada di memori tiap instans server. Aksi Admin (app/aksi/admin.ts) membuang cache instansnya lewat
// updateTag; instans lain bisa masih memakai nilai lama paling lama UMUR.expire detik. Termasuk hak WaKa yang
// diturunkan dari unit.wakaId (lib/sesi.ts): pergantian WaKa berlaku penuh paling lama 1 menit kemudian.
// Halaman Admin dan keputusan di aksi Admin membaca basis data langsung, jadi tidak terpengaruh.
// Skrip (seed, impor struktur) menulis langsung ke basis data: perubahannya terlihat setelah cache kedaluwarsa.

import "server-only";
import { cacheLife, cacheTag, updateTag } from "next/cache";
import { getDb, schema as s } from "../db";

/** Paling lama 60 detik: setelah `expire` nilai lama tidak pernah dipakai lagi. */
const UMUR = { stale: 30, revalidate: 30, expire: 60 };

export const TAG_REFERENSI = { libur: "ref-libur", indikator: "ref-indikator", unit: "ref-unit" } as const;

export async function barisLibur() {
  "use cache";
  cacheLife(UMUR);
  cacheTag(TAG_REFERENSI.libur);
  return (await getDb()).select().from(s.hariLibur);
}

export async function barisIndikator() {
  "use cache";
  cacheLife(UMUR);
  cacheTag(TAG_REFERENSI.indikator);
  return (await getDb()).select().from(s.indikator);
}

/** Semua unit, semua kolom (tabelnya kecil). */
export async function barisUnit() {
  "use cache";
  cacheLife(UMUR);
  cacheTag(TAG_REFERENSI.unit);
  return (await getDb()).select().from(s.unit);
}

/** Dipanggil Server Action setelah mengubah data referensi. */
export function segarkanReferensi(...jenis: (keyof typeof TAG_REFERENSI)[]) {
  for (const j of jenis) updateTag(TAG_REFERENSI[j]);
}
