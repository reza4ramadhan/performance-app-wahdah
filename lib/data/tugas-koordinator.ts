// Segmen Saya koordinator (penyederhanaan per peran, Des 2026): pekerjaan koordinator yang sudah tercatat di
// aplikasi tampil sebagai tugas, supaya segmen Saya tidak kosong. Setiap baris hilang sendiri setelah dikerjakan.
// Koordinator Administrasi (A–M) mendapat kartu Prioritas: input kegiatan SIMAKPRO, lalu konfirmasi rencana.

import "server-only";
import { and, count, eq, gte, inArray, isNull, lte, or } from "drizzle-orm";
import { idKoordinator } from "../akses";
import { getDb, schema as s } from "../db";
import { jendelaAkhirBulan } from "../jendela";
import { batasInputKegiatan, bulanWajibKegiatan, TANGGAL_INGAT_BULAN_DEPAN } from "../kegiatan-wajib";
import type { Sesi } from "../sesi";
import type { BarisTugasSaya } from "../tugas-saya";
import { isHariKerja, labelPeriode, periodeBerikut, periodeDari, rentangPeriode } from "../waktu";
import { jumlahAntrean } from "./antrean";
import { liburPerKantor } from "./ikp";
import { penugasanDinilai } from "./k3";
import { departemenTanpaPj, ringkasRencana, unitKoordinator } from "./tim-koordinator";
import { muatTimRutin, unitRutin } from "./tim-rutin";
import { jumlahTugasMenunggu } from "./tugas";
import { unitDalamBidang } from "./unit";

export type PrioritasKoordinator =
  /** Ada departemen yang belum punya kegiatan di bulan wajib (bulan ini; mulai tgl 25 juga bulan depan). */
  | { jenis: "input"; periode: string; kurang: number; total: number; batas: string; setelah: string | null }
  /** Semua departemen sudah punya kegiatan, tetapi rencana belum dikonfirmasi semuanya. */
  | { jenis: "konfirmasi"; periode: string; total: number; belum: number; batas: string };

const bulan = (periode: string) => labelPeriode(periode).split(" ")[0];

function tugas(kunci: string, judul: string, konteks: string, tenggat: string, href: string, rutin = false): BarisTugasSaya {
  return { id: `koordinator-${kunci}`, jenis: "koordinator", judul, konteks, rutin, unitId: "", unitNama: "", tenggat, jam: null, lewat: false, status: "buka", alasanTolak: null, pending: false, selesaiPada: null, href };
}

/**
 * Bulan wajib pertama yang masih punya departemen tanpa kegiatan. Departemen = SKUO di bawah unit koordinator;
 * unit tanpa SKUO dihitung sebagai satu departemen (kegiatannya tercatat di unit itu sendiri).
 */
async function kegiatanBelumDiinput(sesi: Sesi, today: string) {
  const unit = unitKoordinator(sesi).filter((u) => u.polaKerja !== "rutin");
  if (!unit.length) return null;
  const db = await getDb();
  const bulanWajib = bulanWajibKegiatan(today);
  const departemen = (
    await Promise.all(
      unit.map(async (u) => {
        const skuo = (await unitDalamBidang(db, u.unitId)).filter((x) => x !== u.unitId);
        return skuo.length ? skuo.map((x) => ({ unitId: u.unitId, skuoId: x as string | null })) : [{ unitId: u.unitId, skuoId: null }];
      }),
    )
  ).flat();
  const rows = await db
    .select({ unitId: s.kegiatan.unitId, skuoId: s.kegiatan.skuoId, tanggal: s.kegiatan.tanggal })
    .from(s.kegiatan)
    .where(
      and(
        inArray(
          s.kegiatan.unitId,
          unit.map((u) => u.unitId),
        ),
        gte(s.kegiatan.tanggal, rentangPeriode(bulanWajib[0]).awal),
        lte(s.kegiatan.tanggal, rentangPeriode(bulanWajib.at(-1)!).akhir),
        eq(s.kegiatan.belumDijadwalkan, false),
      ),
    );
  for (const periode of bulanWajib) {
    const ada = rows.filter((r) => periodeDari(r.tanggal) === periode);
    const kurang = departemen.filter((d) => !ada.some((r) => r.unitId === d.unitId && (d.skuoId === null || r.skuoId === d.skuoId))).length;
    if (kurang) return { periode, kurang, total: departemen.length, batas: batasInputKegiatan(periode) };
  }
  return null;
}

export async function muatTugasKoordinator(sesi: Sesi, today: string): Promise<{ baris: BarisTugasSaya[]; prioritas: PrioritasKoordinator | null }> {
  const db = await getDb();
  const rutin = unitRutin(sesi).length > 0;
  const libur = (await liburPerKantor(db))(sesi.kantor);
  const jendela = jendelaAkhirBulan(today, libur);
  const tim = sesi.tim.filter((b) => b.pegawaiId !== sesi.pegawaiId).map((b) => b.id);
  // Wakil Koordinator tidak mengisi K3 (kecuali ia juga koordinator penugasan lain).
  const penilai = !sesi.wakilDari?.size || sesi.binaan.some((b) => b.koordinatorId === sesi.pegawaiId);

  const [nItem, nTugas, input, rencana, tanpaPj, timRutin, [jurnal], k3, [k4], ujiPetik] = await Promise.all([
    jumlahAntrean(sesi),
    jumlahTugasMenunggu(idKoordinator(sesi)),
    rutin ? null : kegiatanBelumDiinput(sesi, today),
    rutin ? null : ringkasRencana(sesi),
    rutin ? 0 : departemenTanpaPj(sesi),
    rutin ? muatTimRutin(sesi) : null,
    db.select({ n: count() }).from(s.jurnal).where(and(eq(s.jurnal.pegawaiId, sesi.pegawaiId), eq(s.jurnal.tanggal, today))),
    jendela.periode && penilai ? k3BelumDinilai(sesi, jendela.periode) : 0,
    jendela.periode && tim.length
      ? db
          .select({ n: count() })
          .from(s.k4Pengajuan)
          .where(and(eq(s.k4Pengajuan.status, "diajukan"), or(inArray(s.k4Pengajuan.penugasanId, tim), and(isNull(s.k4Pengajuan.penugasanId), inArray(s.k4Pengajuan.diajukanOleh, [...new Set(sesi.tim.filter((b) => b.koordinatorId === sesi.pegawaiId && b.pegawaiId !== sesi.pegawaiId).map((b) => b.pegawaiId)), "-"])))))
      : [{ n: 0 }],
    jendela.periode && !rutin ? ujiPetikBelum(sesi, jendela.periode) : 0,
  ]);

  const baris: BarisTugasSaya[] = [];
  if (rutin) {
    const t = timRutin!;
    if (t.perluDiperiksa) baris.push(tugas("verifikasi", `Verifikasi ${t.perluDiperiksa} tugas staf`, "Setujui sekaligus yang tepat waktu", today, "/tim/verifikasi"));
    if (t.belumMulai) baris.push(tugas("belum-mulai", `Cek ${t.belumMulai} staf yang belum mulai`, "Tugas hari ini sudah jatuh tempo, belum ada yang selesai", today, "/?segmen=tim#staf"));
    if (t.usulan) baris.push(tugas("usulan", `Putuskan ${t.usulan} usulan tugas rutin`, "Masukkan ke Set Tugas, atau tolak", today, "/tim/usulan"));
    // Mulai tgl 25: susunan bulan depan berlanjut otomatis; pengingat hilang setelah koordinator menyimpan susunan bulan depan.
    if (Number(today.slice(8, 10)) >= TANGGAL_INGAT_BULAN_DEPAN && t.staf.length) {
      const depan = periodeBerikut(periodeDari(today));
      const [ada] = await db
        .select({ n: count() })
        .from(s.setTugasStaf)
        .where(and(inArray(s.setTugasStaf.penugasanId, t.staf.map((x) => x.penugasanId)), eq(s.setTugasStaf.berlakuMulai, rentangPeriode(depan).awal)));
      if (!ada.n) baris.push(tugas("susunan", `Periksa susunan tugas ${bulan(depan)}`, "Atur Tugas Staf · berlanjut otomatis bila tidak diubah", rentangPeriode(periodeDari(today)).akhir, "/tim/atur-tugas"));
    }
  } else {
    if (nItem) baris.push(tugas("verifikasi", `Verifikasi ${nItem} item staf`, "Item yang belum diperiksa belum dihitung ke skor staf", today, "/tim/verifikasi"));
    if (nTugas) baris.push(tugas("tugas-staf", `Periksa ${nTugas} tugas staf`, "Ditandai selesai, menunggu persetujuan", today, "/tim/verifikasi?jenis=Delegasi"));
    if (tanpaPj) baris.push(tugas("pj", `Tentukan PJ ${tanpaPj} departemen`, "Manage tim · checklist kegiatan butuh PJ", today, "/tim/plot"));
  }
  if (jendela.periode) {
    const kartu = `Kartu Penilaian ${labelPeriode(jendela.periode)}`;
    if (k3) baris.push(tugas("k3", `Nilai K3 ${k3} staf`, kartu, jendela.akhir, "/tim/k3"));
    if (k4.n) baris.push(tugas("k4", `Periksa ${k4.n} usulan K4`, kartu, jendela.akhir, "/tim/k4"));
    if (ujiPetik) baris.push(tugas("uji-petik", ujiPetik > 1 ? `Uji petik arsip ${ujiPetik} unit` : "Uji petik arsip", kartu, jendela.akhir, "/tim/uji-petik"));
  }
  if (!jurnal.n && isHariKerja(today, libur)) baris.push(tugas("jurnal", "Isi jurnal hari ini", "Jurnal kerja", today, "/jurnal", true));

  let prioritas: PrioritasKoordinator | null = null;
  if (input) prioritas = { jenis: "input", ...input, setelah: rencana?.belum ? `konfirmasi rencana ${bulan(rencana.periode)}` : null };
  else if (rencana?.belum) prioritas = { jenis: "konfirmasi", periode: rencana.periode, total: rencana.total, belum: rencana.belum, batas: rencana.batas };

  return { baris, prioritas };
}

/** Pegawai binaan yang penilaian K3-nya (sebagai penilai) belum dikirim untuk `periode` (sama dengan /tim/k3). */
async function k3BelumDinilai(sesi: Sesi, periode: string) {
  const db = await getDb();
  const tim = new Set(sesi.tim.map((b) => b.id));
  const pn = (await penugasanDinilai(db, periode)).filter((p) => p.penilaiId === sesi.pegawaiId && p.pegawaiId !== sesi.pegawaiId && tim.has(p.id));
  if (!pn.length) return 0;
  const dikirim = new Set(
    (await db.select({ pegawaiId: s.penilaianK3.pegawaiId, status: s.penilaianK3.status }).from(s.penilaianK3).where(and(eq(s.penilaianK3.periodeId, periode), eq(s.penilaianK3.penilaiId, sesi.pegawaiId))))
      .filter((n) => n.status === "dikirim")
      .map((n) => n.pegawaiId),
  );
  return new Set(pn.map((p) => p.pegawaiId).filter((id) => !dikirim.has(id))).size;
}

/** Unit administrasi saya yang belum diuji petik arsipnya untuk `periode` (sama dengan /tim/uji-petik). */
async function ujiPetikBelum(sesi: Sesi, periode: string) {
  const unit = unitKoordinator(sesi).filter((u) => u.polaKerja !== "rutin");
  if (!unit.length) return 0;
  const db = await getDb();
  const ada = await db.select({ unitId: s.ujiPetikArsip.unitId }).from(s.ujiPetikArsip).where(eq(s.ujiPetikArsip.periodeId, periode));
  return unit.filter((u) => !ada.some((r) => r.unitId === u.unitId)).length;
}
