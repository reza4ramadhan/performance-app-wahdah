// Tab Tugas · Saya (docs/rombak-v2/02 butir 1.1–1.5): satu daftar gabungan dari checklist kegiatan, delegasi
// koordinator, dan item yang dicatat sendiri, dikelompokkan menurut tenggat. Fungsi murni supaya bisa diuji.

import { rentangTanggal } from "./waktu";

/** `koordinator`: pekerjaan koordinator yang tercatat di aplikasi (lib/data/tugas-koordinator.ts), bukan tugas yang ditandai selesai. */
export type JenisTugasSaya = "item" | "delegasi" | "koordinator";
export type StatusTugasSaya = "buka" | "ditolak" | "menunggu" | "disetujui";

export type BarisTugasSaya = {
  id: string;
  jenis: JenisTugasSaya;
  /** Apa yang harus dilakukan, mis. "Kirim pengingat ke-2". */
  judul: string;
  /** Nama kegiatan / pemberi tugas / nama Set Tugas. */
  konteks: string | null;
  /** Tugas rutin hasil Set Tugas (bukan delegasi sekali dari form Delegasi), atau pengingat rutin koordinator (jurnal). */
  rutin?: boolean;
  unitId: string;
  unitNama: string;
  /** Tenggat (YYYY-MM-DD) di zona kantor; null = tanpa tenggat tanggal (mis. SPB yang pending). */
  tenggat: string | null;
  /** "15.00" bila tenggat berjam (delegasi). */
  jam: string | null;
  /** Terlambat: belum selesai dan tenggat sudah lewat. */
  lewat: boolean;
  status: StatusTugasSaya;
  alasanTolak: string | null;
  /** SPB pending dana. */
  pending: boolean;
  /** Waktu ditandai selesai (untuk "Selesai minggu ini"). */
  selesaiPada: Date | null;
  /** Persentase bila sedang dikerjakan (delegasi/rutin). */
  persen?: number;
  href: string;
};

export type KelompokTugasSaya = {
  perbaiki: BarisTugasSaya[];
  terlambat: BarisTugasSaya[];
  hariIni: BarisTugasSaya[];
  pekanIni: BarisTugasSaya[];
  nanti: BarisTugasSaya[];
  pending: BarisTugasSaya[];
  selesai: { menunggu: BarisTugasSaya[]; disetujui: BarisTugasSaya[] };
};

const urutTenggat = (a: BarisTugasSaya, b: BarisTugasSaya) => (a.tenggat ?? "9999").localeCompare(b.tenggat ?? "9999") || (a.jam ?? "99").localeCompare(b.jam ?? "99") || a.judul.localeCompare(b.judul);

/**
 * Pengelompokan: Perlu diperbaiki (ditolak) selalu paling atas; lalu Terlambat, Hari ini, Pekan ini (s.d. Minggu),
 * Nanti (sesudahnya atau tanpa tenggat). SPB pending punya bagian sendiri. Yang sudah diajukan/disetujui pekan ini
 * masuk Selesai minggu ini. `selesaiSejak`: awal pekan dalam UTC.
 */
export function kelompokkanTugasSaya(baris: readonly BarisTugasSaya[], hariIni: string, selesaiSejak: Date): KelompokTugasSaya {
  const { akhir } = rentangTanggal("pekan", hariIni);
  const k: KelompokTugasSaya = { perbaiki: [], terlambat: [], hariIni: [], pekanIni: [], nanti: [], pending: [], selesai: { menunggu: [], disetujui: [] } };
  for (const b of [...baris].sort(urutTenggat)) {
    if (b.status === "ditolak") k.perbaiki.push(b);
    else if (b.status === "menunggu" || b.status === "disetujui") {
      if (b.selesaiPada && b.selesaiPada >= selesaiSejak) k.selesai[b.status].push(b);
    } else if (b.pending) k.pending.push(b);
    else if (b.lewat || (b.tenggat !== null && b.tenggat < hariIni)) k.terlambat.push(b);
    else if (b.tenggat === hariIni) k.hariIni.push(b);
    else if (b.tenggat !== null && b.tenggat <= akhir) k.pekanIni.push(b);
    else k.nanti.push(b);
  }
  return k;
}

/**
 * Tugas satu hari (halaman staf, dilihat koordinator): yang tenggatnya hari ini apa pun statusnya, dan yang
 * ditandai selesai hari ini walau tenggatnya hari lain. `awalHari`: awal hari dalam UTC.
 */
export function tugasPadaHari(baris: readonly BarisTugasSaya[], hariIni: string, awalHari: Date): BarisTugasSaya[] {
  const selesai = (b: BarisTugasSaya) => b.status === "menunggu" || b.status === "disetujui";
  return baris.filter((b) => (b.tenggat === hariIni && !(b.pending && !selesai(b))) || (selesai(b) && b.selesaiPada !== null && b.selesaiPada >= awalHari)).sort(urutTenggat);
}

/** Unit unik di daftar (untuk chip filter staf rangkap). */
export function unitDari(baris: readonly { unitId: string; unitNama: string }[]) {
  return [...new Map(baris.map((b) => [b.unitId, b.unitNama])).entries()].map(([id, nama]) => ({ id, nama }));
}

/** "A · Dakwah, Kaderisasi & PSDM" → "A · Dakwah": label pendek unit untuk chip. */
export const unitPendek = (nama: string) => nama.split(/[,&]/)[0].trim();
