// Data Access Layer sesi: satu-satunya tempat membaca siapa yang sedang login.
// Dipanggil di dalam <Suspense> (Cache Components) dan di awal setiap Server Action.

import "server-only";
import { and, eq, inArray, ne, or } from "drizzle-orm";
import { headers } from "next/headers";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { cache } from "react";
import { punya, type Aktor } from "./akses";
import { getAuth } from "./auth";
import { PERAN_SUPER_ADMIN } from "./auth-config";
import { getDb, schema as s } from "./db";
import { kondisiPenugasanBerlaku } from "./data/kondisi";
import { barisUnit } from "./data/referensi";
import { peranTertinggi } from "./amanah";
import type { PeranKerja, PeranSistem } from "./ikp/tipe";
import { bidangDari, polaBawaan, wakaDari, type PolaKerja } from "./unit";
import { hariIni, periodeBerikut, periodeDari, type Kantor } from "./waktu";

export type Sesi = Aktor & {
  userId: string;
  nama: string;
  kantor: Kantor;
  harusGantiPassword: boolean;
  /** Akun ini super admin (boleh "Masuk sebagai" pegawai lain). Selalu false di dalam sesi "Masuk sebagai". */
  superAdmin: boolean;
  /** Diisi bila sesi ini dibuka super admin lewat "Masuk sebagai": siapa super admin-nya. */
  menyamar: { userId: string; pegawaiId: string | null; nama: string } | null;
  /** Penugasan yang berlaku bulan ini. `bidangId`: bidang unit itu (SKUO → bidang induknya), null bila di luar bidang. */
  penugasan: { id: string; peranKerja: PeranKerja; unitId: string; unitNama: string; bidangId: string | null; koordinatorId: string | null; /** Pola kerja unit (rombak v2). */ polaKerja: PolaKerja | null }[];
  /**
   * Penugasan orang lain (atau milik sendiri bila rangkap) yang saya koordinasikan, wakili (Wakil Koordinator),
   * atau K3-nya saya nilai, berlaku bulan ini atau bulan lalu (verifikasi bulan lalu masih berjalan sampai hari kerja ke-5).
   */
  binaan: Binaan[];
  /**
   * Penugasan dengan peran tertinggi (rombak v2: Pindah Amanah dihapus). Set menu mengikuti peran ini;
   * tugas dari peran lebih rendah tetap tampil di daftar gabungan. Null bila belum punya penugasan.
   */
  amanah: Sesi["penugasan"][number] | null;
  /** Semua penugasan (daftar gabungan berlabel unit). Item, tugas, dan dashboard memakai ini. */
  amanahPn: Sesi["penugasan"];
  /** Semua binaan. Menu dan halaman tim memakai ini. */
  tim: Binaan[];
};

type Binaan = { id: string; pegawaiId: string; peranKerja: PeranKerja; unitId: string; koordinatorId: string | null };

/** Peran sistem dari penugasan: koordinator bila punya binaan, WaKa/Kepala Kantor dari peran kerja. */
export function peranTurunan(penugasan: readonly { peranKerja: PeranKerja }[], binaan: readonly unknown[]): PeranSistem[] {
  return [
    ...(binaan.length ? (["koordinator"] as const) : []),
    ...(penugasan.some((p) => p.peranKerja === "WAKA") ? (["waka"] as const) : []),
    ...(penugasan.some((p) => p.peranKerja === "KAKAN") ? (["kepala"] as const) : []),
  ];
}

export const bacaSesi = cache(async (): Promise<Sesi | null> => {
  // Baca header dulu: prerender berhenti di sini, jadi build tidak pernah menyentuh basis data.
  const h = await headers();
  // Partial Prefetching juga merender App Shell (prefetch) dengan header asli. Kueri basis data yang belum selesai
  // saat render itu berakhir dibatalkan, dan dengan driver HTTP Neon pembatalan itu tercatat sebagai galat Better
  // Auth. connection(): sesi dan semua kueri sesudahnya hanya berjalan untuk permintaan sungguhan, tidak di prerender
  // atau prefetch mana pun.
  await connection();
  const auth = await getAuth();
  const data = await auth.api.getSession({ headers: h });
  const pegawaiId = (data?.user as { pegawaiId?: string } | undefined)?.pegawaiId;
  if (!data || !pegawaiId) return null;

  const db = await getDb();
  const olehId = (data.session as { impersonatedBy?: string | null }).impersonatedBy ?? null;
  const [[pg], [oleh]] = await Promise.all([
    db.select().from(s.pegawai).where(eq(s.pegawai.id, pegawaiId)),
    olehId
      ? db.select({ pegawaiId: s.user.pegawaiId, nama: s.user.name }).from(s.user).where(eq(s.user.id, olehId))
      : Promise.resolve([]),
  ]);
  if (!pg || !pg.aktif) return null;
  const menyamar = olehId ? { userId: olehId, pegawaiId: oleh?.pegawaiId ?? null, nama: oleh?.nama ?? "Super admin" } : null;

  const kantor = pg.kantor as Kantor;
  const periode = periodeDari(hariIni(kantor));
  const [unit, wakilDari] = await Promise.all([
    barisUnit(),
    koordinatorYangDiwakili(pg.id, periode),
  ]);
  const bidang = bidangDari(unit);
  const unitWakaSaya = [...wakaDari(unit)].filter(([, w]) => w === pg.id).map(([u]) => u);
  const [peran, pn, semuaBinaan] = await Promise.all([
    db.select({ peran: s.peranSistem.peran }).from(s.peranSistem).where(eq(s.peranSistem.pegawaiId, pg.id)),
    db
      .select({ id: s.penugasan.id, peranKerja: s.penugasan.peranKerja, unitId: s.penugasan.unitId, unitNama: s.unit.nama, koordinatorId: s.penugasan.koordinatorId, polaUnit: s.unit.polaKerja, jenisUnit: s.unit.jenis })
      .from(s.penugasan)
      .innerJoin(s.unit, eq(s.unit.id, s.penugasan.unitId))
      .where(
        and(
          eq(s.penugasan.pegawaiId, pg.id),
          kondisiPenugasanBerlaku(periode),
        ),
      ),
    db
      .select({ id: s.penugasan.id, pegawaiId: s.penugasan.pegawaiId, peranKerja: s.penugasan.peranKerja, unitId: s.penugasan.unitId, koordinatorId: s.penugasan.koordinatorId })
      .from(s.penugasan)
      .innerJoin(s.pegawai, eq(s.pegawai.id, s.penugasan.pegawaiId))
      .where(
        and(
          eq(s.pegawai.aktif, true),
          kondisiPenugasanBerlaku(periodeBerikut(periode, -1), periode),
          or(
            eq(s.penugasan.koordinatorId, pg.id),
            // Wakil Koordinator: penugasan yang dikoordinasikan koordinator yang saya wakili (bukan milik saya).
            wakilDari.length ? and(inArray(s.penugasan.koordinatorId, wakilDari), ne(s.penugasan.pegawaiId, pg.id)) : undefined,
            // Rangkap jabatan: koordinator = dirinya sendiri, K3-nya dinilai WaKa unit tersebut.
            unitWakaSaya.length ? and(eq(s.penugasan.koordinatorId, s.penugasan.pegawaiId), ne(s.penugasan.pegawaiId, pg.id), inArray(s.penugasan.unitId, unitWakaSaya)) : undefined,
          ),
        ),
      ),
  ]);

  const penugasan = pn.map(({ polaUnit, jenisUnit, ...p }) => ({ ...p, bidangId: bidang.get(p.unitId) ?? null, polaKerja: polaUnit ?? polaBawaan(jenisUnit) }));

  return {
    userId: data.user.id,
    pegawaiId: pg.id,
    nama: pg.nama,
    kantor,
    // Super admin yang "Masuk sebagai" tidak dipaksa (dan tidak boleh) mengganti password pegawai.
    harusGantiPassword: !menyamar && Boolean((data.user as { harusGantiPassword?: boolean }).harusGantiPassword),
    superAdmin: !menyamar && (data.user as { role?: string | null }).role === PERAN_SUPER_ADMIN,
    menyamar,
    peran: new Set<PeranSistem>(["pegawai", ...peran.map((p) => p.peran), ...peranTurunan(pn, semuaBinaan)]),
    wakilDari: new Set(wakilDari),
    penugasan,
    binaan: semuaBinaan,
    amanah: peranTertinggi(penugasan),
    amanahPn: penugasan,
    tim: semuaBinaan,
  };

  /**
   * Wakil Koordinator: koordinator (penugasan KSBK bukan wakil) di unit tempat saya menjadi wakil, bulan ini.
   */
  async function koordinatorYangDiwakili(pegawaiId: string, p: string): Promise<string[]> {
    const unitWakil = await db
      .select({ unitId: s.penugasan.unitId })
      .from(s.penugasan)
      .where(and(eq(s.penugasan.pegawaiId, pegawaiId), eq(s.penugasan.wakil, true), kondisiPenugasanBerlaku(p)));
    if (!unitWakil.length) return [];
    const ko = await db
      .selectDistinct({ id: s.penugasan.pegawaiId })
      .from(s.penugasan)
      .where(and(inArray(s.penugasan.unitId, unitWakil.map((u) => u.unitId)), eq(s.penugasan.peranKerja, "KSBK"), eq(s.penugasan.wakil, false), ne(s.penugasan.pegawaiId, pegawaiId), kondisiPenugasanBerlaku(p)));
    return ko.map((k) => k.id);
  }
});

/** Wajib login (dan sudah mengganti password awal). */
export async function wajibSesi(): Promise<Sesi> {
  const sesi = await bacaSesi();
  if (!sesi) redirect("/masuk");
  if (sesi.harusGantiPassword) redirect("/ganti-password");
  return sesi;
}

/** Wajib salah satu peran sistem; selain itu kembali ke beranda. */
export async function wajibPeran(...peran: PeranSistem[]): Promise<Sesi> {
  const sesi = await wajibSesi();
  if (!punya(sesi, ...peran)) redirect("/?akses=ditolak");
  return sesi;
}
