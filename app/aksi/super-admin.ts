"use server";

// "Masuk sebagai" (impersonation) untuk super admin: membuka aplikasi persis seperti yang dilihat pegawai,
// untuk membantu pegawai yang kesulitan dan menelusuri bug di akunnya.
// - Hanya akun dengan user.role = "superadmin" (atur dengan: npm run super-admin -- <NIP/No. HP>).
// - Sesi pegawai berumur 1 jam; sesi super admin disimpan dan dipulihkan saat "Kembali ke akun saya".
// - Mulai/selesai dicatat di audit log; setiap perubahan selama itu tercatat dengan penyamar_id = super admin.
// - Selama "Masuk sebagai", password pegawai tidak bisa diganti (lihat gantiPassword di app/aksi/akun.ts).

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { berhasil, gagal, type HasilAksi } from "@/lib/aksi";
import { catatAudit } from "@/lib/audit";
import { getAuth } from "@/lib/auth";
import { getDb, schema as s } from "@/lib/db";
import { wajibSesi } from "@/lib/sesi";

export async function masukSebagai(pegawaiId: string): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  if (sesi.menyamar) return gagal("Kembali ke akun Anda dulu sebelum masuk sebagai pegawai lain.");
  if (!sesi.superAdmin) return gagal("Hanya super admin yang bisa masuk sebagai pegawai lain.");
  if (pegawaiId === sesi.pegawaiId) return gagal("Ini akun Anda sendiri.");

  const db = await getDb();
  const [target] = await db
    .select({ userId: s.user.id, nama: s.pegawai.nama, aktif: s.pegawai.aktif })
    .from(s.user)
    .innerJoin(s.pegawai, eq(s.pegawai.id, s.user.pegawaiId))
    .where(eq(s.user.pegawaiId, pegawaiId));
  if (!target) return gagal("Pegawai ini belum punya akun.");
  if (!target.aktif) return gagal("Pegawai ini nonaktif, akunnya tidak bisa dibuka.");

  try {
    await (await getAuth()).api.impersonateUser({ body: { userId: target.userId }, headers: await headers() });
  } catch (e) {
    console.error("[super-admin] gagal masuk sebagai", pegawaiId, (e as Error).message);
    return gagal("Gagal membuka akun pegawai ini.");
  }
  // Dicatat atas nama super admin (sesi di atas), bukan pegawai.
  await db.insert(s.auditLog).values({ aktorId: sesi.pegawaiId, aksi: "mulai-masuk-sebagai", entitas: "akun", entitasId: target.userId, sesudah: { pegawaiId, nama: target.nama } });
  // Klien memuat ulang penuh ke beranda (router di browser masih menyimpan halaman milik super admin).
  return berhasil(`Sekarang Anda masuk sebagai ${target.nama}.`);
}

/** Akhiri "Masuk sebagai" dan pulihkan sesi super admin. Mengembalikan pegawaiId yang tadi dimasuki. */
export async function kembaliKeAkunSaya(): Promise<HasilAksi> {
  const sesi = await wajibSesi();
  if (!sesi.menyamar) return gagal("Anda tidak sedang masuk sebagai pegawai lain.");
  try {
    await (await getAuth()).api.stopImpersonating({ headers: await headers() });
  } catch (e) {
    console.error("[super-admin] gagal kembali", (e as Error).message);
    return gagal("Gagal kembali ke akun Anda. Keluar lalu masuk lagi dengan akun Anda.");
  }
  const db = await getDb();
  await catatAudit(db, { aktorId: sesi.menyamar.pegawaiId, aksi: "selesai-masuk-sebagai", entitas: "akun", entitasId: sesi.userId, sesudah: { pegawaiId: sesi.pegawaiId, nama: sesi.nama } });
  return berhasil("Kembali ke akun Anda.", sesi.pegawaiId);
}
