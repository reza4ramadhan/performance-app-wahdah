// Set Tugas (docs/rombak-v2/03 & 05): jadwal tugas rutin dari susunan Atur Tugas Staf per bulan.
// Fungsi murni; lib/data/set-tugas.ts memuat data, memanggil ini, lalu menulis tugas_khusus_jadwal.

import { hariDalamPekan, isHariKerja, labelTanggal, NAMA_HARI, periodeBerikut, periodeDari, rentangPeriode, tambahHari, rentangTanggal } from "./waktu";

export const FREKUENSI_RUTIN = ["harian", "pekanan", "bulanan", "tertentu"] as const;
export type FrekuensiRutin = (typeof FREKUENSI_RUTIN)[number];

/** Aturan jadwal satu tugas rutin. */
export type AturanRutin = { frekuensi: FrekuensiRutin; hari: number | null; tanggalBulan: number | null; tanggalTertentu: readonly string[] | null };
export type ItemRutin = AturanRutin & { id: string; jamTenggat: string; aktif: boolean };
export type Pemasangan = { setTugasId: string | null; setTugasIds?: readonly string[] | null; berlakuMulai: string; dibuatPada: Date };

/** Set-set dalam satu baris pemasangan (baris lama hanya punya satu set). */
export const isiPasang = (p: Pemasangan): string[] => [...(p.setTugasIds ?? (p.setTugasId ? [p.setTugasId] : []))];

/** Tanggal tertentu paling jauh 12 bulan dari hari ini. */
export function batasTanggalTertentu(hariIni: string) {
  const per = periodeBerikut(periodeDari(hariIni), 12);
  const akhir = rentangPeriode(per).akhir;
  const t = `${per}-${hariIni.slice(8)}`;
  return t > akhir ? akhir : t;
}

/** Apakah tugas dengan aturan ini jatuh pada `tanggal`. Bulanan & tertentu tetap di tanggalnya walau libur. */
export function jatuhPada(a: AturanRutin, tanggal: string, libur: ReadonlySet<string>): boolean {
  switch (a.frekuensi) {
    case "harian":
      return isHariKerja(tanggal, libur);
    case "pekanan":
      return hariDalamPekan(tanggal) === a.hari;
    case "bulanan": {
      if (a.tanggalBulan === null) return false;
      const akhir = Number(rentangPeriode(periodeDari(tanggal)).akhir.slice(8));
      return Number(tanggal.slice(8)) === Math.min(a.tanggalBulan, akhir);
    }
    case "tertentu":
      return !!a.tanggalTertentu?.includes(tanggal);
  }
}

/** Keterangan jadwal untuk daftar, mis. "Setiap Senin", "Sebulan sekali · tanggal 25", "3 tanggal · berikutnya 15 Jan 2027". */
export function labelAturan(a: AturanRutin, hariIni?: string): string {
  switch (a.frekuensi) {
    case "harian":
      return "Setiap hari kerja";
    case "pekanan":
      return `Setiap ${NAMA_HARI[a.hari ?? 1]}`;
    case "bulanan":
      return `Sebulan sekali · tanggal ${a.tanggalBulan ?? "?"}`;
    case "tertentu": {
      const semua = [...(a.tanggalTertentu ?? [])].sort();
      const depan = hariIni ? semua.filter((t) => t > hariIni) : semua;
      if (!semua.length) return "Tanggal tertentu";
      if (!depan.length) return `${semua.length} tanggal · semua sudah lewat`;
      return `${semua.length} tanggal · berikutnya ${labelTanggal(depan[0], true)}`;
    }
  }
}
export type JadwalRutin = { itemId: string; setTugasId: string; /** hari tugas */ tanggal: string; /** tanggal tenggat (bisa esok hari untuk shift malam) */ tenggat: string; jam: string };


/**
 * Set-set Tugas yang berlaku pada `tanggal`: baris Atur Tugas Staf dengan tanggal mulai terbaru yang ≤ tanggal itu
 * (auto carry-over). Dua baris dengan tanggal mulai sama: yang dibuat terakhir menang. Kosong = tanpa set.
 */
export function setBerlaku(pasang: readonly Pemasangan[], tanggal: string): string[] {
  let pilih: Pemasangan | null = null;
  for (const p of pasang) {
    if (p.berlakuMulai > tanggal) continue;
    if (!pilih || p.berlakuMulai > pilih.berlakuMulai || (p.berlakuMulai === pilih.berlakuMulai && p.dibuatPada > pilih.dibuatPada)) pilih = p;
  }
  return pilih ? isiPasang(pilih) : [];
}

/**
 * Jadwal rutin satu staf untuk rentang [dari, sampai] (aturan per frekuensi: `jatuhPada`).
 * `gantiHari` per set (aturan Admin): tugas berjam < jam itu bertenggat pada hari berikutnya (shift malam).
 */
export function jadwalRutin(p: {
  dari: string;
  sampai: string;
  libur: ReadonlySet<string>;
  pasang: readonly Pemasangan[];
  item: ReadonlyMap<string, readonly ItemRutin[]>;
  gantiHari?: ReadonlyMap<string, string | null>;
}): JadwalRutin[] {
  const hasil: JadwalRutin[] = [];
  for (let d = p.dari; d <= p.sampai; d = tambahHari(d, 1)) {
    for (const set of setBerlaku(p.pasang, d)) {
      const batas = p.gantiHari?.get(set) ?? null;
      for (const i of p.item.get(set) ?? []) {
        if (!i.aktif) continue;
        if (!jatuhPada(i, d, p.libur)) continue;
        hasil.push({ itemId: i.id, setTugasId: set, tanggal: d, tenggat: batas && i.jamTenggat < batas ? tambahHari(d, 1) : d, jam: i.jamTenggat });
      }
    }
  }
  return hasil;
}

/** Ujung jadwal yang disiapkan: Minggu pekan depan (agar pratinjau Besok dan susunan pekan depan sudah terbit). */
export const ujungJadwal = (hariIni: string) => tambahHari(rentangTanggal("pekan", hariIni).akhir, 7);

/**
 * Atur Tugas Staf per bulan. Bulan ini: berlaku mulai besok (tugas hari ini yang sudah terbit tidak berubah);
 * bulan depan: mulai tanggal 1. `akhir` = tanggal terakhir bulan tempat `mulai` jatuh (pada hari terakhir bulan,
 * "bulan ini" mulai besok = tanggal 1 bulan depan).
 */
export function rentangPasang(bulan: "ini" | "depan", hariIni: string) {
  const periode = bulan === "ini" ? periodeDari(hariIni) : periodeBerikut(periodeDari(hariIni));
  const mulai = bulan === "ini" ? tambahHari(hariIni, 1) : rentangPeriode(periode).awal;
  return { periode, mulai, akhir: rentangPeriode(periodeDari(mulai)).akhir };
}
