"use server";

// Pendaftaran No. HP untuk akun yang sudah ada (lihat lib/daftar-hp.ts): pegawai mengajukan dari
// halaman masuk dengan nama + No. HP, Admin menautkan ke pegawai yang sesuai dari menu Pegawai & akun.

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { berhasil, gagal, type HasilAksi } from "@/lib/aksi";
import { catatAudit } from "@/lib/audit";
import { daftarPengajuan, hapusPengajuan, simpanPengajuan, subjekKode } from "@/lib/daftar-hp";
import { getDb, schema as s, type Db } from "@/lib/db";
import { nomor } from "@/lib/nomor";
import { BERLAKU_MS, bolehKirim, buatKode, catatKirim, hapusKode, ipPeminta, ipTerbatas, periksaKode } from "@/lib/reset-wa";
import { wajibPeran } from "@/lib/sesi";
import { kirimWA } from "@/lib/wa";

const ADMIN = "Admin Data, Digitalisasi & Monev";

const nomorHpSah = (x: string) => /^08\d{8,12}$/.test(x);
const bacaHp = (fd: FormData) => nomor(String(fd.get("noHp") ?? "")).replace(/^62(?=8)/, "0");
const bacaNama = (fd: FormData) => String(fd.get("nama") ?? "").replace(/\s+/g, " ").trim();

/** No. HP sudah tercatat untuk pegawai mana pun, atau dipakai sebagai login? */
async function nomorTerpakai(db: Db, noHp: string) {
  const [pg] = await db.select({ id: s.pegawai.id }).from(s.pegawai).where(eq(s.pegawai.noHp, noHp));
  if (pg) return true;
  const [akun] = await db.select({ id: s.user.id }).from(s.user).where(eq(s.user.username, noHp));
  return Boolean(akun);
}

function periksaIsian(nama: string, noHp: string): HasilAksi | null {
  const galat: Record<string, string> = {};
  if (nama.length < 3) galat.nama = "Tulis nama lengkap Anda.";
  if (!nomorHpSah(noHp)) galat.noHp = "Tulis No. HP WhatsApp, mis. 081234567890.";
  return Object.keys(galat).length ? gagal("Periksa kembali isian.", galat) : null;
}

/** Langkah 1: periksa isian & nomor, lalu kirim kode ke nomor yang didaftarkan. */
export async function mintaKodeDaftar(_: HasilAksi | null, fd: FormData): Promise<HasilAksi | null> {
  const nama = bacaNama(fd);
  const noHp = bacaHp(fd);
  const salah = periksaIsian(nama, noHp);
  if (salah) return salah;
  const db = await getDb();
  const ip = await ipPeminta();
  if (await ipTerbatas(db, ip)) return gagal("Terlalu banyak percobaan. Coba lagi dalam 1 jam.");
  if (await nomorTerpakai(db, noHp)) {
    return gagal("No. HP ini sudah terdaftar. Silakan masuk dengan No. HP ini, atau pilih Lupa password.", { noHp: "Sudah terdaftar." });
  }
  const subjek = subjekKode(noHp);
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

const skemaKode = z.string().trim().regex(/^\d{6}$/, "Kode terdiri dari 6 angka.");

/** Langkah 2: kode benar → pengajuan menunggu Admin. */
export async function ajukanNoHp(_: HasilAksi | null, fd: FormData): Promise<HasilAksi | null> {
  const nama = bacaNama(fd);
  const noHp = bacaHp(fd);
  const salah = periksaIsian(nama, noHp);
  if (salah) return salah;
  const kode = skemaKode.safeParse(fd.get("kode"));
  if (!kode.success) return gagal("Periksa kembali isian.", { kode: kode.error.issues[0].message });
  const db = await getDb();
  const hasil = await periksaKode(db, subjekKode(noHp), kode.data);
  if (hasil === "salah") return gagal("Kode salah.", { kode: "Kode salah." });
  if (hasil === "kedaluwarsa") return gagal("Kode sudah tidak berlaku. Minta kode baru.", { kode: "Kode sudah tidak berlaku. Minta kode baru." });
  if (await nomorTerpakai(db, noHp)) return gagal("No. HP ini sudah terdaftar. Silakan masuk, atau pilih Lupa password.");

  await simpanPengajuan(db, noHp, nama);
  await catatAudit(db, { aktorId: null, aksi: "ajukan-no-hp", entitas: "pengajuan-no-hp", entitasId: noHp, sesudah: { nama, noHp } });
  return berhasil("Pengajuan terkirim. Anda akan menerima pesan WhatsApp setelah Admin menyetujuinya.");
}

const alamatAplikasi = () =>
  process.env.BETTER_AUTH_URL?.trim().replace(/\/+$/, "") || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");

/** Admin: tautkan No. HP yang diajukan ke pegawai pilihan (pegawai aktif, punya akun, belum punya No. HP). */
export async function setujuiNoHp(noHp: string, _: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const sesi = await wajibPeran("admin");
  const pegawaiId = String(fd.get("pegawaiId") ?? "");
  if (!pegawaiId) return gagal("Pilih pegawai pemilik nomor ini.", { pegawaiId: "Pilih pegawai." });
  const db = await getDb();
  const [aju] = await daftarPengajuan(db, noHp);
  if (!aju) return gagal("Pengajuan tidak ditemukan atau sudah kedaluwarsa.");
  if (await nomorTerpakai(db, noHp)) return gagal(`No. HP ${noHp} sudah dipakai akun lain. Tolak pengajuan ini.`);
  const [pg] = await db
    .select({ id: s.pegawai.id, nama: s.pegawai.nama, noHp: s.pegawai.noHp, aktif: s.pegawai.aktif })
    .from(s.pegawai)
    .innerJoin(s.user, eq(s.user.pegawaiId, s.pegawai.id))
    .where(eq(s.pegawai.id, pegawaiId));
  if (!pg || !pg.aktif) return gagal("Pegawai tidak ditemukan, nonaktif, atau belum punya akun.");
  if (pg.noHp) return gagal(`${pg.nama} sudah punya No. HP (${pg.noHp}). Ubah lewat halaman pegawai bila perlu.`);

  await db.update(s.pegawai).set({ noHp }).where(eq(s.pegawai.id, pegawaiId));
  await hapusPengajuan(db, noHp);
  await catatAudit(db, {
    aktorId: sesi.pegawaiId,
    aksi: "setujui-no-hp",
    entitas: "pegawai",
    entitasId: pegawaiId,
    sebelum: { noHp: null },
    sesudah: { noHp, namaDiajukan: aju.nama },
  });
  const url = alamatAplikasi();
  await kirimWA(
    noHp,
    `${pg.nama}, No. HP Anda sudah terdaftar di IKP Pegawai WI.\n\nUntuk masuk pertama kali, buat password lewat "Lupa password?" di halaman masuk${url ? ` (${url}/masuk/lupa)` : ""} dengan No. HP ini.`,
  );
  refresh();
  return berhasil(`No. HP ${noHp} dicatat untuk ${pg.nama}.`);
}

/** Admin: buang pengajuan (mis. bukan pegawai, atau nomor bukan milik orang yang dimaksud). */
export async function tolakNoHp(noHp: string): Promise<HasilAksi> {
  const sesi = await wajibPeran("admin");
  const db = await getDb();
  const [aju] = await daftarPengajuan(db, noHp);
  if (!aju) return gagal("Pengajuan tidak ditemukan atau sudah kedaluwarsa.");
  await hapusPengajuan(db, noHp);
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "tolak-no-hp", entitas: "pengajuan-no-hp", entitasId: noHp, sesudah: { nama: aju.nama } });
  await kirimWA(noHp, `Pengajuan No. HP Anda di IKP Pegawai WI belum bisa disetujui. Hubungi ${ADMIN} untuk keterangan.`);
  refresh();
  return berhasil(`Pengajuan ${aju.nama} ditolak.`);
}
