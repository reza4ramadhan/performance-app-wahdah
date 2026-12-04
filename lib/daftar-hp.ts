// Pengajuan No. HP oleh pegawai yang sudah punya akun (login NIP) tetapi No. HP-nya belum tercatat,
// sehingga tidak bisa memakai lupa password via WhatsApp. Alur:
//   1. Pegawai mengisi NIP + No. HP → kode 6 digit dikirim ke nomor itu (membuktikan nomor miliknya).
//   2. Kode benar → pengajuan disimpan dan menunggu Admin.
//   3. Admin menyetujui → No. HP tercatat di data pegawai → pegawai bisa login/lupa password dengan No. HP.
// Persetujuan Admin wajib: tanpa itu siapa pun yang tahu NIP bisa menautkan nomornya lalu mereset password.
// Pengajuan disimpan di tabel `verification` (seperti kode reset) agar tidak perlu tabel baru.

import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, inArray, like } from "drizzle-orm";
import { schema as s, type Db } from "./db";

/** Pengajuan yang tidak diproses Admin dalam 14 hari dianggap batal. */
export const BERLAKU_PENGAJUAN_MS = 14 * 24 * 60 * 60_000;
const AWALAN = "daftar-hp:";
const idPengajuan = (pegawaiId: string) => `${AWALAN}${pegawaiId}`;

/** Subjek kode OTP di lib/reset-wa: kode terikat pada akun sekaligus nomor yang didaftarkan. */
export const subjekKode = (userId: string, noHp: string) => `daftar-hp:${userId}:${noHp}`;

export type Pengajuan = { pegawaiId: string; nama: string; nip: string | null; noHp: string; diajukan: Date };

/** Simpan (atau ganti) pengajuan No. HP pegawai ini. */
export async function simpanPengajuan(db: Db, pegawaiId: string, noHp: string) {
  await db.delete(s.verification).where(eq(s.verification.identifier, idPengajuan(pegawaiId)));
  await db.insert(s.verification).values({
    id: randomUUID(),
    identifier: idPengajuan(pegawaiId),
    value: JSON.stringify({ noHp }),
    expiresAt: new Date(Date.now() + BERLAKU_PENGAJUAN_MS),
  });
}

export async function hapusPengajuan(db: Db, pegawaiId: string) {
  await db.delete(s.verification).where(eq(s.verification.identifier, idPengajuan(pegawaiId)));
}

/** Pengajuan yang masih berlaku (pegawai aktif), yang paling lama lebih dulu. */
export async function daftarPengajuan(db: Db, pegawaiId?: string): Promise<Pengajuan[]> {
  const baris = await db
    .select({ identifier: s.verification.identifier, value: s.verification.value, diajukan: s.verification.createdAt })
    .from(s.verification)
    .where(and(pegawaiId ? eq(s.verification.identifier, idPengajuan(pegawaiId)) : like(s.verification.identifier, `${AWALAN}%`), gt(s.verification.expiresAt, new Date())))
    .orderBy(asc(s.verification.createdAt));
  const ids = baris.map((b) => b.identifier.slice(AWALAN.length));
  if (!ids.length) return [];
  const pegawai = await db
    .select({ id: s.pegawai.id, nama: s.pegawai.nama, nip: s.pegawai.nip })
    .from(s.pegawai)
    .where(and(inArray(s.pegawai.id, ids), eq(s.pegawai.aktif, true)));
  const per = new Map(pegawai.map((p) => [p.id, p]));
  return baris.flatMap((b, i) => {
    const p = per.get(ids[i]);
    if (!p) return [];
    const { noHp } = JSON.parse(b.value) as { noHp: string };
    return [{ pegawaiId: p.id, nama: p.nama, nip: p.nip, noHp, diajukan: b.diajukan }];
  });
}
