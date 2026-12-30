// Kontak Admin untuk lupa password, No. HP belum terdaftar, dan semua keluhan: obrolan WhatsApp langsung,
// tidak lewat gateway (lib/wa.ts). Dipakai juga oleh next.config.ts, jadi jangan impor modul server di sini.

const WA_ADMIN = "6289516243139";

export const tautanAdmin = (pesan: string) => `https://wa.me/${WA_ADMIN}?text=${encodeURIComponent(pesan)}`;

export const PESAN_ADMIN = {
  lupaPassword: "Assalamu'alaikum Admin, saya lupa password aplikasi IKP Pegawai WI.\n\nNama: \nNIP/No. HP: ",
  daftarHp: "Assalamu'alaikum Admin, No. HP saya belum terdaftar di aplikasi IKP Pegawai WI.\n\nNama lengkap: \nUnit/bidang: \nNo. HP: ",
  kendala: "Assalamu'alaikum Admin, saya mengalami kendala di aplikasi IKP Pegawai WI.\n\nNama: \nKendala: ",
  penugasan: "Assalamu'alaikum Admin, penugasan saya di aplikasi IKP Pegawai WI belum lengkap.\n\nNama: \nUnit/bidang: ",
} as const;
