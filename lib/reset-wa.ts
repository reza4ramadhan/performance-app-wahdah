// Kode verifikasi lewat WhatsApp (lupa password, juga pendaftaran No. HP di lib/daftar-hp.ts:
// "userId" di sini adalah subjek kode, mis. `daftar-hp:<userId>:<noHp>`). Kode disimpan sebagai HMAC di tabel `verification`
// (milik Better Auth), batas pengiriman dicatat di tabel `rate_limit` seperti lib/batas-login.ts.

import "server-only";
import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { schema as s, type Db } from "./db";
import { hitung as hitung_, naikkan as naikkan_ } from "./penghitung";

export const BERLAKU_MS = 5 * 60_000;
export const MAKS_SALAH = 5;
export const JEDA_KIRIM_MS = 30_000;
const JENDELA_MS = 60 * 60_000;
export const MAKS_KIRIM_PER_AKUN = 3;
export const MAKS_KIRIM_PER_IP = 20;

/**
 * IP peminta (untuk batas per IP saat login, lupa password, daftar No. HP).
 * Yang dipercaya: `x-vercel-forwarded-for`, diisi Vercel sendiri dan tetap benar walau ada proxy lain di depan Vercel.
 * `x-forwarded-for` hanya cadangan untuk lokal dan pengujian: di luar Vercel isinya bisa dipalsukan klien.
 */
export async function ipPeminta() {
  const h = await headers();
  const ip = h.get("x-vercel-forwarded-for") ?? h.get("x-forwarded-for");
  return ip?.split(",")[0]?.trim() || "lokal";
}

/** Kunci HMAC kode WA. Tanpa BETTER_AUTH_SECRET di produksi, kode bisa dipalsukan, jadi gagal saja. */
function rahasia() {
  const r = process.env.BETTER_AUTH_SECRET;
  if (r) return r;
  if (process.env.NODE_ENV === "production") throw new Error("BETTER_AUTH_SECRET belum diatur.");
  return "ikp-dev";
}

const idKode = (userId: string) => `reset-wa:${userId}`;
const hash = (userId: string, kode: string) => createHmac("sha256", rahasia()).update(`${userId}:${kode}`).digest("hex");

const hitung = (db: Db, key: string) => hitung_(db, key, JENDELA_MS);
const naikkan = (db: Db, key: string) => naikkan_(db, key, JENDELA_MS);

/** IP ini sudah melewati batas (kode terkirim + pencarian nomor tak terdaftar) dalam 1 jam? */
export const ipTerbatas = async (db: Db, ip: string) => (await hitung(db, `reset-wa-ip:${ip}`)) >= MAKS_KIRIM_PER_IP;

/** Catat percobaan dari IP ini (dipakai saat NIP/No. HP tidak terdaftar). */
export const catatIp = (db: Db, ip: string) => naikkan(db, `reset-wa-ip:${ip}`);

/** Boleh mengirim kode? Membatasi per akun & per IP dalam 1 jam, plus jeda antar-kirim. */
export async function bolehKirim(db: Db, userId: string, ip: string) {
  const [a, b] = await Promise.all([hitung(db, `reset-wa-akun:${userId}`), hitung(db, `reset-wa-ip:${ip}`)]);
  if (a >= MAKS_KIRIM_PER_AKUN || b >= MAKS_KIRIM_PER_IP) return false;
  const [lama] = await db.select({ dibuat: s.verification.createdAt }).from(s.verification).where(eq(s.verification.identifier, idKode(userId)));
  return !lama || Date.now() - lama.dibuat.getTime() >= JEDA_KIRIM_MS;
}

export async function catatKirim(db: Db, userId: string, ip: string) {
  await naikkan(db, `reset-wa-akun:${userId}`);
  await naikkan(db, `reset-wa-ip:${ip}`);
}

/** Buat kode 6 digit baru (menggantikan kode lama akun ini) dan kembalikan teksnya. */
export async function buatKode(db: Db, userId: string): Promise<string> {
  const kode = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.delete(s.verification).where(eq(s.verification.identifier, idKode(userId)));
  await db.insert(s.verification).values({
    id: randomUUID(),
    identifier: idKode(userId),
    value: JSON.stringify({ h: hash(userId, kode), salah: 0 }),
    expiresAt: new Date(Date.now() + BERLAKU_MS),
  });
  return kode;
}

export async function hapusKode(db: Db, userId: string) {
  await db.delete(s.verification).where(eq(s.verification.identifier, idKode(userId)));
}

/** Periksa kode. Salah menambah hitungan; setelah MAKS_SALAH kali kode dibuang. Kode benar dihapus (sekali pakai). */
export async function periksaKode(db: Db, userId: string, kode: string): Promise<"benar" | "salah" | "kedaluwarsa"> {
  const [r] = await db.select().from(s.verification).where(eq(s.verification.identifier, idKode(userId)));
  if (!r || r.expiresAt.getTime() < Date.now()) {
    if (r) await hapusKode(db, userId);
    return "kedaluwarsa";
  }
  const v = JSON.parse(r.value) as { h: string; salah: number };
  const a = Buffer.from(v.h, "hex");
  const b = Buffer.from(hash(userId, kode), "hex");
  if (a.length === b.length && timingSafeEqual(a, b)) {
    await hapusKode(db, userId);
    return "benar";
  }
  if (v.salah + 1 >= MAKS_SALAH) {
    await hapusKode(db, userId);
    return "kedaluwarsa";
  }
  await db.update(s.verification).set({ value: JSON.stringify({ ...v, salah: v.salah + 1 }), updatedAt: new Date() }).where(eq(s.verification.id, r.id));
  return "salah";
}
