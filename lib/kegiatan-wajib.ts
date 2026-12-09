// Kewajiban KSBK menginput kegiatan SKUO bulanan (plan.md Bagian 5: paling lambat tanggal 5).
// Fungsi murni.

import { periodeBerikut, periodeDari } from "./waktu";

/** Tanggal batas input kegiatan tiap bulan. */
export const TANGGAL_BATAS_INPUT = 5;
/** "YYYY-MM-05": batas input/konfirmasi kegiatan untuk periode itu. */
export const batasInputKegiatan = (periode: string) => `${periode}-${String(TANGGAL_BATAS_INPUT).padStart(2, "0")}`;
/** Mulai tanggal ini, kegiatan bulan depan ikut diingatkan supaya batas tanggal 5 tidak terlewat. */
export const TANGGAL_INGAT_BULAN_DEPAN = 25;

/** Tanggal yang sama bulan berikutnya, dibatasi akhir bulan (kegiatan Ditunda → rencana bulan depan). */
export function bulanBerikutnya(tanggal: string): string {
  const [y, m, d] = tanggal.split("-").map(Number);
  const akhir = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const ny = m === 12 ? y + 1 : y;
  const nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, akhir)).padStart(2, "0")}`;
}

/** Bulan yang wajib sudah punya kegiatan pada `hariIni`: bulan berjalan, dan mulai tanggal 25 juga bulan depan. */
export function bulanWajibKegiatan(hariIni: string): string[] {
  const kini = periodeDari(hariIni);
  return Number(hariIni.slice(8, 10)) >= TANGGAL_INGAT_BULAN_DEPAN ? [kini, periodeBerikut(kini, 1)] : [kini];
}
