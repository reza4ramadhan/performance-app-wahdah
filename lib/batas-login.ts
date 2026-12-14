// Pembatas percobaan login (plan.md Bagian 10). Better Auth hanya membatasi permintaan HTTP ke
// handlernya, sedangkan login di sini lewat Server Action, jadi batasnya dicatat sendiri di tabel rate_limit.

import "server-only";
import { eq } from "drizzle-orm";
import { schema as s, type Db } from "./db";
import { hitung, naikkan } from "./penghitung";

const JENDELA_MS = 15 * 60_000;
export const MAKS_PER_AKUN = 5;
export const MAKS_PER_IP = 30;

export async function terkunci(db: Db, akun: string, ip: string) {
  const [a, b] = await Promise.all([hitung(db, `login:${akun}`, JENDELA_MS), hitung(db, `login-ip:${ip}`, JENDELA_MS)]);
  return a >= MAKS_PER_AKUN || b >= MAKS_PER_IP;
}

export async function catatGagal(db: Db, akun: string, ip: string) {
  await Promise.all([naikkan(db, `login:${akun}`, JENDELA_MS), naikkan(db, `login-ip:${ip}`, JENDELA_MS)]);
}

export async function bersihkan(db: Db, akun: string) {
  await db.delete(s.rateLimit).where(eq(s.rateLimit.key, `login:${akun}`));
}
