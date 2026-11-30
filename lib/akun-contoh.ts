// Akun contoh hasil `npm run db:seed` (scripts/seed.ts). Hanya ditampilkan di halaman masuk saat pengembangan lokal (PGlite).

export const PASSWORD_CONTOH = "wahdah123";

export type AkunContoh = { nip: string; nama: string; peran: string };

export const AKUN_CONTOH: AkunContoh[] = [
  { nip: "1001", nama: "Ust. Contoh Kepala Kantor", peran: "Kepala Kantor" },
  { nip: "1002", nama: "Contoh Wakil Kepala I", peran: "Wakil Kepala Kantor" },
  { nip: "1003", nama: "Fatimah Sekretariat", peran: "Admin (Sekretariat) · SBK" },
  { nip: "1006", nama: "Yusuf Data & Monev", peran: "Admin · SBK" },
  { nip: "1004", nama: "Rahmat Personalia", peran: "Personalia · SBK" },
  { nip: "1005", nama: "Nurul Keuangan", peran: "Keuangan · SBK" },
  { nip: "2001", nama: "Ahmad Fauzan", peran: "KSBK Bidang 1 + SBK (rangkap)" },
  { nip: "2004", nama: "Dani Pratama", peran: "KSBK Bidang 2 · Jakarta" },
  { nip: "2006", nama: "Fajar Hidayat", peran: "KU + KSBK Keamanan (tugas rutin)" },
  { nip: "2002", nama: "Budi Santoso", peran: "SBK" },
  { nip: "2003", nama: "Citra Lestari", peran: "SBK di dua bidang" },
  { nip: "2005", nama: "Eka Wulandari", peran: "SBK · Jakarta" },
  { nip: "2007", nama: "Hasan Basri", peran: "Staf Khusus" },
];

/** Hanya saat dev lokal dengan PGlite — tidak pernah saat terhubung ke basis data sungguhan. */
export const tampilkanAkunContoh = () => process.env.NODE_ENV !== "production" && !process.env.DATABASE_URL;
