import type { NextConfig } from "next";
import { PESAN_ADMIN, tautanAdmin } from "./lib/kontak-admin";

// Header keamanan dasar untuk semua respons.
// - frame-ancestors / X-Frame-Options: aplikasi tidak boleh dimuat di dalam iframe situs lain (clickjacking).
// - nosniff: browser tidak menebak jenis berkas (mis. unduhan Excel) di luar Content-Type.
// - Referrer-Policy: alamat lengkap halaman (berisi id pegawai/tugas) tidak dikirim ke situs luar.
// - Permissions-Policy: kamera, mikrofon, dan lokasi tidak dipakai; tutup aksesnya. Notifikasi push tidak terpengaruh.
const HEADER_KEAMANAN = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

// Next.js mengurai %0A di tujuan redirect menjadi baris baru, yang tidak sah di header Location (galat 500).
const tautanSebaris = (pesan: string) => tautanAdmin(pesan.replace(/\s*\n+/g, " "));

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: HEADER_KEAMANAN }];
  },
  // Alur kode OTP dihentikan sementara (gateway WhatsApp tidak stabil): tautan lama diarahkan ke WhatsApp Admin.
  // Halaman dan aksinya masih ada; hapus pengalihan ini untuk mengaktifkannya kembali.
  async redirects() {
    return [
      { source: "/masuk/lupa", destination: tautanSebaris(PESAN_ADMIN.lupaPassword), permanent: false },
      { source: "/masuk/daftar-hp", destination: tautanSebaris(PESAN_ADMIN.daftarHp), permanent: false },
    ];
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Dimuat langsung dari node_modules di server (PGlite memakai berkas WASM).
  serverExternalPackages: ["@electric-sql/pglite", "exceljs", "web-push"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
