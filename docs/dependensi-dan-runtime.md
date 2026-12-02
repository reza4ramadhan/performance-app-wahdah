# Dependensi, runtime, dan variabel lingkungan

Daftar ini dibuat dari `package.json` dan versi yang terpasang di `node_modules` per 2 Desember 2026. Versi pasti terkunci di `package-lock.json`.

## Runtime

| Komponen | Versi | Keterangan |
|---|---|---|
| Node.js | **24.x** | Dikunci di `engines` pada `package.json`; Vercel membangun dengan 24.x. Laptop pengembang: 24.22. Minimum teknis Node 22 (paket `cn`); Node 20 tidak lagi didukung Vercel sejak 1 Oktober 2026. |
| npm | 10 atau lebih baru (terpasang 12.2) | `.npmrc` memakai `legacy-peer-deps=true` karena peer opsional better-auth. |
| PostgreSQL | Neon (serverless, lewat Vercel Marketplace) | Produksi dan Preview. Driver `@neondatabase/serverless` lewat WebSocket. |
| PGlite | 0.5.17 | PostgreSQL tertanam untuk pengembangan lokal dan uji, di `./data/pglite`. |
| Hosting | Vercel (Fluid Compute, runtime Node.js) | Jadwal cron di `vercel.json` (`schedules`). |

## Dependensi aplikasi (`dependencies`)

| Paket | Rentang di package.json | Terpasang | Fungsi |
|---|---|---|---|
| next | 16.4.6 | 16.4.6 | Framework (App Router, Cache Components) |
| react, react-dom | 19.3.1 | 19.3.1 | UI |
| better-auth | ^1.7.12 | 1.7.28 | Login NIP/No. HP + password, sesi |
| drizzle-orm | ^0.45.4 | 0.45.4 | ORM PostgreSQL |
| @neondatabase/serverless | ^1.2.0 | 1.2.1 | Driver Neon (produksi) |
| @electric-sql/pglite | ^0.5.10 | 0.5.17 | PostgreSQL lokal (dev/uji) |
| ws | ^8.22.0 | 8.23.0 | WebSocket untuk driver Neon di Node |
| zod | ^4.6.7 | 4.6.7 | Validasi input |
| web-push | ^3.6.7 | 3.6.7 | Notifikasi push (VAPID) |
| exceljs | ^4.4.0 | 4.4.0 | Ekspor/impor Excel |
| unpdf | ^2.2.3 | 2.2.3 | Membaca PDF RPKA (impor rencana) |
| @vercel/speed-insights | ^2.1.0 | 2.1.0 | Metrik performa di Vercel |
| radix-ui | ^1.8.1 | 1.8.1 | Komponen UI dasar |
| shadcn | ^4.22.1 | 4.23.1 | Komponen UI (shadcn/ui) |
| class-variance-authority | ^0.7.1 | 0.7.1 | Varian kelas komponen |
| cn | ^0.5.0 | 0.5.2 | Penggabung className (butuh Node ≥ 22) |
| lucide-react | ^1.60.0 | 1.80.0 | Ikon |
| next-themes | ^0.4.6 | 0.4.6 | Mode gelap/terang |
| sonner | ^2.0.8 | 2.0.8 | Toast |
| tw-animate-css | ^1.4.0 | 1.4.0 | Animasi Tailwind |
| server-only | ^0.0.1 | 0.0.1 | Penjaga modul khusus server |

## Dependensi pengembangan (`devDependencies`)

| Paket | Rentang | Terpasang | Fungsi |
|---|---|---|---|
| typescript | ^5 | 5.9.3 | Pemeriksaan tipe |
| tailwindcss, @tailwindcss/turbopack | ^4 | 4.3.3 | CSS |
| drizzle-kit | ^0.31.11 | 0.31.11 | Membuat migrasi (`npm run db:generate`) |
| tsx | ^4.23.15 | 4.23.15 | Menjalankan skrip `scripts/*.ts` |
| vitest | ^3.2.7 | 3.2.7 | Uji (`npm test`) |
| eslint, eslint-config-next | ^9 / 16.4.6 | 9.39.5 / 16.4.6 | Lint |
| @types/node | ^24.19.2 | 24.19.4 | Tipe Node |
| @types/react, @types/react-dom | ^19 | 19.3.3 / 19.3.0 | Tipe React |
| @types/web-push, @types/ws | ^3.6.4 / ^8.18.2 | 3.6.4 / 8.18.2 | Tipe |

## Variabel lingkungan

Contoh lengkap ada di `.env.example`. Di produksi, nilainya diatur di Vercel (Project › Settings › Environment Variables); di laptop di `.env.local`.

| Variabel | Wajib | Dipakai di | Keterangan |
|---|---|---|---|
| `DATABASE_URL` | Produksi | `lib/db`, skrip | Connection string Neon *pooled*. Kosong = PGlite lokal. |
| `DATABASE_URL_UNPOOLED` | Migrasi | `scripts/migrate.ts` | Connection string Neon tanpa pooler. |
| `BETTER_AUTH_SECRET` | Ya | `lib/auth-config.ts` | `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | Ya (produksi) | `lib/auth-config.ts` | Alamat publik aplikasi, tanpa `/` di akhir. |
| `CRON_SECRET` | Produksi | `app/api/cron/[tugas]` | `openssl rand -hex 24`; dikirim Vercel Schedules sebagai Bearer token. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Untuk notifikasi | `lib/push.ts`, klien | Ditanam saat build. |
| `VAPID_PRIVATE_KEY` | Untuk notifikasi | `lib/push.ts` | Rahasia. |
| `VAPID_SUBJECT` | Untuk notifikasi | `lib/push.ts` | `mailto:` kontak pengelola. Tanpa ketiga variabel VAPID, notifikasi tidak dikirim. |
| `PORT` | Tidak | `next start` | Hanya untuk server sendiri; bawaan 3000. |
| `IKP_PGLITE_DIR` | Tidak | `lib/db/koneksi.ts` | Folder PGlite lain (mis. untuk uji). |
| `IKP_IZINKAN_PGLITE` | Tidak | `lib/db/index.ts` | Izinkan PGlite saat build produksi lokal. |
| `VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL` | Otomatis | `lib/auth-config.ts` | Disediakan Vercel. |

Untuk dev lokal dengan PGlite, buat `.env.development.local` berisi `DATABASE_URL=` dan `DATABASE_URL_UNPOOLED=` (kosong). `npm run db:migrate` tetap memakai `.env.local` (produksi).
