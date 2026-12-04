"use server";

// Lupa password: kode 6 digit dikirim ke WhatsApp No. HP pegawai, lalu pegawai membuat password baru.
// NIP/No. HP yang tidak terdaftar ditolak di langkah 1; percobaan itu dihitung per IP agar daftar
// nomor tidak bisa ditebak secara massal.

import { and, eq, or } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { berhasil, gagal, type HasilAksi } from "@/lib/aksi";
import { catatAudit } from "@/lib/audit";
import { setelPassword } from "@/lib/auth";
import { bersihkan as bersihkanBatasLogin } from "@/lib/batas-login";
import { getDb, schema as s, type Db } from "@/lib/db";
import { nomor } from "@/lib/nomor";
import { BERLAKU_MS, bolehKirim, buatKode, catatIp, catatKirim, hapusKode, ipTerbatas, periksaKode } from "@/lib/reset-wa";
import { kirimWA } from "@/lib/wa";

/** 081234567890 → 0812•••••890 */
const samarkan = (hp: string) => `${hp.slice(0, 4)}${"•".repeat(Math.max(hp.length - 7, 3))}${hp.slice(-3)}`;

async function cariAkun(db: Db, identitas: string) {
  const [a] = await db
    .select({ userId: s.user.id, pegawaiId: s.pegawai.id, noHp: s.pegawai.noHp })
    .from(s.pegawai)
    .innerJoin(s.user, eq(s.user.pegawaiId, s.pegawai.id))
    .where(and(eq(s.pegawai.aktif, true), or(eq(s.pegawai.nip, identitas), eq(s.pegawai.noHp, identitas), eq(s.user.username, identitas))));
  return a ?? null;
}

const bacaIdentitas = (fd: FormData) => nomor(String(fd.get("identitas") ?? "")).toLowerCase();

async function ipPeminta() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "lokal";
}

/** Langkah 1: kirim kode ke WhatsApp. */
export async function mintaKodeReset(_: HasilAksi | null, fd: FormData): Promise<HasilAksi | null> {
  const identitas = bacaIdentitas(fd);
  if (!identitas) return gagal("Isi NIP atau No. HP.");
  const db = await getDb();
  const ip = await ipPeminta();
  if (await ipTerbatas(db, ip)) return gagal("Terlalu banyak percobaan. Coba lagi dalam 1 jam.");
  const akun = await cariAkun(db, identitas);
  if (!akun) {
    await catatIp(db, ip);
    return gagal("NIP atau No. HP tidak terdaftar. Periksa kembali, atau hubungi Admin.");
  }
  if (!akun.noHp) return gagal("No. HP Anda belum tercatat di data pegawai. Hubungi Admin Data, Digitalisasi & Monev.");
  if (!(await bolehKirim(db, akun.userId, ip))) return gagal("Terlalu sering meminta kode. Tunggu sebentar lalu coba lagi.");

  const kode = await buatKode(db, akun.userId);
  const menit = BERLAKU_MS / 60_000;
  const terkirim = await kirimWA(
    akun.noHp,
    `Kode reset password IKP Pegawai WI: *${kode}*\n\nBerlaku ${menit} menit. Jangan berikan kode ini kepada siapa pun, termasuk Admin.\nAbaikan pesan ini jika Anda tidak meminta reset password.`,
  );
  if (!terkirim) {
    await hapusKode(db, akun.userId);
    return gagal("Kode tidak bisa dikirim lewat WhatsApp saat ini. Coba beberapa menit lagi, atau hubungi Admin.");
  }
  await catatKirim(db, akun.userId, ip);
  return berhasil(`Kode 6 digit dikirim ke WhatsApp ${samarkan(akun.noHp)}.`);
}

const skemaReset = z
  .object({
    identitas: z.string().min(1),
    kode: z.string().trim().regex(/^\d{6}$/, "Kode terdiri dari 6 angka."),
    baru: z.string().min(8, "Password baru minimal 8 karakter.").max(128),
    ulang: z.string(),
  })
  .refine((x) => x.baru === x.ulang, { path: ["ulang"], message: "Ulangi password baru dengan sama persis." });

/** Langkah 2: periksa kode lalu simpan password baru. Berhasil → /masuk?diganti=1. */
export async function resetDenganKode(_: HasilAksi | null, fd: FormData): Promise<HasilAksi | null> {
  const p = skemaReset.safeParse({ ...Object.fromEntries(fd), identitas: bacaIdentitas(fd) });
  if (!p.success) return gagal("Periksa kembali isian.", Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])));
  const db = await getDb();
  const akun = await cariAkun(db, p.data.identitas);
  const hasil = akun ? await periksaKode(db, akun.userId, p.data.kode) : "kedaluwarsa";
  if (hasil === "salah") return gagal("Kode salah.", { kode: "Kode salah." });
  if (hasil === "kedaluwarsa" || !akun) {
    return gagal("Kode sudah tidak berlaku. Minta kode baru.", { kode: "Kode sudah tidak berlaku. Minta kode baru." });
  }

  await setelPassword(akun.userId, p.data.baru);
  await bersihkanBatasLogin(db, p.data.identitas);
  await catatAudit(db, { aktorId: akun.pegawaiId, aksi: "reset-password-wa", entitas: "akun", entitasId: akun.userId });
  redirect("/masuk?diganti=1");
}
