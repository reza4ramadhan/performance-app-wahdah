"use server";

import { eq, or } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { galatDari } from "@/lib/skema";
import { berhasil, gagal, type HasilAksi } from "@/lib/aksi";
import { getAuth, setelPassword } from "@/lib/auth";
import { bersihkan, catatGagal, terkunci } from "@/lib/batas-login";
import { getDb, schema as s } from "@/lib/db";
import { nomor } from "@/lib/nomor";
import { bacaSesi } from "@/lib/sesi";
import { ipPeminta } from "@/lib/reset-wa";

// Normalisasi sama dengan reset password (lupa-password.ts), sehingga kunci batas login yang dibersihkan reset cocok.
const bersihkanNomor = (x: string) => nomor(x).toLowerCase();

/** Login dengan NIP atau No. HP + password. */
export async function masuk(_: HasilAksi | null, fd: FormData): Promise<HasilAksi | null> {
  const identitas = bersihkanNomor(String(fd.get("identitas") ?? ""));
  const password = String(fd.get("password") ?? "");
  if (!identitas || !password) return gagal("Isi NIP/No. HP dan password.");

  const db = await getDb();
  const h = await headers();
  const ip = await ipPeminta();
  if (await terkunci(db, identitas, ip)) return gagal("Terlalu banyak percobaan. Coba lagi dalam 15 menit.");

  // NIP atau No. HP → username akun.
  const [akun] = await db
    .select({ username: s.user.username })
    .from(s.pegawai)
    .innerJoin(s.user, eq(s.user.pegawaiId, s.pegawai.id))
    .where(or(eq(s.pegawai.nip, identitas), eq(s.pegawai.noHp, identitas), eq(s.user.username, identitas)));

  try {
    if (!akun?.username) throw new Error("Akun tidak ditemukan");
    await (await getAuth()).api.signInUsername({ body: { username: akun.username, password, rememberMe: true }, headers: h });
  } catch (e) {
    // Catat penyebab sebenarnya di log server (tanpa password) agar salah konfigurasi
    // (mis. BETTER_AUTH_URL tidak cocok) tidak tersamar sebagai "password salah".
    const err = e as { message?: string; status?: string; body?: { code?: string } };
    console.error(`[masuk] gagal untuk ${identitas}:`, err.body?.code ?? err.status ?? "", err.message ?? e);
    await catatGagal(db, identitas, ip);
    return gagal("NIP/No. HP atau password salah.");
  }
  await bersihkan(db, identitas);
  // Klien membuka beranda dengan pemuatan penuh (bukan redirect di sini): router di browser masih
  // menyimpan halaman dari sesi sebelumnya, mis. "/" yang mengarah ke ganti password atau milik akun lain.
  return berhasil("Berhasil masuk.");
}

const skemaBaru = z
  .object({
    baru: z.string().min(8, "Password baru minimal 8 karakter.").max(128),
    ulang: z.string(),
  })
  .refine((x) => x.baru === x.ulang, { path: ["ulang"], message: "Ulangi password baru dengan sama persis." });

const skemaGanti = z
  .object({
    lama: z.string().min(1, "Isi password saat ini."),
    baru: z.string().min(8, "Password baru minimal 8 karakter.").max(128),
    ulang: z.string(),
  })
  .refine((x) => x.baru === x.ulang, { path: ["ulang"], message: "Ulangi password baru dengan sama persis." })
  .refine((x) => x.baru !== x.lama, { path: ["baru"], message: "Password baru harus berbeda dari password lama." });

export async function gantiPassword(_: HasilAksi | null, fd: FormData): Promise<HasilAksi | null> {
  const sesi = await bacaSesi();
  if (!sesi) redirect("/masuk");
  if (sesi.menyamar) return gagal("Password pegawai tidak bisa diganti saat Anda masuk sebagai dia.");
  const auth = await getAuth();
  const h = await headers();

  // Login pertama dengan password sementara: pengguna baru saja membuktikan password itu saat masuk,
  // jadi cukup isi password baru (tanpa password saat ini). Status diambil dari sesi di server, bukan dari form.
  if (sesi.harusGantiPassword) {
    const p = skemaBaru.safeParse(Object.fromEntries(fd));
    if (!p.success) return gagal("Periksa kembali isian.", galatDari(p.error));
    await auth.api.signOut({ headers: h });
    // Simpan password, hapus tanda wajib ganti, dan cabut semua sesi.
    await setelPassword(sesi.userId, p.data.baru);
    redirect("/masuk?diganti=1");
  }

  const p = skemaGanti.safeParse(Object.fromEntries(fd));
  if (!p.success) return gagal("Periksa kembali isian.", galatDari(p.error));
  try {
    await auth.api.changePassword({ body: { currentPassword: p.data.lama, newPassword: p.data.baru }, headers: h });
  } catch {
    return gagal("Password saat ini salah.", { lama: "Password saat ini salah." });
  }
  const db = await getDb();
  await db.update(s.user).set({ harusGantiPassword: false }).where(eq(s.user.id, sesi.userId));
  // Keluar di server, dalam aksi yang sama: sesi ini (beserta cookie-nya) lalu sesi di perangkat lain.
  // Dulu klien memanggil `keluar` setelah hitung mundur; bila pengguna sudah masuk ulang sebelum
  // hitungan habis, sesi barunya ikut terhapus sehingga percobaan masuk pertama tampak gagal.
  await auth.api.signOut({ headers: h });
  await (await auth.$context).internalAdapter.deleteUserSessions(sesi.userId);
  redirect("/masuk?diganti=1");
}

export async function keluar() {
  // Selama "Masuk sebagai", halaman Akun menampilkan "Kembali ke akun saya" (route handler) sebagai ganti tombol ini.
  await (await getAuth()).api.signOut({ headers: await headers() });
  redirect("/masuk");
}
