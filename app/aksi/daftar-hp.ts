"use server";

// Pendaftaran No. HP untuk akun yang sudah ada (lihat lib/daftar-hp.ts): pegawai mengajukan dari
// halaman masuk, Admin menyetujui atau menolak dari menu Pegawai & akun.

import { and, eq, or } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { berhasil, gagal, type HasilAksi } from "@/lib/aksi";
import { catatAudit } from "@/lib/audit";
import { daftarPengajuan, hapusPengajuan, simpanPengajuan, subjekKode } from "@/lib/daftar-hp";
import { getDb, schema as s, type Db } from "@/lib/db";
import { nomor, samarkan } from "@/lib/nomor";
import { BERLAKU_MS, bolehKirim, buatKode, catatIp, catatKirim, hapusKode, ipPeminta, ipTerbatas, periksaKode } from "@/lib/reset-wa";
import { wajibPeran } from "@/lib/sesi";
import { kirimWA } from "@/lib/wa";

const ADMIN = "Admin Data, Digitalisasi & Monev";

/** Akun aktif berdasarkan NIP (atau username, yang umumnya = NIP). */
async function cariAkun(db: Db, nip: string) {
  const [a] = await db
    .select({ userId: s.user.id, pegawaiId: s.pegawai.id, nama: s.pegawai.nama, noHp: s.pegawai.noHp })
    .from(s.pegawai)
    .innerJoin(s.user, eq(s.user.pegawaiId, s.pegawai.id))
    .where(and(eq(s.pegawai.aktif, true), or(eq(s.pegawai.nip, nip), eq(s.user.username, nip))));
  return a ?? null;
}

const nomorHpSah = (x: string) => /^08\d{8,12}$/.test(x);

function bacaIsian(fd: FormData) {
  return { nip: nomor(String(fd.get("nip") ?? "")).toLowerCase(), noHp: nomor(String(fd.get("noHp") ?? "")).replace(/^62(?=8)/, "0") };
}

/** No. HP sudah tercatat untuk pegawai lain? */
async function nomorTerpakai(db: Db, noHp: string, pegawaiId: string) {
  const [lain] = await db.select({ id: s.pegawai.id }).from(s.pegawai).where(eq(s.pegawai.noHp, noHp));
  if (lain && lain.id !== pegawaiId) return true;
  const [akun] = await db.select({ id: s.user.id, pegawaiId: s.user.pegawaiId }).from(s.user).where(eq(s.user.username, noHp));
  return Boolean(akun && akun.pegawaiId !== pegawaiId);
}

/** Langkah 1: periksa NIP & nomor, lalu kirim kode ke nomor yang didaftarkan. */
export async function mintaKodeDaftar(_: HasilAksi | null, fd: FormData): Promise<HasilAksi | null> {
  const { nip, noHp } = bacaIsian(fd);
  if (!nip) return gagal("Isi NIP Anda.", { nip: "Isi NIP Anda." });
  if (!nomorHpSah(noHp)) return gagal("No. HP tidak valid.", { noHp: "Tulis No. HP WhatsApp, mis. 081234567890." });
  const db = await getDb();
  const ip = await ipPeminta();
  if (await ipTerbatas(db, ip)) return gagal("Terlalu banyak percobaan. Coba lagi dalam 1 jam.");
  const akun = await cariAkun(db, nip);
  if (!akun) {
    await catatIp(db, ip);
    return gagal(`NIP tidak terdaftar. Periksa kembali, atau hubungi ${ADMIN}.`, { nip: "NIP tidak terdaftar." });
  }
  if (akun.noHp) return gagal(`Akun ini sudah punya No. HP terdaftar (${samarkan(akun.noHp)}). Gunakan Lupa password bila tidak bisa masuk.`);
  if (await nomorTerpakai(db, noHp, akun.pegawaiId)) {
    return gagal(`No. HP ini sudah dipakai akun lain. Hubungi ${ADMIN}.`, { noHp: "Sudah dipakai akun lain." });
  }
  const subjek = subjekKode(akun.userId, noHp);
  if (!(await bolehKirim(db, subjek, ip))) return gagal("Terlalu sering meminta kode. Tunggu sebentar lalu coba lagi.");

  const kode = await buatKode(db, subjek);
  const terkirim = await kirimWA(
    noHp,
    `Kode verifikasi No. HP IKP Pegawai WI: *${kode}*\n\nBerlaku ${BERLAKU_MS / 60_000} menit. Jangan berikan kode ini kepada siapa pun.\nAbaikan pesan ini jika Anda tidak sedang mendaftarkan nomor.`,
  );
  if (!terkirim) {
    await hapusKode(db, subjek);
    return gagal(`Kode tidak bisa dikirim ke WhatsApp ${noHp}. Pastikan nomor aktif di WhatsApp, lalu coba lagi.`);
  }
  await catatKirim(db, subjek, ip);
  return berhasil(`Kode 6 digit dikirim ke WhatsApp ${noHp}.`);
}

const skemaAjukan = z.object({
  nip: z.string().min(1),
  noHp: z.string().refine(nomorHpSah),
  kode: z.string().trim().regex(/^\d{6}$/, "Kode terdiri dari 6 angka."),
});

/** Langkah 2: kode benar → pengajuan menunggu persetujuan Admin. */
export async function ajukanNoHp(_: HasilAksi | null, fd: FormData): Promise<HasilAksi | null> {
  const p = skemaAjukan.safeParse({ ...bacaIsian(fd), kode: fd.get("kode") });
  if (!p.success) return gagal("Periksa kembali isian.", Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
  const db = await getDb();
  const akun = await cariAkun(db, p.data.nip);
  const hasil = akun ? await periksaKode(db, subjekKode(akun.userId, p.data.noHp), p.data.kode) : "kedaluwarsa";
  if (hasil === "salah") return gagal("Kode salah.", { kode: "Kode salah." });
  if (hasil === "kedaluwarsa" || !akun) {
    return gagal("Kode sudah tidak berlaku. Minta kode baru.", { kode: "Kode sudah tidak berlaku. Minta kode baru." });
  }
  if (akun.noHp) return gagal("Akun ini sudah punya No. HP terdaftar. Gunakan Lupa password.");

  await simpanPengajuan(db, akun.pegawaiId, p.data.noHp);
  await catatAudit(db, { aktorId: akun.pegawaiId, aksi: "ajukan-no-hp", entitas: "pegawai", entitasId: akun.pegawaiId, sesudah: { noHp: p.data.noHp } });
  return berhasil("Pengajuan terkirim. Anda akan menerima pesan WhatsApp setelah Admin menyetujuinya.");
}

const alamatAplikasi = () => process.env.BETTER_AUTH_URL?.trim().replace(/\/+$/, "") || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");

/** Admin: catat No. HP yang diajukan ke data pegawai. */
export async function setujuiNoHp(pegawaiId: string): Promise<HasilAksi> {
  const sesi = await wajibPeran("admin");
  const db = await getDb();
  const [aju] = await daftarPengajuan(db, pegawaiId);
  if (!aju) return gagal("Pengajuan tidak ditemukan atau sudah kedaluwarsa.");
  const [pg] = await db.select({ noHp: s.pegawai.noHp }).from(s.pegawai).where(eq(s.pegawai.id, pegawaiId));
  if (pg?.noHp) {
    await hapusPengajuan(db, pegawaiId);
    refresh();
    return gagal(`Pegawai ini sudah punya No. HP (${pg.noHp}). Ubah lewat halaman pegawai bila perlu.`);
  }
  if (await nomorTerpakai(db, aju.noHp, pegawaiId)) return gagal(`No. HP ${aju.noHp} sudah dipakai akun lain. Tolak pengajuan ini.`);

  await db.update(s.pegawai).set({ noHp: aju.noHp }).where(eq(s.pegawai.id, pegawaiId));
  await hapusPengajuan(db, pegawaiId);
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "setujui-no-hp", entitas: "pegawai", entitasId: pegawaiId, sebelum: { noHp: null }, sesudah: { noHp: aju.noHp } });
  const url = alamatAplikasi();
  await kirimWA(
    aju.noHp,
    `No. HP Anda sudah terdaftar di IKP Pegawai WI.\n\nAnda kini bisa masuk dengan No. HP ini. Bila lupa password, pilih "Lupa password?" di halaman masuk${url ? ` (${url}/masuk/lupa)` : ""}.`,
  );
  refresh();
  return berhasil(`No. HP ${aju.noHp} dicatat untuk ${aju.nama}.`);
}

/** Admin: buang pengajuan (mis. nomor bukan milik pegawai tersebut). */
export async function tolakNoHp(pegawaiId: string): Promise<HasilAksi> {
  const sesi = await wajibPeran("admin");
  const db = await getDb();
  const [aju] = await daftarPengajuan(db, pegawaiId);
  if (!aju) return gagal("Pengajuan tidak ditemukan atau sudah kedaluwarsa.");
  await hapusPengajuan(db, pegawaiId);
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "tolak-no-hp", entitas: "pegawai", entitasId: pegawaiId, sesudah: { noHp: aju.noHp } });
  await kirimWA(aju.noHp, `Pengajuan No. HP Anda di IKP Pegawai WI tidak disetujui. Hubungi ${ADMIN} untuk keterangan.`);
  refresh();
  return berhasil(`Pengajuan ${aju.nama} ditolak.`);
}
