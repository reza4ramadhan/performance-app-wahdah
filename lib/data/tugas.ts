// Query tugas khusus untuk layar staf, pemberi tugas, dan dashboard.

import "server-only";
import { and, asc, count, desc, eq, gt, inArray, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb, schema as s } from "../db";
import { labelSisaTugas } from "../ikp/tenggat";
import type { FrekuensiTersimpan, StatusTugas } from "../ikp/tipe";
import type { Kantor } from "../waktu";

export type BarisTugas = {
  /** Id jadwal. */
  id: string;
  tugasId: string;
  judul: string;
  uraian: string | null;
  frekuensi: FrekuensiTersimpan;
  tenggat: Date;
  status: StatusTugas;
  persen: number;
  catatan: string | null;
  linkBukti: string | null;
  selesaiPada: Date | null;
  alasanTolak: string | null;
  periodeId: string;
  penugasanId: string;
  stafId: string;
  stafNama: string;
  kantor: Kantor;
  pemberiId: string;
  pemberiNama: string;
  /** Link bukti wajib saat menandai selesai. */
  linkWajib: boolean;
  /** Tugas rutin dari Set Tugas: id tugas dalam set dan nama setnya; null = delegasi. */
  setTugasItemId: string | null;
  setNama: string | null;
  /** Belum selesai dan tenggat sudah lewat. */
  lewat: boolean;
  /** Sisa waktu menuju tenggat, dihitung di server agar sama saat hidrasi. */
  sisa: { teks: string; nada: "netral" | "gold" | "flame" };
};

const pemberi = alias(s.pegawai, "pemberi");

export async function daftarTugas(where: SQL | undefined, batas = 300): Promise<BarisTugas[]> {
  const db = await getDb();
  const rows = await db
    .select({ j: s.tugasKhususJadwal, t: s.tugasKhusus, stafId: s.pegawai.id, stafNama: s.pegawai.nama, kantor: s.pegawai.kantor, pemberiNama: pemberi.nama, setNama: s.setTugas.nama })
    .from(s.tugasKhususJadwal)
    .innerJoin(s.tugasKhusus, eq(s.tugasKhusus.id, s.tugasKhususJadwal.tugasId))
    .leftJoin(s.setTugasItem, eq(s.setTugasItem.id, s.tugasKhusus.setTugasItemId))
    .leftJoin(s.setTugas, eq(s.setTugas.id, s.setTugasItem.setTugasId))
    .innerJoin(s.penugasan, eq(s.penugasan.id, s.tugasKhusus.penugasanId))
    .innerJoin(s.pegawai, eq(s.pegawai.id, s.penugasan.pegawaiId))
    .innerJoin(pemberi, eq(pemberi.id, s.tugasKhusus.dibuatOleh))
    .where(where)
    .orderBy(asc(s.tugasKhususJadwal.tenggat))
    .limit(batas);
  const kini = Date.now();
  return rows.map((r) => ({
    id: r.j.id,
    tugasId: r.t.id,
    judul: r.t.judul,
    uraian: r.t.uraian,
    frekuensi: r.t.frekuensi,
    tenggat: r.j.tenggat,
    status: r.j.status,
    persen: r.j.persen,
    catatan: r.j.catatan,
    linkBukti: r.j.linkBukti,
    selesaiPada: r.j.selesaiPada,
    alasanTolak: r.j.alasanTolak,
    periodeId: r.j.periodeId,
    penugasanId: r.t.penugasanId,
    stafId: r.stafId,
    stafNama: r.stafNama,
    kantor: r.kantor as Kantor,
    pemberiId: r.t.dibuatOleh,
    pemberiNama: r.pemberiNama,
    linkWajib: r.t.linkWajib,
    setTugasItemId: r.t.setTugasItemId,
    setNama: r.setNama,
    lewat: (r.j.status === "belum" || r.j.status === "dikerjakan" || r.j.status === "ditolak") && r.j.tenggat.getTime() < kini,
    sisa: labelSisaTugas(r.j.tenggat, r.kantor as Kantor, kini),
  }));
}

/** Jadwal milik penugasan tertentu, opsional dibatasi status. */
export const kondisiTugasPenugasan = (penugasanIds: string[], status?: StatusTugas[]) =>
  and(inArray(s.tugasKhusus.penugasanId, penugasanIds.length ? penugasanIds : ["-"]), status ? inArray(s.tugasKhususJadwal.status, status) : undefined);

/** Jadwal yang menunggu verifikasi pemberi tugas ini. */
/** `pemberiId`: satu id atau beberapa (pemberi tugas + koordinator yang diwakili; lib/akses.ts idKoordinator). */
export const kondisiTugasMenunggu = (pemberiId: string | readonly string[]) => and(inArray(s.tugasKhusus.dibuatOleh, [pemberiId].flat()), eq(s.tugasKhususJadwal.status, "diajukan"));

/**
 * Tugas yang belum selesai dengan tenggat setelah `setelah`, berapa pun jauhnya: satu baris per tugas
 * (jadwal terdekat) beserta jumlah jadwal sesudahnya. Supaya tugas yang baru disetujui untuk bulan depan tetap tampil.
 */
export async function tugasAkanDatang(penugasanIds: string[], setelah: Date) {
  const rows = await daftarTugas(and(kondisiTugasPenugasan(penugasanIds, ["belum", "dikerjakan", "ditolak"]), gt(s.tugasKhususJadwal.tenggat, setelah)), 1000);
  const hasil = new Map<string, { tugas: BarisTugas; sisa: number }>();
  for (const t of rows) {
    const ada = hasil.get(t.tugasId);
    if (ada) ada.sisa++;
    else hasil.set(t.tugasId, { tugas: t, sisa: 0 });
  }
  return [...hasil.values()];
}

/** Jumlah jadwal per status milik penugasan tertentu dalam satu periode. */
export async function ringkasTugas(penugasanIds: string[], periodeId: string): Promise<Record<StatusTugas, number>> {
  const db = await getDb();
  const rows = await db
    .select({ status: s.tugasKhususJadwal.status, n: count() })
    .from(s.tugasKhususJadwal)
    .innerJoin(s.tugasKhusus, eq(s.tugasKhusus.id, s.tugasKhususJadwal.tugasId))
    .where(and(kondisiTugasPenugasan(penugasanIds), eq(s.tugasKhususJadwal.periodeId, periodeId)))
    .groupBy(s.tugasKhususJadwal.status);
  const n = (st: StatusTugas) => rows.find((r) => r.status === st)?.n ?? 0;
  return { belum: n("belum"), dikerjakan: n("dikerjakan"), diajukan: n("diajukan"), disetujui: n("disetujui"), ditolak: n("ditolak") };
}

// ── Usulan tugas Staf Khusus ──────────────────────────────────────────────────

export type BarisUsulan = typeof s.usulanTugas.$inferSelect & { stafNama: string; unitNama: string; pemutusNama: string | null };

const pemutus = alias(s.pegawai, "pemutus");

/** Usulan terbaru lebih dulu. */
export async function daftarUsulan(where: SQL | undefined, batas = 200): Promise<BarisUsulan[]> {
  const db = await getDb();
  const rows = await db
    .select({ u: s.usulanTugas, stafNama: s.pegawai.nama, unitNama: s.unit.nama, pemutusNama: pemutus.nama })
    .from(s.usulanTugas)
    .innerJoin(s.penugasan, eq(s.penugasan.id, s.usulanTugas.penugasanId))
    .innerJoin(s.pegawai, eq(s.pegawai.id, s.penugasan.pegawaiId))
    .innerJoin(s.unit, eq(s.unit.id, s.penugasan.unitId))
    .leftJoin(pemutus, eq(pemutus.id, s.usulanTugas.diputusOleh))
    .where(where)
    .orderBy(desc(s.usulanTugas.dibuatPada), asc(s.usulanTugas.judul))
    .limit(batas);
  return rows.map((r) => ({ ...r.u, stafNama: r.stafNama, unitNama: r.unitNama, pemutusNama: r.pemutusNama }));
}

/** Usulan milik penugasan tertentu. */
export const kondisiUsulanPenugasan = (penugasanIds: string[], status?: ("diajukan" | "disetujui" | "ditolak")[]) =>
  and(inArray(s.usulanTugas.penugasanId, penugasanIds.length ? penugasanIds : ["-"]), status ? inArray(s.usulanTugas.status, status) : undefined);

/** Usulan staf yang menunggu keputusan atasan ini (butuh join penugasan, sudah ada di daftarUsulan). */
/** `koordinatorId`: satu id atau beberapa (koordinator + yang diwakili Wakil Koordinator; lib/akses.ts idKoordinator). */
export const kondisiUsulanMenunggu = (koordinatorId: string | readonly string[]) => and(inArray(s.penugasan.koordinatorId, [koordinatorId].flat()), eq(s.usulanTugas.status, "diajukan"));

/** Jumlah jadwal tugas yang diajukan selesai dan menunggu persetujuan pemberinya; `penugasanIds` membatasi ke staf tertentu. */
export async function jumlahTugasMenunggu(pemberiId: string | readonly string[], penugasanIds?: string[]) {
  const db = await getDb();
  const [r] = await db
    .select({ n: count() })
    .from(s.tugasKhususJadwal)
    .innerJoin(s.tugasKhusus, eq(s.tugasKhusus.id, s.tugasKhususJadwal.tugasId))
    .where(and(kondisiTugasMenunggu(pemberiId), penugasanIds && inArray(s.tugasKhusus.penugasanId, penugasanIds)));
  return r.n;
}

/** Jumlah usulan yang menunggu keputusan atasan ini; `penugasanIds` membatasi ke staf tertentu. */
export async function jumlahUsulanMenunggu(koordinatorId: string | readonly string[], penugasanIds?: string[]) {
  const db = await getDb();
  const [r] = await db
    .select({ n: count() })
    .from(s.usulanTugas)
    .innerJoin(s.penugasan, eq(s.penugasan.id, s.usulanTugas.penugasanId))
    .where(and(kondisiUsulanMenunggu(koordinatorId), penugasanIds && inArray(s.usulanTugas.penugasanId, penugasanIds)));
  return r.n;
}
