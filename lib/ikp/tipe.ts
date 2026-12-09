// Kosakata domain IKP (plan.md Bagian 3, 4, 7).

export const PERAN_KERJA = ["SBK", "KSBK", "KU", "SK", "KAKAN", "WAKA"] as const;
export type PeranKerja = (typeof PERAN_KERJA)[number];

export const LABEL_PERAN_KERJA: Record<PeranKerja, string> = {
  SBK: "Staf Bidang Kerja",
  KSBK: "Koordinator Staf Bidang Kerja",
  KU: "Kepala Unit Pendukung",
  SK: "Staf Khusus",
  KAKAN: "Kepala Kantor",
  WAKA: "Wakil Kepala Kantor",
};

export const PERAN_SISTEM = ["pegawai", "koordinator", "waka", "kepala", "personalia", "keuangan", "admin"] as const;
export type PeranSistem = (typeof PERAN_SISTEM)[number];

export const LABEL_PERAN_SISTEM: Record<PeranSistem, string> = {
  pegawai: "Pegawai",
  koordinator: "Koordinator",
  waka: "Wakil Kepala Kantor",
  kepala: "Kepala Kantor",
  personalia: "Personalia",
  keuangan: "Keuangan",
  admin: "Admin",
};

export const STATUS_KEPEGAWAIAN = ["Mutafarrigh", "Muta'awin", "Kontrak"] as const;

/** Pilihan form data pegawai. */
export const OPSI_STATUS_KEPEGAWAIAN = STATUS_KEPEGAWAIAN.map((x) => ({ id: x, nama: x }));
export const OPSI_KANTOR = [
  { id: "makassar", nama: "Makassar (WITA)" },
  { id: "jakarta", nama: "Jakarta (WIB)" },
];

/**
 * Peran fungsi yang dicentang Admin. Koordinator, WaKa, dan Kepala Kantor diturunkan dari penugasan (lib/sesi.ts).
 * Sekretariat dilebur ke Admin (rombak v2); Personalia & Keuangan ditunda, tugasnya sementara dipegang Admin/koordinator.
 */
export const PERAN_MANUAL = ["personalia", "keuangan", "admin"] as const satisfies readonly PeranSistem[];
export type PeranManual = (typeof PERAN_MANUAL)[number];

/** Peran yang melihat data seluruh kantor. */
export const PERAN_PIMPINAN: PeranSistem[] = ["waka", "kepala", "admin"];

export const STATUS_ITEM = ["terbuka", "diajukan", "disetujui", "ditolak"] as const;
export type StatusItem = (typeof STATUS_ITEM)[number];

/** Item yang masih harus dikerjakan staf (belum diajukan, atau dikembalikan). */
export const STATUS_ITEM_TERBUKA = ["terbuka", "ditolak"] as const satisfies readonly StatusItem[];

/** Status kegiatan yang checklist-nya berlaku (masuk tugas staf dan target K1). */
export const KEGIATAN_BERJALAN = ["jalan", "geser"] as const;

/**
 * Checklist kegiatan yang ditunda/batal (atau belum dikonfirmasi) dan belum dikerjakan keluar dari daftar tugas
 * dan target K1. `kegiatanStatus` null = item tanpa kegiatan.
 */
export const itemKeluarTarget = (i: { status: string; kegiatanStatus: string | null }) =>
  i.kegiatanStatus !== null && !(KEGIATAN_BERJALAN as readonly string[]).includes(i.kegiatanStatus) && (STATUS_ITEM_TERBUKA as readonly string[]).includes(i.status);

export const LABEL_STATUS_ITEM: Record<StatusItem, string> = {
  terbuka: "Terbuka",
  diajukan: "Menunggu verifikasi",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
};

export const STATUS_TUGAS = ["belum", "dikerjakan", "diajukan", "disetujui", "ditolak"] as const;
export type StatusTugas = (typeof STATUS_TUGAS)[number];

/** Jadwal tugas yang masih harus dikerjakan staf. */
export const STATUS_TUGAS_TERBUKA = ["belum", "dikerjakan", "ditolak"] as const satisfies readonly StatusTugas[];

export const LABEL_STATUS_TUGAS: Record<StatusTugas, string> = {
  belum: "Belum dikerjakan",
  dikerjakan: "Sementara dikerjakan",
  diajukan: "Menunggu verifikasi",
  disetujui: "Selesai",
  ditolak: "Ditolak",
};

export const FREKUENSI_TUGAS = ["sekali", "harian", "pekanan"] as const;
export type FrekuensiTugas = (typeof FREKUENSI_TUGAS)[number];

/** Frekuensi yang tersimpan di tugas_khusus/usulan_tugas: delegasi, plus bulanan/tertentu dari Set Tugas. */
export type FrekuensiTersimpan = FrekuensiTugas | "bulanan" | "tertentu";

export const LABEL_FREKUENSI_TUGAS: Record<FrekuensiTersimpan, string> = { sekali: "Sekali", harian: "Harian", pekanan: "Pekanan", bulanan: "Bulanan", tertentu: "Tanggal tertentu" };

export const STATUS_PERIODE =["berjalan", "verifikasi", "kalibrasi", "sementara", "disahkan"] as const;
export type StatusPeriode = (typeof STATUS_PERIODE)[number];

/**
 * Dua batas periode yang berbeda (sengaja):
 * - `periodeTerbuka`: masih menerima input pegawai (item, jurnal, tugas) — tertutup mulai kalibrasi.
 * - `periodeDikunci`: IKP sudah dikunci (sementara/disahkan) — kegiatan, K3, absensi, dan verifikasi berhenti.
 * `undefined` = periode belum dibuat (dianggap berjalan).
 */
export const periodeTerbuka = (status: StatusPeriode | undefined) => status === undefined || status === "berjalan" || status === "verifikasi";
export const periodeDikunci = (status: StatusPeriode | undefined) => status === "sementara" || status === "disahkan";

export const LABEL_STATUS_PERIODE: Record<StatusPeriode, string> = {
  berjalan: "Berjalan",
  verifikasi: "Verifikasi",
  kalibrasi: "Kalibrasi",
  sementara: "IKP sementara",
  disahkan: "Disahkan",
};

export const NILAI_K3 = ["akhlak", "profesional", "inovatif", "kolaboratif", "rasaMemiliki", "pengembanganDiri"] as const;
export type NilaiK3 = (typeof NILAI_K3)[number];

export const LABEL_NILAI_K3: Record<NilaiK3, string> = {
  akhlak: "Akhlak",
  profesional: "Profesional",
  inovatif: "Inovatif",
  kolaboratif: "Kolaboratif",
  rasaMemiliki: "Rasa memiliki",
  pengembanganDiri: "Pengembangan diri",
};

export type SkorK3 = Record<NilaiK3, number>;

export type Predikat = "Sangat Baik" | "Baik" | "Cukup" | "Perlu Perbaikan" | "Kurang";

export function predikatDari(ikpAkhir: number): Predikat {
  if (ikpAkhir >= 90) return "Sangat Baik";
  if (ikpAkhir >= 80) return "Baik";
  if (ikpAkhir >= 70) return "Cukup";
  if (ikpAkhir >= 60) return "Perlu Perbaikan";
  return "Kurang";
}

/** Poin K4 per tingkat (Bagian 7). Tingkat III bisa 15 atau 20 sesuai penetapan WaKa. */
export const POIN_K4 = { I: [5], II: [10], III: [15, 20], IV: [25] } as const;
export type TingkatK4 = keyof typeof POIN_K4;
export const K4_MAKS = 25;

export const STATUS_K4 = ["diajukan", "diperiksa", "ditetapkan", "ditolak", "disahkan"] as const;
export type StatusK4 = (typeof STATUS_K4)[number];

/** Parameter rumus yang bisa berubah setelah kalibrasi. */
export const PARAMETER = {
  bobot: { k1: 0.5, k2: 0.25, k3: 0.25 },
  bobotK2: { hadir: 0.6, tepat: 0.4 },
  ambangKehadiran: 85,
  volumeKecil: 3,
  /** Poin tambahan K1 per tugas khusus selesai / per jurnal, dan batas per jenis. K1 tetap maks. 100. */
  tambahan: { poin: 0.15, maks: 5 },
  /** Pengingat kegiatan (SBK-3): pengingat ke-1 paling lambat H-6, ke-2 paling lambat H-2 (hari kalender). */
  pengingatHMinus: [6, 2],
  /** Hari kerja terakhir untuk mengisi/mengubah log ke belakang. */
  batasEditHariKerja: 2,
  /** Batas verifikasi setelah bulan berakhir. */
  batasVerifikasiHariKerja: 5,
  /** Ambang 20% pegawai penerima K4. */
  peringatanK4: 0.2,
} as const;
