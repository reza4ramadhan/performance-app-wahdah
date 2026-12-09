// Jumlah antrean per menu untuk lencana navigasi. Setiap hitungan sama dengan isi halaman tujuannya.

import "server-only";
import { and, count, eq, inArray, isNull, lte, or } from "drizzle-orm";
import { getDb, schema as s } from "../db";
import type { Sesi } from "../sesi";
import { hariIni, keUtc, tambahHari } from "../waktu";
import { jumlahAntrean } from "./antrean";
import { ringkasRencana } from "./tim-koordinator";
import { jumlahTugasMenunggu, jumlahUsulanMenunggu, kondisiTugasPenugasan } from "./tugas";
import { idKoordinator, punya } from "../akses";
import { daftarPengajuan } from "../daftar-hp";
import { STATUS_ITEM_TERBUKA, KEGIATAN_BERJALAN } from "../ikp/tipe";

/**
 * Hanya menu yang ada di `hrefs` yang dihitung; hasilnya dikunci dengan href menu tersebut.
 * `cakupTim`: tugas & usulan staf dibatasi ke binaan sesi (halaman /tim/tugas sendiri menampilkan semuanya).
 */
export async function jumlahMengantre(sesi: Sesi, hrefs: ReadonlySet<string>, cakupTim = false): Promise<Record<string, number>> {
  const db = await getDb();
  const pnIds = sesi.amanahPn.map((p) => p.id);
  const pnTugas = sesi.amanahPn.filter((p) => p.peranKerja === "SBK" || p.peranKerja === "SK").map((p) => p.id);
  const hitung: Record<string, () => Promise<number>> = {
    // Item saya yang belum diajukan atau dikembalikan (filter "Aktif" di /item). Checklist kegiatan yang
    // ditunda/batal tidak dihitung, sama dengan daftar Tugas dan target K1 (itemKeluarTarget).
    "/item": async () => {
      if (!pnIds.length) return 0;
      const [r] = await db
        .select({ n: count() })
        .from(s.item)
        .leftJoin(s.kegiatan, eq(s.kegiatan.id, s.item.kegiatanId))
        .where(and(inArray(s.item.penugasanId, pnIds), inArray(s.item.status, [...STATUS_ITEM_TERBUKA]), or(isNull(s.kegiatan.status), inArray(s.kegiatan.status, [...KEGIATAN_BERJALAN]))));
      return r.n;
    },
    // Tugas khusus "Perlu dikerjakan" di /tugas: tenggat sampai sepekan ke depan, termasuk yang sudah lewat.
    "/tugas": async () => {
      if (!pnTugas.length) return 0;
      const cakrawala = keUtc(tambahHari(hariIni(sesi.kantor), 8), sesi.kantor);
      const [r] = await db
        .select({ n: count() })
        .from(s.tugasKhususJadwal)
        .innerJoin(s.tugasKhusus, eq(s.tugasKhusus.id, s.tugasKhususJadwal.tugasId))
        .where(and(kondisiTugasPenugasan(pnTugas, ["belum", "dikerjakan", "ditolak"]), lte(s.tugasKhususJadwal.tenggat, cakrawala)));
      return r.n;
    },
    "/verifikasi": () => jumlahAntrean(sesi),
    // Rencana kegiatan yang belum dikonfirmasi (bulan ini; mulai tgl 25 bulan depan).
    "/tim/kegiatan": async () => (await ringkasRencana(sesi))?.belum ?? 0,
    // Tugas staf yang diajukan selesai dan usulan Staf Khusus, keduanya menunggu keputusan saya.
    "/tim/tugas": async () => {
      const tim = cakupTim ? sesi.tim.map((b) => b.id) : undefined;
      if (tim && !tim.length) return 0;
      const n = await Promise.all([jumlahTugasMenunggu(idKoordinator(sesi), tim), jumlahUsulanMenunggu(idKoordinator(sesi), tim)]);
      return n[0] + n[1];
    },
    // Pengajuan No. HP yang menunggu persetujuan Admin.
    "/admin/no-hp": async () => (punya(sesi, "admin") ? (await daftarPengajuan(db)).length : 0),
  };
  const kunci = Object.keys(hitung).filter((h) => hrefs.has(h));
  const nilai = await Promise.all(kunci.map((h) => hitung[h]()));
  return Object.fromEntries(kunci.map((h, i) => [h, nilai[i]]));
}
