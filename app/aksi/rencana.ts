"use server";

// Impor rencana tahunan (RPKA cetakan SIMAK, PDF) oleh Admin atau koordinator (hanya departemen di bidangnya): baca → pratinjau → simpan. Berkas dibaca ulang
// di server saat menyimpan; pratinjau dari klien tidak dipercaya.

import { refresh } from "next/cache";
import { berhasil, gagal, type HasilAksi } from "@/lib/aksi";
import { catatAudit } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { bidangImpor, pratinjauRpka, simpanRencana, type BarisPratinjau, type Departemen } from "@/lib/data/rencana";
import { wajibSesi } from "@/lib/sesi";

/** Admin: semua departemen. Koordinator/wakil unit administrasi: departemen di bidangnya. Selain itu ditolak. */
async function cakupan() {
  const sesi = await wajibSesi();
  const bidang = bidangImpor(sesi);
  return { sesi, bidang, boleh: bidang === null || bidang.length > 0 };
}

const MAKS = 4_000_000; // batas badan permintaan Vercel 4,5 MB

async function bacaBerkas(fd: FormData) {
  const berkas = fd.get("berkas");
  if (!(berkas instanceof File) || !berkas.size) return { galat: "Pilih berkas PDF RPKA dari SIMAK." } as const;
  if (berkas.size > MAKS) return { galat: "Berkas terlalu besar (maks. 4 MB). Unggah satu departemen per berkas." } as const;
  if (!/\.pdf$/i.test(berkas.name)) return { galat: "Berkas harus PDF cetakan SIMAK." } as const;
  return { data: new Uint8Array(await berkas.arrayBuffer()) } as const;
}

export type HasilPratinjauRencana =
  | { ok: true; judul: string; tahun: number; departemen: Departemen[]; pilih: Departemen | null; baris: BarisPratinjau[]; jumlahBarisRpka: number }
  | { ok: false; pesan: string };

export async function lihatRpka(fd: FormData): Promise<HasilPratinjauRencana> {
  const { bidang, boleh } = await cakupan();
  if (!boleh) return { ok: false, pesan: "Impor rencana hanya untuk Admin dan koordinator unit administrasi." };
  const b = await bacaBerkas(fd);
  if ("galat" in b) return { ok: false, pesan: b.galat! };
  try {
    return await pratinjauRpka(await getDb(), b.data, String(fd.get("departemenId") || "") || null, bidang);
  } catch (e) {
    console.error("[rpka]", e);
    return { ok: false, pesan: "PDF tidak bisa dibaca. Pastikan berkas asli cetakan SIMAK (bukan hasil pindai)." };
  }
}

export async function imporRpka(fd: FormData): Promise<HasilAksi> {
  const { sesi, bidang, boleh } = await cakupan();
  if (!boleh) return gagal("Impor rencana hanya untuk Admin dan koordinator unit administrasi.");
  const b = await bacaBerkas(fd);
  if ("galat" in b) return gagal(b.galat!);
  const departemenId = String(fd.get("departemenId") || "");
  if (!departemenId) return gagal("Pilih departemen tujuan.");
  const db = await getDb();
  let p: Awaited<ReturnType<typeof pratinjauRpka>>;
  let n: number;
  try {
    p = await pratinjauRpka(db, b.data, departemenId, bidang);
    if (!p.ok) return gagal(p.pesan);
    if (!p.pilih || p.pilih.id !== departemenId) return gagal("Departemen tidak ditemukan.");
    n = await simpanRencana(db, { departemen: p.pilih, tahun: p.tahun, baris: p.baris, oleh: sesi.pegawaiId });
    await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "impor-rpka", entitas: "kegiatan", entitasId: p.pilih.id, sesudah: { judul: p.judul, tahun: p.tahun, disimpan: n, barisRpka: p.jumlahBarisRpka } });
  } catch (e) {
    console.error("[rpka] simpan", e);
    return gagal("Rencana gagal disimpan. Coba lagi sebentar lagi; bila terus berulang, hubungi Admin.");
  }
  refresh();
  const belum = p.baris.filter((x) => x.keadaan === "baru" && !x.tanggal).length;
  return n ? berhasil(`${n} rencana kegiatan tersimpan untuk ${p.pilih.nama}${belum ? `, ${belum} di antaranya belum dijadwalkan` : ""}. Koordinator mengonfirmasinya tiap bulan.`) : gagal("Tidak ada rencana baru; semuanya sudah diimpor atau tanggalnya sudah lewat.");
}
