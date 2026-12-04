// Pengajuan No. HP oleh pegawai yang sudah punya akun tetapi No. HP-nya belum tercatat, sehingga
// tidak bisa masuk atau memakai lupa password via WhatsApp. NIP belum disosialisasikan ke pegawai,
// jadi pegawai cukup mengisi nama lengkap + No. HP. Alur:
//   1. Pegawai mengisi nama + No. HP → kode 6 digit dikirim ke nomor itu (membuktikan nomor miliknya).
//   2. Kode benar → pengajuan disimpan (per nomor) dan menunggu Admin.
//   3. Admin memilih pegawai yang sesuai (disarankan dari kecocokan nama) lalu menyetujui →
//      No. HP tercatat → pegawai bisa masuk / lupa password dengan No. HP itu.
// Persetujuan Admin wajib: tanpa itu siapa pun bisa menautkan nomornya ke akun orang lain lalu mereset password.
// Pengajuan disimpan di tabel `verification` (seperti kode reset) agar tidak perlu tabel baru.

import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, isNull, like } from "drizzle-orm";
import { schema as s, type Db } from "./db";

/** Pengajuan yang tidak diproses Admin dalam 14 hari dianggap batal. */
export const BERLAKU_PENGAJUAN_MS = 14 * 24 * 60 * 60_000;
const AWALAN = "daftar-hp:";
const idPengajuan = (noHp: string) => `${AWALAN}${noHp}`;

/** Subjek kode OTP di lib/reset-wa: kode terikat pada nomor yang didaftarkan. */
export const subjekKode = (noHp: string) => `daftar-hp:${noHp}`;

export type Pengajuan = { noHp: string; nama: string; diajukan: Date };
export type CalonPegawai = { id: string; nama: string };

/** Huruf kecil, tanpa tanda baca/diakritik/spasi ganda: "Muh.  Yusuf" → "muh yusuf". */
export const normalNama = (x: string) =>
  x
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Simpan (atau ganti) pengajuan untuk nomor ini. */
export async function simpanPengajuan(db: Db, noHp: string, nama: string) {
  await hapusPengajuan(db, noHp);
  await db.insert(s.verification).values({
    id: randomUUID(),
    identifier: idPengajuan(noHp),
    value: JSON.stringify({ nama }),
    expiresAt: new Date(Date.now() + BERLAKU_PENGAJUAN_MS),
  });
}

export async function hapusPengajuan(db: Db, noHp: string) {
  await db.delete(s.verification).where(eq(s.verification.identifier, idPengajuan(noHp)));
}

/** Pengajuan yang masih berlaku, yang paling lama lebih dulu (atau satu nomor saja). */
export async function daftarPengajuan(db: Db, noHp?: string): Promise<Pengajuan[]> {
  const baris = await db
    .select({ identifier: s.verification.identifier, value: s.verification.value, diajukan: s.verification.createdAt })
    .from(s.verification)
    .where(and(noHp ? eq(s.verification.identifier, idPengajuan(noHp)) : like(s.verification.identifier, `${AWALAN}%`), gt(s.verification.expiresAt, new Date())))
    .orderBy(asc(s.verification.createdAt));
  return baris.map((b) => ({ noHp: b.identifier.slice(AWALAN.length), nama: (JSON.parse(b.value) as { nama: string }).nama, diajukan: b.diajukan }));
}

/** Pegawai aktif yang punya akun tetapi belum punya No. HP: hanya mereka yang bisa ditautkan. */
export async function calonPegawai(db: Db): Promise<CalonPegawai[]> {
  return db
    .selectDistinct({ id: s.pegawai.id, nama: s.pegawai.nama })
    .from(s.pegawai)
    .innerJoin(s.user, eq(s.user.pegawaiId, s.pegawai.id))
    .where(and(eq(s.pegawai.aktif, true), isNull(s.pegawai.noHp)))
    .orderBy(asc(s.pegawai.nama));
}

/**
 * Tebakan pegawai untuk nama yang diketik: nama sama persis (setelah dinormalkan), atau satu-satunya
 * pegawai yang namanya memuat semua kata yang diketik. Null bila tidak ada / lebih dari satu.
 */
export function sarankanPegawai(nama: string, calon: readonly CalonPegawai[]): string | null {
  const n = normalNama(nama);
  if (!n) return null;
  const sama = calon.filter((c) => normalNama(c.nama) === n);
  if (sama.length === 1) return sama[0].id;
  const kata = n.split(" ");
  const memuat = calon.filter((c) => {
    const k = new Set(normalNama(c.nama).split(" "));
    return kata.every((x) => k.has(x));
  });
  return memuat.length === 1 ? memuat[0].id : null;
}
