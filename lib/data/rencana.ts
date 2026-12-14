// Impor rencana tahunan dari RPKA cetakan SIMAK (PDF) → kegiatan berstatus "rencana" (docs/rombak-v2 Fase 5).
// Admin mengunggah, meninjau pratinjau, lalu menyimpan. Koordinator mengonfirmasi tiap bulan (Jalan/Geser/Tunda/Batal).

import "server-only";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { schema as s, type Db } from "../db";
import { bacaRpka, namaDepartemen, normalNama, rencanaDariRpka, type ItemPdf, type RencanaKegiatan } from "../rpka";
import { bidangDari } from "../unit";
import { hariIni, rentangPeriode, periodeDari } from "../waktu";
import { pjKegiatan } from "./kegiatan";
import { barisUnit } from "./referensi";

/** Teks berposisi per halaman dari PDF (unpdf/pdf.js, berjalan di Vercel tanpa biner tambahan). */
export async function ekstrakPdf(data: Uint8Array): Promise<ItemPdf[][]> {
  const { getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(data);
  try {
    const hasil: ItemPdf[][] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const tc = await (await pdf.getPage(n)).getTextContent();
      hasil.push(
        (tc.items as { str?: string; transform?: number[]; width?: number }[])
          .filter((i) => typeof i.str === "string" && i.transform)
          .map((i) => ({ teks: i.str!, x: i.transform![4], y: i.transform![5], lebar: i.width ?? 0 })),
      );
    }
    return hasil;
  } finally {
    // unpdf: dokumen tetap terbuka sampai loadingTask dihancurkan; proses server dipakai ulang antarpermintaan.
    await pdf.loadingTask.destroy();
  }
}

export type Departemen = { id: string; nama: string; bidangId: string; bidangNama: string };

/**
 * Cakupan impor: `null` = semua bidang (Admin); selain itu bidang administrasi yang dikoordinasi (koordinator/wakil).
 * Array kosong = tidak berhak mengimpor.
 */
export function bidangImpor(sesi: { peran: ReadonlySet<string>; penugasan: readonly { peranKerja: string; unitId: string; bidangId: string | null; polaKerja: string | null }[] }): string[] | null {
  if (sesi.peran.has("admin")) return null;
  return [...new Set(sesi.penugasan.filter((p) => p.peranKerja === "KSBK" && p.polaKerja === "administrasi").map((p) => p.bidangId ?? p.unitId))];
}

/** Departemen (SKUO) yang bisa menjadi tujuan impor: unit di bawah bidang/unit administrasi, dibatasi `bidang` bila diisi. */
export async function daftarDepartemen(db: Db, bidangIzin: string[] | null = null): Promise<Departemen[]> {
  const unit = await barisUnit();
  const bidang = bidangDari(unit);
  const nama = new Map(unit.map((u) => [u.id, u.nama]));
  return unit
    .filter((u) => u.jenis === "skuo" && bidang.get(u.id) && (!bidangIzin || bidangIzin.includes(bidang.get(u.id)!)))
    .map((u) => ({ id: u.id, nama: u.nama, bidangId: bidang.get(u.id)!, bidangNama: nama.get(bidang.get(u.id)!) ?? "" }))
    .sort((a, b) => a.nama.localeCompare(b.nama, "id", { numeric: true }));
}

/** Cocokkan judul RPKA ("BIDANG … - LEMBAGA …") ke departemen berdasarkan nama. */
export function cocokkanDepartemen(judul: string, departemen: Departemen[]) {
  const cari = normalNama(namaDepartemen(judul));
  return departemen.find((d) => normalNama(d.nama) === cari) ?? departemen.find((d) => cari && (normalNama(d.nama).includes(cari) || cari.includes(normalNama(d.nama)))) ?? null;
}

export type BarisPratinjau = RencanaKegiatan & { keadaan: "baru" | "sudah-ada" | "lewat" };

/** Baca PDF dan susun pratinjau: setiap rencana diberi keadaan baru / sudah diimpor / tanggal sudah lewat. */
export async function pratinjauRpka(db: Db, data: Uint8Array, departemenId: string | null, bidangIzin: string[] | null = null) {
  const baca = bacaRpka(await ekstrakPdf(data));
  if (!baca.baris.length || !baca.tahun) return { ok: false as const, pesan: "Berkas ini bukan RPKA cetakan SIMAK, atau tabelnya tidak terbaca." };
  const departemen = await daftarDepartemen(db, bidangIzin);
  const pilih = departemen.find((d) => d.id === departemenId) ?? cocokkanDepartemen(baca.judul, departemen);
  const rencana = rencanaDariRpka(baca.baris, baca.tahun);
  const ada = pilih
    ? new Set(
        (await db.select({ k: s.kegiatan.kodeRencana }).from(s.kegiatan).where(and(eq(s.kegiatan.skuoId, pilih.id), isNotNull(s.kegiatan.kodeRencana)))).map((r) => r.k),
      )
    : new Set<string | null>();
  // Kegiatan sebelum bulan berjalan tidak diimpor (sudah lewat untuk dikonfirmasi).
  const awalBulan = rentangPeriode(periodeDari(hariIni("makassar"))).awal;
  const baris: BarisPratinjau[] = rencana.map((r) => ({ ...r, keadaan: ada.has(r.kunci) ? "sudah-ada" : r.tanggal && r.tanggal < awalBulan ? "lewat" : "baru" }));
  return { ok: true as const, judul: baca.judul, tahun: baca.tahun, departemen, pilih, baris, jumlahBarisRpka: baca.baris.length };
}

/** Simpan rencana berkeadaan "baru" sebagai kegiatan berstatus rencana. Mengembalikan jumlah yang disimpan. */
export async function simpanRencana(db: Db, p: { departemen: Departemen; tahun: number; baris: BarisPratinjau[]; oleh: string }) {
  const baru = p.baris.filter((b) => b.keadaan === "baru");
  if (!baru.length) return 0;
  const nilai: (typeof s.kegiatan.$inferInsert)[] = [];
  for (const b of baru) {
    const tanggal = b.tanggal ?? `${p.tahun}-01-01`;
    nilai.push({
      unitId: p.departemen.bidangId,
      skuoId: p.departemen.id,
      nama: b.nama,
      tanggal,
      tanggalRencana: b.tanggal,
      perluSpp: b.perluSppSpb,
      perluSpb: b.perluSppSpb,
      penanggungJawabId: b.tanggal ? await pjKegiatan(db, p.departemen.bidangId, p.departemen.id, b.tanggal) : null,
      dibuatOleh: p.oleh,
      sumber: "rencana",
      status: "rencana",
      kodeRencana: b.kunci,
      belumDijadwalkan: !b.tanggal,
    });
  }
  // Satu kali lagi cek ganda tepat sebelum menulis (impor paralel).
  const sudah = new Set(
    (await db.select({ k: s.kegiatan.kodeRencana }).from(s.kegiatan).where(and(eq(s.kegiatan.skuoId, p.departemen.id), inArray(s.kegiatan.kodeRencana, nilai.map((n) => n.kodeRencana!))))).map((r) => r.k),
  );
  const tulis = nilai.filter((n) => !sudah.has(n.kodeRencana!));
  if (tulis.length) await db.insert(s.kegiatan).values(tulis);
  return tulis.length;
}
