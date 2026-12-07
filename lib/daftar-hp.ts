// Pengajuan No. HP oleh pegawai yang No. HP-nya belum tercatat (atau nomor lamanya tidak aktif), sehingga
// tidak bisa masuk atau memakai lupa password via WhatsApp. NIP belum disosialisasikan ke pegawai,
// jadi pegawai cukup mengisi nama lengkap + No. HP. Alur:
//   1. Pegawai mengisi nama + No. HP → kode 6 digit dikirim ke nomor itu (membuktikan nomor miliknya).
//   2. Kode benar → pengajuan disimpan (per nomor) dan menunggu Admin.
//   3. Admin memilih pegawai aktif yang sesuai (disarankan dari kecocokan nama) lalu menyetujui →
//      No. HP tercatat (menggantikan nomor lama bila ada; akun dibuat bila belum ada) →
//      pegawai membuat password lewat lupa password dengan No. HP itu.
// Persetujuan Admin wajib: tanpa itu siapa pun bisa menautkan nomornya ke akun orang lain lalu mereset password.
// Pengajuan disimpan di tabel `verification` (seperti kode reset) agar tidak perlu tabel baru.

import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, gt, like } from "drizzle-orm";
import { schema as s, type Db } from "./db";

/** Pengajuan yang tidak diproses Admin dalam 14 hari dianggap batal. */
export const BERLAKU_PENGAJUAN_MS = 14 * 24 * 60 * 60_000;
const AWALAN = "daftar-hp:";
const idPengajuan = (noHp: string) => `${AWALAN}${noHp}`;

/** Subjek kode OTP di lib/reset-wa: kode terikat pada nomor yang didaftarkan. */
export const subjekKode = (noHp: string) => `daftar-hp:${noHp}`;

export type Pengajuan = { noHp: string; nama: string; diajukan: Date };
export type CalonPegawai = { id: string; nama: string; keterangan?: string; adaHp?: boolean };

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

/**
 * Semua pegawai aktif yang bisa ditautkan. Yang belum punya akun dibuatkan akun saat disetujui; yang sudah
 * punya No. HP (mis. nomor lama yang tidak aktif) nomornya diganti. `keterangan` membantu Admin membedakan.
 */
export async function calonPegawai(db: Db): Promise<CalonPegawai[]> {
  const baris = await db
    .select({ id: s.pegawai.id, nama: s.pegawai.nama, nip: s.pegawai.nip, noHp: s.pegawai.noHp, akun: s.user.id })
    .from(s.pegawai)
    .leftJoin(s.user, eq(s.user.pegawaiId, s.pegawai.id))
    .where(eq(s.pegawai.aktif, true))
    .orderBy(asc(s.pegawai.nama));
  const per = new Map<string, CalonPegawai>();
  for (const b of baris) {
    if (per.has(b.id)) continue;
    const ket = [b.nip && `NIP ${b.nip}`, b.noHp ? `No. HP ${b.noHp} akan diganti` : null, !b.akun && "belum punya akun"].filter(Boolean).join(" · ");
    per.set(b.id, { id: b.id, nama: b.nama, keterangan: ket, adaHp: Boolean(b.noHp) });
  }
  return [...per.values()];
}

/**
 * Tebakan pegawai untuk nama yang diketik: nama sama persis (setelah dinormalkan), atau satu-satunya
 * pegawai yang namanya memuat semua kata yang diketik ("Usman" → "Usman DS"). Null bila tidak ada / lebih dari satu.
 */
export function sarankanPegawai(nama: string, semua: readonly CalonPegawai[]): string | null {
  // Utamakan pegawai yang belum punya No. HP; pegawai lain hanya bila tak ada yang cocok.
  const tanpaHp = semua.filter((c) => !c.adaHp);
  return sarankanDari(nama, tanpaHp) ?? (tanpaHp.length === semua.length ? null : sarankanDari(nama, semua));
}

function sarankanDari(nama: string, calon: readonly CalonPegawai[]): string | null {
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
