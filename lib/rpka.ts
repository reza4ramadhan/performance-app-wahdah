// Pembaca RPKA cetakan SIMAK (PDF) → rencana kegiatan tahunan (docs/rombak-v2/rencana-implementasi.md Fase 5).
// Fungsi murni: lib/data/rencana.ts mengekstrak teks berposisi dari PDF lalu menyerahkannya ke sini.
//
// Tabel SIMAK: NO · KEGIATAN · TUJUAN · SASARAN · INDIKATOR (AWAL, PERUBAHAN) · TEMPAT · WAKTU ·
// PENDAPATAN (AWAL, PERUBAHAN) · BELANJA (AWAL, PERUBAHAN). Kolom ditentukan dari posisi judul kolom di tiap halaman.

import { tambahHari } from "./waktu";

export type ItemPdf = { teks: string; x: number; y: number; lebar: number };

export type BarisRpka = {
  /** "10001.00003" */
  kode: string;
  /** "10001.PENDIRIAN DAN PENGEMBANGAN SEKOLAH DAI" */
  program: string;
  nama: string;
  /** Rentang [mulai, selesai] apa adanya dari kolom WAKTU. */
  rentang: [string, string][];
  /** Belanja (kolom PERUBAHAN bila ada, selain itu AWAL). */
  belanja: number;
};

export type HasilBaca = { judul: string; tahun: number | null; baris: BarisRpka[] };

const KODE = /^\d{5}\.\d{5}$/;
const PROGRAM = /^\d{5}\.\D/;
/** Baris total di akhir tabel: menutup baris kegiatan terakhir. */
const JUMLAH = /^JUMLAH$/;
const tengah = (i: ItemPdf) => i.x + i.lebar / 2;
const mid = (a: number, b: number) => (a + b) / 2;

/** `kegiatan`: rentang posisi KIRI teks (kolom rata kiri); kolom lain memakai titik tengah teks. */
type Kolom = { kodeMaks: number; kegiatan: [number, number]; waktu: [number, number]; belanjaAwal: [number, number]; belanjaPerubahan: number; atas: number; bawah: number };

/**
 * Batas kolom satu halaman dari posisi judul kolom; null bila halaman tanpa tabel RPKA. Dua varian cetakan SIMAK:
 * dengan subkolom AWAL/PERUBAHAN (indikator, pendapatan, belanja) dan tanpa subkolom.
 */
function kolomHalaman(item: ItemPdf[]): Kolom | null {
  const cari = (t: string) => item.find((i) => i.teks.trim() === t);
  const [no, keg, tuj, sas, tem, wak, pend, bel] = ["NO.", "KEGIATAN", "TUJUAN", "SASARAN", "TEMPAT", "WAKTU", "PENDAPATAN", "BELANJA"].map(cari);
  if (!no || !keg || !tuj || !sas || !tem || !wak || !pend || !bel) return null;
  const awal = item.filter((i) => i.teks.trim() === "AWAL").sort((a, b) => a.x - b.x);
  const ubah = item.filter((i) => i.teks.trim() === "PERUBAHAN").sort((a, b) => a.x - b.x);
  const kaki = item.filter((i) => /^Dicetak|^Halaman \d+/.test(i.teks.trim())).map((i) => i.y);
  // Kolom KEGIATAN rata kiri: dari kanan kode kegiatan sampai tepi kiri teks TUJUAN (yang juga rata kiri).
  const isi = item.filter((i) => i.y < keg.y - 2);
  const kodeKanan = Math.max(...isi.filter((i) => KODE.test(i.teks.trim())).map((i) => i.x + i.lebar), tengah(no));
  const teksTujuan = isi.filter((i) => tengah(i) >= mid(tengah(keg), tengah(tuj)) && tengah(i) < mid(tengah(tuj), tengah(sas)));
  const tujuanKiri = teksTujuan.length ? Math.min(...teksTujuan.map((i) => i.x)) : mid(tengah(keg), tengah(tuj));
  const dasar = {
    kodeMaks: mid(tengah(no), tengah(keg)),
    kegiatan: [kodeKanan, tujuanKiri - 0.5] as [number, number],
    bawah: (kaki.length ? Math.max(...kaki) : 0) + 4,
  };
  if (awal.length >= 3 && ubah.length >= 3) {
    const [, pendAwal, belAwal] = awal.map(tengah);
    const [, pendUbah, belUbah] = ubah.map(tengah);
    return {
      ...dasar,
      waktu: [mid(tengah(tem), tengah(wak)), mid(tengah(wak), pendAwal)],
      belanjaAwal: [mid(pendUbah, belAwal), mid(belAwal, belUbah)],
      belanjaPerubahan: mid(belAwal, belUbah),
      atas: Math.min(...awal.map((i) => i.y), keg.y) - 2,
    };
  }
  // Tanpa subkolom: satu kolom belanja di paling kanan.
  return { ...dasar, waktu: [mid(tengah(tem), tengah(wak)), mid(tengah(wak), tengah(pend))], belanjaAwal: [mid(tengah(pend), tengah(bel)), Infinity], belanjaPerubahan: Infinity, atas: keg.y - 2 };
}

/** Potongan sel beserta nomor halamannya (sel bisa bersambung ke halaman berikutnya). */
type ItemSel = ItemPdf & { h: number };

/** Gabung potongan teks satu sel: urut halaman, baris (y turun), lalu x; satu baris dipisah spasi. */
function teksSel(item: ItemSel[], pemisah = " ") {
  const urut = [...item].sort((a, b) => a.h - b.h || b.y - a.y || a.x - b.x);
  const baris: string[][] = [];
  let y = Infinity;
  let h = -1;
  for (const i of urut) {
    if (i.h !== h || Math.abs(i.y - y) > 2) baris.push([]);
    h = i.h;
    // Teks rata kiri-kanan di SIMAK kadang dicetak berspasi per huruf ("P e m e l i h a r a a n").
    const t = i.teks.trim();
    baris.at(-1)!.push(/^(\S )+\S$/.test(t) ? t.replace(/ /g, "") : t);
    y = i.y;
  }
  return baris.map((b) => b.join(" ")).join(pemisah).replace(/\s+/g, " ").trim();
}

const angka = (t: string) => Number(t.replace(/[^\d]/g, "")) || 0;

/** Baca semua halaman. `halaman`: item teks berposisi per halaman (y = dari bawah halaman). */
export function bacaRpka(halaman: ItemPdf[][]): HasilBaca {
  let judul = "";
  let tahun: number | null = null;
  let program = "";
  type Sel = { keg: ItemSel[]; wak: ItemSel[]; bel: ItemSel[]; ubah: ItemSel[] };
  const baris: { kode: string; program: string; sel: Sel }[] = [];

  for (const [h, item] of halaman.entries()) {
    const k = kolomHalaman(item);
    if (!k) continue;
    for (const i of item.filter((i) => i.y > k.atas)) {
      const t = i.teks.trim();
      const th = t.match(/TAHUN ANGGARAN (\d{4})/);
      if (th) tahun = Number(th[1]);
      else if (!judul && /^(BIDANG|LEMBAGA|DEPARTEMEN|BIRO|PUSAT|BADAN|SEKOLAH)\b/.test(t)) judul = t;
    }
    const data = item.filter((i) => i.y < k.atas && i.y > k.bawah && i.teks.trim());
    // Penanda dari atas ke bawah: judul program dan kode kegiatan (awal baris tabel).
    const penanda = data.filter((i) => i.x < k.kodeMaks && (KODE.test(i.teks.trim()) || PROGRAM.test(i.teks.trim()) || JUMLAH.test(i.teks.trim()))).sort((a, b) => b.y - a.y);
    const barisDari = new Map<ItemPdf, (typeof baris)[number]>();
    for (const p of penanda) {
      const t = p.teks.trim();
      if (!KODE.test(t)) {
        if (PROGRAM.test(t)) program = t;
        continue;
      }
      const b = { kode: t, program, sel: { keg: [], wak: [], bel: [], ubah: [] } as Sel };
      baris.push(b);
      barisDari.set(p, b);
    }
    const lanjutan = baris.length - barisDari.size > 0 ? baris[baris.length - barisDari.size - 1] : undefined;
    for (const i of data) {
      if (penanda.includes(i)) continue;
      // Pemilik: penanda terbawah yang masih di atas/sejajar item. Sebelum penanda pertama = lanjutan baris
      // terakhir halaman sebelumnya.
      const p = penanda.filter((q) => q.y >= i.y - 1).at(-1);
      const pemilik = p ? barisDari.get(p) : lanjutan;
      if (!pemilik) continue;
      const c = tengah(i);
      const s = { ...i, h };
      if (i.x >= k.kegiatan[0] && i.x < k.kegiatan[1]) pemilik.sel.keg.push(s);
      else if (c >= k.waktu[0] && c < k.waktu[1]) pemilik.sel.wak.push(s);
      else if (c >= k.belanjaAwal[0] && c < k.belanjaAwal[1]) pemilik.sel.bel.push(s);
      else if (c >= k.belanjaPerubahan) pemilik.sel.ubah.push(s);
    }
  }

  return {
    judul,
    tahun,
    baris: baris.map(({ kode, program, sel }) => {
      const waktu = teksSel(sel.wak, "").replace(/\s+/g, "");
      const rentang = [...waktu.matchAll(/(\d{4}-\d{2}-\d{2})-(\d{4}-\d{2}-\d{2})/g)].map((m) => [m[1], m[2]] as [string, string]);
      return { kode, program, nama: teksSel(sel.keg), rentang, belanja: angka(teksSel(sel.ubah)) || angka(teksSel(sel.bel)) };
    }),
  };
}

// ── Rencana kegiatan ───────────────────────────────────────────────────────────

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

export type RencanaKegiatan = {
  /** Kunci unik per baris & tanggal untuk mencegah impor ganda, mis. "10001.00003#2026-04-18". */
  kunci: string;
  kode: string;
  program: string;
  nama: string;
  /** null = belum dijadwalkan. */
  tanggal: string | null;
  perluSppSpb: boolean;
  catatan: string[];
};

const hari = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;

/**
 * Baris RPKA → rencana kegiatan:
 * - rentang ≤ 31 hari → satu kegiatan pada tanggal mulai;
 * - rentang lebih panjang (sepanjang tahun, magang, dll.) → satu kegiatan per bulan;
 * - "1 Januari s.d. 1 Januari" atau tanpa tanggal → belum dijadwalkan (koordinator memberi tanggal);
 * - belanja > 0 → butuh SPP & SPB.
 * Tanggal akhir yang jelas salah ketik (sebelum tanggal mulai, atau melewati tahun anggaran) diperbaiki dan dicatat.
 */
export function rencanaDariRpka(baris: BarisRpka[], tahun: number): RencanaKegiatan[] {
  const hasil: RencanaKegiatan[] = [];
  for (const b of baris) {
    const dasar = { kode: b.kode, program: b.program, perluSppSpb: b.belanja > 0 };
    const belum = (catatan: string[]) => hasil.push({ ...dasar, kunci: `${b.kode}#belum`, nama: b.nama, tanggal: null, catatan });
    if (!b.rentang.length) {
      belum(["Tanpa tanggal di RPKA"]);
      continue;
    }
    const sudah = new Set<string>();
    for (const [a, akhirAsli] of b.rentang) {
      const catatan: string[] = [];
      let z = akhirAsli;
      if (Number(z.slice(0, 4)) > tahun && `${a.slice(0, 4)}${z.slice(4)}` >= a) {
        catatan.push(`Tanggal akhir ${z} dianggap salah ketik tahun`);
        z = `${a.slice(0, 4)}${z.slice(4)}`;
      }
      if (z < a) {
        catatan.push(`Tanggal akhir ${akhirAsli} sebelum tanggal mulai; dipakai tanggal mulai`);
        z = a;
      }
      if (a === z && a === `${tahun}-01-01`) {
        if (!hasil.some((h) => h.kunci === `${b.kode}#belum`)) belum(["Tanggal 1 Januari di RPKA (tampaknya belum ditentukan)"]);
        continue;
      }
      const tambah = (tanggal: string, nama: string) => {
        if (sudah.has(tanggal)) return;
        sudah.add(tanggal);
        hasil.push({ ...dasar, kunci: `${b.kode}#${tanggal}`, nama, tanggal, catatan });
      };
      if (hari(a, z) <= 31) {
        tambah(a, b.nama);
        continue;
      }
      for (let t = a; t <= z; t = `${tambahHari(`${t.slice(0, 7)}-28`, 4).slice(0, 7)}-01`) tambah(t, `${b.nama} · ${BULAN[Number(t.slice(5, 7)) - 1]}`);
    }
  }
  return hasil;
}

/** "BIDANG DAKWAH DAN KADERISASI - LEMBAGA PENDIDIKAN DAI DAN MURABBI" → bagian departemen untuk dicocokkan. */
export function namaDepartemen(judul: string) {
  return (judul.split(/\s+-\s+/).at(-1) ?? judul).trim();
}

/** Normalisasi nama unit untuk pencocokan: tanpa nomor urut, huruf kecil, tanda baca dibuang. */
export const normalNama = (t: string) =>
  t
    .toLowerCase()
    .replace(/^[\d.]+\s*/, "")
    .replace(/^[a-r]\.\d+\s*/, "")
    .replace(/^[a-r]\s*·\s*/, "")
    .replace(/[’'`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
