"use server";

// Set Tugas, Atur Tugas Staf, dan usulan tugas rutin (docs/rombak-v2/03 & 05). Perubahan berlaku mulai besok:
// generator hanya menulis ulang jadwal setelah hari ini (lib/data/set-tugas.ts).

import { and, eq, gt, inArray, lte } from "drizzle-orm";
import { refresh } from "next/cache";
import { z } from "zod";
import { galatDari, zJam } from "@/lib/skema";
import { koordinatorAtauWakil, pengelolaUnit, punya } from "@/lib/akses";
import { berhasil, gagal, type HasilAksi } from "@/lib/aksi";
import { catatAudit } from "@/lib/audit";
import { getDb, schema as s, type Db } from "@/lib/db";
import { kondisiPenugasanBerlaku } from "@/lib/data/kondisi";
import { pemakaiSet, regenerasiRutin } from "@/lib/data/set-tugas";
import { beritahu } from "@/lib/push";
import { batasTanggalTertentu, FREKUENSI_RUTIN, rentangPasang, setBerlaku } from "@/lib/set-tugas";
import { wajibSesi, type Sesi } from "@/lib/sesi";
import { hariIni, labelPeriode, labelTanggal, periodeDari } from "@/lib/waktu";

const jam = zJam();

async function setMilik(db: Db, sesi: Sesi, setId: string) {
  const [x] = await db.select().from(s.setTugas).where(eq(s.setTugas.id, setId));
  return x && pengelolaUnit(sesi, x.unitId) ? x : null;
}

/** Regenerasi untuk semua staf yang memakai set ini; perubahan berlaku besok. */
async function terbitkanUlang(db: Db, setId: string) {
  return regenerasiRutin(db, await pemakaiSet(db, setId));
}

// ── Set Tugas ─────────────────────────────────────────────────────────────────

export async function simpanSetTugas(id: string | null, unitId: string, nama: string): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  const n = nama.trim();
  if (n.length < 3) return gagal("Isi nama set tugas.", { nama: "Minimal 3 huruf." });
  const db = await getDb();
  if (id) {
    const x = await setMilik(db, sesi, id);
    if (!x) return gagal("Set tugas tidak ditemukan.");
    await db.update(s.setTugas).set({ nama: n }).where(eq(s.setTugas.id, id));
    await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "ubah", entitas: "set_tugas", entitasId: id, sebelum: { nama: x.nama }, sesudah: { nama: n } });
    refresh();
    return berhasil("Nama set tugas tersimpan.", id);
  }
  if (!pengelolaUnit(sesi, unitId)) return gagal("Hanya koordinator unit ini yang bisa membuat set tugas.");
  const [baru] = await db.insert(s.setTugas).values({ unitId, nama: n, dibuatOleh: sesi.pegawaiId }).returning();
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "buat", entitas: "set_tugas", entitasId: baru.id, sesudah: baru });
  refresh();
  return berhasil("Set tugas dibuat. Tambahkan tugasnya.", baru.id);
}

/** Duplikat: salin set beserta tugas aktifnya, tanpa pemakai. */
export async function duplikatSetTugas(id: string): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  const db = await getDb();
  const x = await setMilik(db, sesi, id);
  if (!x) return gagal("Set tugas tidak ditemukan.");
  const [baru] = await db.insert(s.setTugas).values({ unitId: x.unitId, nama: `${x.nama} (salinan)`, gantiHariJam: x.gantiHariJam, dibuatOleh: sesi.pegawaiId }).returning();
  const item = await db.select().from(s.setTugasItem).where(and(eq(s.setTugasItem.setTugasId, id), eq(s.setTugasItem.aktif, true)));
  if (item.length) await db.insert(s.setTugasItem).values(item.map((i) => ({ judul: i.judul, uraian: i.uraian, frekuensi: i.frekuensi, hari: i.hari, tanggalBulan: i.tanggalBulan, tanggalTertentu: i.tanggalTertentu, jamTenggat: i.jamTenggat, linkWajib: i.linkWajib, urutan: i.urutan, setTugasId: baru.id })));
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "duplikat", entitas: "set_tugas", entitasId: baru.id, sebelum: { dari: id } });
  refresh();
  return berhasil("Set tugas diduplikasi.", baru.id);
}

/** Aturan tugas lewat tengah malam: hanya Admin (docs/rombak-v2/05 Keputusan). */
export async function aturGantiHari(id: string, jamGanti: string | null): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  if (!punya(sesi, "admin")) return gagal("Hanya Admin yang mengatur tugas lewat tengah malam.");
  if (jamGanti && !jam.safeParse(jamGanti).success) return gagal("Format jam HH:MM.");
  const db = await getDb();
  const [x] = await db.select().from(s.setTugas).where(eq(s.setTugas.id, id));
  if (!x) return gagal("Set tugas tidak ditemukan.");
  await db.update(s.setTugas).set({ gantiHariJam: jamGanti || null }).where(eq(s.setTugas.id, id));
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "ganti-hari", entitas: "set_tugas", entitasId: id, sebelum: { gantiHariJam: x.gantiHariJam }, sesudah: { gantiHariJam: jamGanti } });
  await terbitkanUlang(db, id);
  refresh();
  return berhasil(jamGanti ? `Tugas sebelum pukul ${jamGanti} dijadwalkan pada hari berikutnya, mulai besok.` : "Semua tugas dijadwalkan pada hari yang sama, mulai besok.");
}

/** Isian jadwal tugas rutin (Set Tugas dan usulan staf). `tanggal` = daftar "YYYY-MM-DD" dipisah koma (frekuensi tertentu). */
const zJadwal = {
  frekuensi: z.enum(FREKUENSI_RUTIN, "Pilih frekuensi."),
  hari: z.coerce.number().int().min(0).max(6).optional(),
  tanggalBulan: z.coerce.number().int().min(1, "Pilih tanggal 1–31.").max(31, "Pilih tanggal 1–31.").optional(),
  tanggal: z.string().optional(),
  jamTenggat: jam,
};

type IsianJadwal = { frekuensi: (typeof FREKUENSI_RUTIN)[number]; hari?: number; tanggalBulan?: number; tanggal?: string };

/** Ubah isian jadwal menjadi kolom tabel, atau galat per kolom. Tanggal tertentu: besok sampai 12 bulan ke depan. */
function kolomJadwal(x: IsianJadwal, today: string): { ok: true; nilai: { frekuensi: IsianJadwal["frekuensi"]; hari: number | null; tanggalBulan: number | null; tanggalTertentu: string[] | null } } | { ok: false; galat: Record<string, string> } {
  const kosong = { hari: null, tanggalBulan: null, tanggalTertentu: null };
  switch (x.frekuensi) {
    case "harian":
      return { ok: true, nilai: { frekuensi: "harian", ...kosong } };
    case "pekanan":
      return x.hari === undefined ? { ok: false, galat: { hari: "Pilih hari." } } : { ok: true, nilai: { frekuensi: "pekanan", ...kosong, hari: x.hari } };
    case "bulanan":
      return x.tanggalBulan === undefined ? { ok: false, galat: { tanggalBulan: "Pilih tanggal." } } : { ok: true, nilai: { frekuensi: "bulanan", ...kosong, tanggalBulan: x.tanggalBulan } };
    case "tertentu": {
      const daftar = [...new Set((x.tanggal ?? "").split(",").map((t) => t.trim()).filter(Boolean))].sort();
      if (daftar.some((t) => !/^\d{4}-\d{2}-\d{2}$/.test(t))) return { ok: false, galat: { tanggal: "Format tanggal tidak dikenali." } };
      // Tanggal yang sudah lewat (mis. dari versi sebelumnya) tidak disimpan lagi.
      const depan = daftar.filter((t) => t > today);
      if (!depan.length) return { ok: false, galat: { tanggal: "Pilih minimal satu tanggal mulai besok." } };
      const batas = batasTanggalTertentu(today);
      if (depan.some((t) => t > batas)) return { ok: false, galat: { tanggal: `Tanggal paling jauh ${labelTanggal(batas, true)} (12 bulan ke depan).` } };
      return { ok: true, nilai: { frekuensi: "tertentu", ...kosong, tanggalTertentu: depan } };
    }
  }
}

const skemaItem = z.object({
  judul: z.string().trim().min(3, "Isi judul tugas.").max(200),
  uraian: z.string().trim().max(1000).optional(),
  ...zJadwal,
  linkWajib: z.literal("on").optional(),
});

/**
 * Tambah atau ubah satu tugas dalam set. Ubah = tugas lama dinonaktifkan dan versi baru dibuat, sehingga tugas hari
 * ini yang sudah terbit tidak berubah; mulai besok staf menerima versi baru.
 */
export async function simpanItemSet(setId: string, itemId: string | null, _: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  const p = skemaItem.safeParse(Object.fromEntries([...fd].filter(([, v]) => v !== "")));
  if (!p.success) return gagal("Periksa isian tugas.", galatDari(p.error));
  const db = await getDb();
  const x = await setMilik(db, sesi, setId);
  if (!x) return gagal("Set tugas tidak ditemukan.");
  const jd = kolomJadwal(p.data, hariIni(sesi.kantor));
  if (!jd.ok) return gagal("Periksa isian tugas.", jd.galat);
  const nilai = { setTugasId: setId, judul: p.data.judul, uraian: p.data.uraian || null, ...jd.nilai, jamTenggat: p.data.jamTenggat, linkWajib: p.data.linkWajib === "on" };
  let urutan = 0;
  let asalId: string | null = null;
  if (itemId) {
    const [lama] = await db.select().from(s.setTugasItem).where(and(eq(s.setTugasItem.id, itemId), eq(s.setTugasItem.setTugasId, setId)));
    if (!lama) return gagal("Tugas tidak ditemukan.");
    urutan = lama.urutan;
    asalId = lama.asalId ?? lama.id;
    await db.update(s.setTugasItem).set({ aktif: false }).where(eq(s.setTugasItem.id, itemId));
  } else {
    urutan = (await db.select({ id: s.setTugasItem.id }).from(s.setTugasItem).where(eq(s.setTugasItem.setTugasId, setId))).length;
  }
  const [baru] = await db.insert(s.setTugasItem).values({ ...nilai, urutan, asalId }).returning();
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: itemId ? "ubah" : "buat", entitas: "set_tugas_item", entitasId: baru.id, sebelum: itemId ? { id: itemId } : undefined, sesudah: baru });
  const n = (await pemakaiSet(db, setId)).length;
  await terbitkanUlang(db, setId);
  refresh();
  return berhasil(n ? `Tersimpan. Berlaku mulai besok untuk ${n} staf pemakai set ini.` : "Tugas tersimpan.");
}

export async function hapusItemSet(setId: string, itemId: string): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  const db = await getDb();
  if (!(await setMilik(db, sesi, setId))) return gagal("Set tugas tidak ditemukan.");
  await db.update(s.setTugasItem).set({ aktif: false }).where(and(eq(s.setTugasItem.id, itemId), eq(s.setTugasItem.setTugasId, setId)));
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "hapus", entitas: "set_tugas_item", entitasId: itemId });
  await terbitkanUlang(db, setId);
  refresh();
  return berhasil("Tugas dihapus dari set mulai besok. Riwayat tetap tersimpan.");
}

// ── Atur Tugas Staf ───────────────────────────────────────────────────────────

/**
 * Pasang set tugas (boleh lebih dari satu) untuk satu staf pada bulan ini atau bulan depan. Bulan berikutnya otomatis
 * berlanjut. Bulan ini: berlaku mulai besok (tugas hari ini yang sudah terbit tidak berubah). Daftar kosong = tanpa set.
 */
export async function aturSetStaf(penugasanId: string, setTugasIds: string[], bulan: "ini" | "depan"): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  const db = await getDb();
  const today = hariIni(sesi.kantor);
  const [pn] = await db.select().from(s.penugasan).where(and(eq(s.penugasan.id, penugasanId), kondisiPenugasanBerlaku(periodeDari(today))));
  if (!pn || pn.peranKerja !== "SK" || !koordinatorAtauWakil(sesi, pn.koordinatorId) || pn.pegawaiId === sesi.pegawaiId) return gagal("Hanya staf tugas rutin yang Anda koordinasikan.");
  const ids = [...new Set(setTugasIds)];
  const set = ids.length ? await db.select().from(s.setTugas).where(inArray(s.setTugas.id, ids)) : [];
  if (set.length !== ids.length || set.some((x) => x.unitId !== pn.unitId || !x.aktif)) return gagal("Set tugas bukan milik unit staf ini.");
  // Urutan tetap mengikuti nama set agar perbandingan "berubah" tidak bergantung urutan klik.
  const urut = set.sort((a, b) => a.nama.localeCompare(b.nama, "id")).map((x) => x.id);
  const { periode, mulai, akhir } = rentangPasang(bulan, today);
  const sebelum = setBerlaku(await db.select().from(s.setTugasStaf).where(eq(s.setTugasStaf.penugasanId, penugasanId)), mulai);
  const sama = sebelum.length === urut.length && sebelum.every((x) => urut.includes(x));
  await db.transaction(async (tx) => {
    // Rencana yang lebih lambat di bulan yang sama (mis. dari masa per pekan) tidak lagi berlaku: pilihan ini untuk sebulan penuh.
    await tx.delete(s.setTugasStaf).where(and(eq(s.setTugasStaf.penugasanId, penugasanId), gt(s.setTugasStaf.berlakuMulai, mulai), lte(s.setTugasStaf.berlakuMulai, akhir)));
    await tx.insert(s.setTugasStaf).values({ penugasanId, setTugasId: urut[0] ?? null, setTugasIds: urut, berlakuMulai: mulai, dibuatOleh: sesi.pegawaiId });
  });
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "atur", entitas: "set_tugas_staf", entitasId: penugasanId, sebelum: { setTugasIds: sebelum }, sesudah: { setTugasIds: urut, berlakuMulai: mulai } });
  await regenerasiRutin(db, [penugasanId]);
  // Staf yang dirotasi menerima notifikasi set tugas barunya (mockup KR-5).
  if (!sama) {
    const nama = urut.length ? set.map((x) => x.nama).join(", ") : "Tanpa set tugas";
    await beritahu([pn.pegawaiId], { title: "Set tugas Anda berubah", body: `${nama} mulai ${bulan === "ini" ? "besok" : labelTanggal(mulai, true)}.`, url: "/tugas/besok", tag: `set-${penugasanId}-${mulai}` }, sesi.pegawaiId);
  }
  refresh();
  return berhasil(bulan === "ini" ? "Tersimpan. Berlaku mulai besok." : `Tersimpan untuk ${labelPeriode(periode)}.`);
}

// ── Usulan tugas rutin ────────────────────────────────────────────────────────

const skemaUsulan = z.object({
  penugasanId: z.string().min(1),
  judul: z.string().trim().min(3, "Isi judul tugas.").max(200),
  setTugasId: z.string().min(1, "Pilih set tugas."),
  ...zJadwal,
  alasan: z.string().trim().min(5, "Tulis alasan singkat.").max(500),
});

/** Staf tugas rutin mengusulkan tugas ke set tugas unitnya. */
export async function ajukanUsulanRutin(_: HasilAksi | null, fd: FormData): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  const p = skemaUsulan.safeParse(Object.fromEntries([...fd].filter(([, v]) => v !== "")));
  if (!p.success) return gagal("Periksa isian usulan.", galatDari(p.error));
  const x = p.data;
  const pn = sesi.penugasan.find((q) => q.id === x.penugasanId && q.peranKerja === "SK");
  if (!pn) return gagal("Usulan tugas rutin hanya untuk staf tugas rutin.");
  if (!pn.koordinatorId || pn.koordinatorId === sesi.pegawaiId) return gagal("Unit ini belum punya koordinator. Hubungi Admin.");
  const db = await getDb();
  const [set] = await db.select().from(s.setTugas).where(eq(s.setTugas.id, x.setTugasId));
  if (!set || set.unitId !== pn.unitId) return gagal("Pilih set tugas di unit Anda.", { setTugasId: "Set tugas tidak ditemukan." });
  const today = hariIni(sesi.kantor);
  const jd = kolomJadwal(x, today);
  if (!jd.ok) return gagal("Periksa isian usulan.", jd.galat);
  const [u] = await db
    .insert(s.usulanTugas)
    .values({ penugasanId: pn.id, kelompok: crypto.randomUUID(), judul: x.judul, uraian: x.alasan, ...jd.nilai, tanggalMulai: today, tanggalAkhir: today, jamTenggat: x.jamTenggat, setTugasId: x.setTugasId })
    .returning();
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "ajukan", entitas: "usulan_tugas", entitasId: u.id, sesudah: u });
  refresh();
  return berhasil("Usulan terkirim ke koordinator.");
}

/**
 * Koordinator memutuskan usulan rutin. Setuju: tugas masuk ke set pilihan koordinator (boleh berbeda dari pilihan
 * staf) dan berlaku mulai besok untuk semua pemakai set itu. Tolak: alasan wajib.
 */
export async function putuskanUsulanRutin(usulanId: string, keputusan: "setuju" | "tolak", opsi: { setTugasId?: string; alasan?: string } = {}): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  const db = await getDb();
  const [r] = await db.select({ u: s.usulanTugas, pn: s.penugasan }).from(s.usulanTugas).innerJoin(s.penugasan, eq(s.penugasan.id, s.usulanTugas.penugasanId)).where(eq(s.usulanTugas.id, usulanId));
  if (!r || !koordinatorAtauWakil(sesi, r.pn.koordinatorId) || r.pn.pegawaiId === sesi.pegawaiId) return gagal("Usulan tidak ditemukan.");
  if (r.u.status !== "diajukan") return gagal("Usulan ini sudah diputuskan.");
  const putusan = { diputusOleh: sesi.pegawaiId, diputusPada: new Date() };
  if (keputusan === "tolak") {
    if (!opsi.alasan?.trim()) return gagal("Tulis alasan penolakan.", { alasan: "Alasan wajib diisi." });
    await db.update(s.usulanTugas).set({ ...putusan, status: "ditolak", alasanTolak: opsi.alasan.trim() }).where(eq(s.usulanTugas.id, usulanId));
    await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "tolak", entitas: "usulan_tugas", entitasId: usulanId, alasan: opsi.alasan.trim() });
    await beritahu([r.pn.pegawaiId], { title: "Usulan tugas ditolak", body: `${r.u.judul}: “${opsi.alasan.trim()}”`, url: "/tugas/usulan", tag: `usulan-${usulanId}` }, sesi.pegawaiId);
    refresh();
    return berhasil("Usulan ditolak.");
  }
  const setId = opsi.setTugasId || r.u.setTugasId;
  if (!setId) return gagal("Pilih set tugas tujuan.");
  const [set] = await db.select().from(s.setTugas).where(eq(s.setTugas.id, setId));
  if (!set || set.unitId !== r.pn.unitId) return gagal("Set tugas bukan milik unit ini.");
  const n = (await db.select({ id: s.setTugasItem.id }).from(s.setTugasItem).where(eq(s.setTugasItem.setTugasId, setId))).length;
  const [it] = await db
    .insert(s.setTugasItem)
    .values({ setTugasId: setId, judul: r.u.judul, frekuensi: r.u.frekuensi === "sekali" ? "harian" : r.u.frekuensi, hari: r.u.hari, tanggalBulan: r.u.tanggalBulan, tanggalTertentu: r.u.tanggalTertentu, jamTenggat: r.u.jamTenggat, urutan: n })
    .returning();
  await db.update(s.usulanTugas).set({ ...putusan, status: "disetujui", setTugasId: setId }).where(eq(s.usulanTugas.id, usulanId));
  await catatAudit(db, { aktorId: sesi.pegawaiId, aksi: "setujui", entitas: "usulan_tugas", entitasId: usulanId, sesudah: { setTugasId: setId, item: it.id } });
  const pemakai = await pemakaiSet(db, setId);
  await regenerasiRutin(db, pemakai);
  await beritahu([r.pn.pegawaiId], { title: "Usulan tugas disetujui", body: `${r.u.judul} masuk ke ${set.nama}, mulai besok.`, url: "/tugas/besok", tag: `usulan-${usulanId}` }, sesi.pegawaiId);
  refresh();
  return berhasil(`Disetujui dan masuk ke ${set.nama}. Berlaku mulai besok${pemakai.length ? ` untuk ${pemakai.length} staf` : ""}.`);
}
