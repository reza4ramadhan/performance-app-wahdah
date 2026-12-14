// Menu per peran (plan.md Bagian 8). Dipakai navigasi bawah, sidebar desktop, dan hub Tim.

import type { Sesi } from "./sesi";

export type NamaIkonMenu =
  | "hari-ini" | "item" | "progres" | "tim" | "akun" | "jurnal" | "belajar" | "tugas" | "usulan" | "k4"
  | "verifikasi" | "kegiatan" | "catatan" | "k3" | "kantor" | "kalibrasi" | "rekap"
  | "absensi" | "pegawai" | "no-hp" | "unit" | "penugasan" | "indikator" | "libur" | "periode" | "aktivitas";

/** `lencana`: kunci antrean yang angkanya tampil di menu/tab ini bila berbeda dari `href` (mis. Beranda KSBK ← /verifikasi). */
export type ItemMenu = { href: string; label: string; ikon: NamaIkonMenu; lencana?: string };
export type GrupMenu = { judul: string; item: ItemMenu[] };
export type TabBawah = { href: string; label: string; ikon: NamaIkonMenu; lencana?: string };

/**
 * Koordinator (dan Wakil) unit — rombak v2: 4 tab sama dengan staf. Fungsi koordinator ada di segmen Tim pada tab
 * Tugas; sidebar desktop menampilkannya langsung. Angka antrean verifikasi tampil di tab Tugas.
 */
const UTAMA_KOORDINATOR: ItemMenu[] = [
  { href: "/", label: "Tugas", ikon: "tugas", lencana: "/verifikasi" },
  { href: "/jurnal", label: "Jurnal", ikon: "jurnal" },
  { href: "/progres", label: "Progres", ikon: "progres" },
  { href: "/akun", label: "Akun", ikon: "akun" },
];

/** Segmen Tim koordinator unit tugas rutin N–R (docs/rombak-v2/05). */
export const TIM_KOORDINATOR_RUTIN: ItemMenu[] = [
  { href: "/tim/verifikasi", label: "Verifikasi", ikon: "verifikasi", lencana: "/verifikasi" },
  { href: "/tim/set-tugas", label: "Set Tugas", ikon: "item" },
  { href: "/tim/atur-tugas", label: "Atur Tugas Staf", ikon: "kegiatan" },
  { href: "/tim/tugas", label: "Delegasi", ikon: "tugas" },
  { href: "/tim/usulan", label: "Usulan", ikon: "usulan" },
];

/** Segmen Tim (tab Tugas) koordinator unit administrasi A–M. */
export const TIM_KOORDINATOR: ItemMenu[] = [
  { href: "/tim/verifikasi", label: "Verifikasi", ikon: "verifikasi", lencana: "/verifikasi" },
  { href: "/tim/kegiatan", label: "Jadwal", ikon: "kegiatan" },
  { href: "/tim/tugas", label: "Delegasi", ikon: "tugas" },
  { href: "/tim/plot", label: "Manage tim", ikon: "tim" },
];

/**
 * Wakil Kepala Kantor (penyederhanaan per peran, Des 2026): 4 tab Kantor · Tim · Jurnal · Akun, tanpa Item dan
 * + Catat (IKP pimpinan hanya K2). Grup pertama = Kantor, jadi lencana halaman kantor jatuh ke tab Kantor ("/").
 */
const GRUP_WAKA: GrupMenu[] = [
  {
    judul: "Kantor",
    item: [
      { href: "/", label: "Kantor", ikon: "kantor" },
      { href: "/kantor/k4", label: "Penetapan K4", ikon: "k4" },
      { href: "/kantor/kalibrasi", label: "Kalibrasi K3", ikon: "kalibrasi" },
      { href: "/kantor/rekap", label: "Rekap IKP", ikon: "rekap" },
    ],
  },
  {
    judul: "Tim",
    item: [
      { href: "/tim", label: "Tim hari ini", ikon: "tim" },
      { href: "/tim/verifikasi", label: "Verifikasi", ikon: "verifikasi", lencana: "/verifikasi" },
      { href: "/tim/tugas", label: "Delegasi", ikon: "tugas" },
      { href: "/tim/k3", label: "Penilaian K3", ikon: "k3" },
      { href: "/tim/k4", label: "Periksa K4", ikon: "k4" },
      { href: "/tim/catatan", label: "Catatan perilaku", ikon: "catatan" },
      { href: "/tim/jurnal", label: "Jurnal koordinator", ikon: "jurnal" },
    ],
  },
  {
    judul: "Saya",
    item: [
      { href: "/jurnal", label: "Jurnal", ikon: "jurnal" },
      { href: "/jurnal?tab=belajar", label: "Pengembangan diri", ikon: "belajar" },
      { href: "/progres", label: "Progres", ikon: "progres" },
      { href: "/k4", label: "Inovasi K4", ikon: "k4" },
      { href: "/akun", label: "Akun", ikon: "akun" },
    ],
  },
];

const TAB_WAKA: TabBawah[] = [
  { href: "/", label: "Kantor", ikon: "kantor" },
  { href: "/tim", label: "Tim", ikon: "tim" },
  { href: "/jurnal", label: "Jurnal", ikon: "jurnal" },
  { href: "/akun", label: "Akun", ikon: "akun" },
];

/**
 * Menu kerja mengikuti peran tertinggi (Pindah Amanah dihapus); menu fungsi (Personalia, Keuangan, Admin) selalu tampil.
 * Admin juga memegang tugas Sekretariat lama dan kuasa sementara selama akun pimpinan, Personalia, dan Bendahara ditunda.
 */
export function menuUntuk(sesi: Pick<Sesi, "peran" | "amanah" | "tim">) {
  const p = sesi.peran;
  const ada = (...x: Parameters<typeof p.has>[0][]) => x.some((r) => p.has(r));
  const kerja = sesi.amanah?.peranKerja;
  const tugas = kerja === "SBK" || kerja === "SK";
  // Staf Khusus tidak punya indikator item; K1-nya dari tugas khusus.
  const sk = kerja === "SK";
  const ksbk = kerja === "KSBK";
  const pimpin = kerja === "WAKA" || kerja === "KAKAN";
  const adaTim = sesi.tim.length > 0;
  const waka = kerja === "WAKA";

  // Rombak v2: staf (Administrasi & Tugas Rutin) memakai 4 tab yang sama: Tugas · Jurnal · Progres · Akun.
  const staf = tugas && !ksbk;
  const saya: GrupMenu = staf
    ? {
        judul: "Saya",
        item: [
          { href: "/", label: "Tugas", ikon: "tugas" },
          ...(sk ? [{ href: "/tugas/usulan", label: "Usulan tugas", ikon: "usulan" as const }] : []),
          { href: "/jurnal", label: "Jurnal", ikon: "jurnal" },
          { href: "/progres", label: "Progres", ikon: "progres" },
          { href: "/akun", label: "Akun", ikon: "akun" },
        ],
      }
    : {
        judul: "Saya",
        item: [
          { href: "/", label: "Hari Ini", ikon: "hari-ini" },
          { href: "/item", label: "Item", ikon: "item" },
          { href: "/jurnal", label: "Jurnal", ikon: "jurnal" },
          { href: "/jurnal?tab=belajar", label: "Pengembangan diri", ikon: "belajar" },
          { href: "/progres", label: "Progres", ikon: "progres" },
          { href: "/k4", label: "Inovasi K4", ikon: "k4" },
        ],
      };
  // Koordinator: Utama (4 tab) lalu Tim (segmen Tim). WaKa: Kantor, Tim, Saya (GRUP_WAKA).
  const grup: GrupMenu[] = waka
    ? [...GRUP_WAKA]
    : ksbk
      ? [
          { judul: "Utama", item: UTAMA_KOORDINATOR },
          { judul: "Tim", item: sesi.amanah?.polaKerja === "rutin" ? TIM_KOORDINATOR_RUTIN : TIM_KOORDINATOR },
        ]
      : [saya];

  const lama = !ksbk && !waka;
  if (lama && adaTim) {
    grup.push({
      judul: "Tim",
      item: [
        { href: "/tim", label: "Tim hari ini", ikon: "tim" },
        { href: "/verifikasi", label: "Verifikasi", ikon: "verifikasi" },
        { href: "/tim/catatan", label: "Catatan perilaku", ikon: "catatan" },
        { href: "/tim/k3", label: "Penilaian K3", ikon: "k3" },
        ...(sesi.tim.some((b) => b.peranKerja === "SBK" || b.peranKerja === "SK") ? [{ href: "/tim/tugas", label: "Tugas khusus staf", ikon: "tugas" as const }] : []),
        { href: "/tim/jurnal", label: "Jurnal staf", ikon: "jurnal" },
        { href: "/tim/k4", label: "Periksa K4", ikon: "k4" },
      ],
    });
  } else if (lama && ada("keuangan")) {
    grup.push({ judul: "Verifikasi", item: [{ href: "/verifikasi", label: "Verifikasi", ikon: "verifikasi" }] });
  }

  // Menu Kantor hanya untuk pimpinan (akun WaKa/Kepala Kantor ditunda); rekap kantor untuk Admin ada di grup Admin.
  if (pimpin && !waka) {
    grup.push({
      judul: "Kantor",
      item: [
        { href: "/kantor", label: "Dashboard kantor", ikon: "kantor" },
        { href: "/kantor/kalibrasi", label: "Kalibrasi K3", ikon: "kalibrasi" },
        { href: "/kantor/k4", label: "Penetapan K4", ikon: "k4" },
        { href: "/kantor/rekap", label: "Rekap IKP", ikon: "rekap" },
        ...(!adaTim ? [{ href: "/tim/jurnal", label: "Jurnal pegawai", ikon: "jurnal" as const }] : []),
      ],
    });
  }

  if (ada("personalia") && !ada("admin")) grup.push({ judul: "Personalia", item: [{ href: "/absensi", label: "Unggah absensi", ikon: "absensi" }] });

  if (ada("admin")) {
    grup.push({
      judul: "Admin",
      item: [
        { href: "/admin/pegawai", label: "Pegawai & akun", ikon: "pegawai" },
        { href: "/admin/no-hp", label: "Pengajuan No. HP", ikon: "no-hp" },
        { href: "/admin/aktivitas", label: "Aktivitas K1", ikon: "aktivitas" },
        { href: "/admin/unit", label: "Unit", ikon: "unit" },
        { href: "/admin/penugasan", label: "Penugasan", ikon: "penugasan" },
        { href: "/admin/indikator", label: "Indikator", ikon: "indikator" },
        { href: "/admin/libur", label: "Hari libur", ikon: "libur" },
        { href: "/admin/periode", label: "Periode", ikon: "periode" },
        { href: "/admin/rencana", label: "Impor rencana", ikon: "kegiatan" },
        // Kuasa sementara (Sekretariat dilebur; Personalia & pimpinan ditunda).
        { href: "/kantor/rekap", label: "Rekap IKP", ikon: "rekap" },
        { href: "/absensi", label: "Unggah absensi", ikon: "absensi" },
        { href: "/kantor/k4", label: "Penetapan K4", ikon: "k4" },
        { href: "/kantor", label: "Dashboard kantor", ikon: "kantor" },
      ],
    });
  }

  /** Punya peran selain pegawai biasa: hub Tim/Kelola tersedia. */
  const kelola = grup.length > 1;
  const labelKelola = adaTim || ksbk || pimpin ? "Tim" : "Kelola";
  /**
   * Navigasi bawah ponsel. WaKa: Kantor · Tim · Jurnal · Akun. KSBK: menu utama koordinator, tanpa tombol + Catat. Staf (SBK/SK): Tugas · Jurnal ·
   * Progres · Akun. Lainnya (pimpinan, fungsi): Item, + Catat di tengah, dan tab Tim/Kelola bila punya peran
   * selain pegawai biasa.
   */
  const tabBawah: TabBawah[] = waka
    ? TAB_WAKA
    : ksbk
    ? UTAMA_KOORDINATOR
    : staf
      ? [
          { href: "/", label: "Tugas", ikon: "tugas" },
          { href: "/jurnal", label: "Jurnal", ikon: "jurnal" },
          { href: "/progres", label: "Progres", ikon: "progres" },
          { href: "/akun", label: "Akun", ikon: "akun" },
        ]
      : [
        { href: "/", label: "Hari Ini", ikon: "hari-ini" },
        { href: "/item", label: "Item", ikon: "item" },
        { href: "/progres", label: "Progres", ikon: "progres" },
        ...(kelola ? [{ href: "/tim", label: labelKelola, ikon: "tim" as const }] : []),
        { href: "/akun", label: "Akun", ikon: "akun" },
      ];
  // Staf: + Catat berupa tombol melayang di tab Tugas (bukan di tengah navigasi).
  return { grup, kelola, labelKelola, tabBawah, catat: !ksbk && !staf && !waka };
}

/** Semua href menu dan tab (termasuk kunci `lencana`): dasar untuk menghitung lencana antrean. */
export const hrefMenu = (grup: GrupMenu[], tab: TabBawah[]) =>
  new Set([...grup.flatMap((g) => g.item.flatMap((m) => [m.href, m.lencana ?? m.href])), ...tab.flatMap((t) => [t.href, t.lencana ?? t.href])]);

/**
 * Lencana menu → lencana tab ponsel. Kunci `lencana` sebuah tab tampil di tab itu; menu yang punya tab sendiri tampil di tab itu; menu grup "Saya" tanpa tab
 * (mis. Tugas khusus milik SBK, Item milik KSBK) masuk Hari Ini; menu lain masuk hub Tim/Kelola.
 */
export function lencanaTab(tab: TabBawah[], grup: GrupMenu[], jumlah: Record<string, number>) {
  const ada = new Set(tab.map((t) => t.href));
  const kunci = new Map(tab.map((t) => [t.lencana ?? t.href, t.href]));
  const saya = new Set(grup[0]?.item.map((m) => m.href));
  const hasil: Record<string, number> = {};
  for (const [href, n] of Object.entries(jumlah)) {
    const ke = kunci.get(href) ?? (ada.has(href) ? href : saya.has(href) || !ada.has("/tim") ? "/" : "/tim");
    hasil[ke] = (hasil[ke] ?? 0) + n;
  }
  return hasil;
}
