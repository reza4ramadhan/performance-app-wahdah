// Akhiri "Masuk sebagai" dan pulihkan sesi super admin (dimulai lewat ../masuk/route.ts).
//
// Sengaja route handler, bukan Server Action: setelah Server Action mengubah cookie, Next.js langsung me-render
// ulang halaman dalam permintaan yang sama dengan cookie LAMA (sesi pegawai yang baru dihapus). Better Auth lalu
// menganggap sesi itu tidak sah dan menghapus semua cookie login, termasuk sesi super admin yang baru dipulihkan,
// sehingga super admin terpaksa login ulang. Route handler tidak me-render apa pun.

import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { getDb, schema as s } from "@/lib/db";
import { bacaSesi } from "@/lib/sesi";
import { asalSah } from "../asal";

export async function POST(req: Request) {
  if (!asalSah(req)) return Response.json({ galat: "Asal permintaan tidak sah." }, { status: 403 });
  const sesi = await bacaSesi();
  if (!sesi?.menyamar) return Response.json({ galat: "Anda tidak sedang masuk sebagai pegawai lain." }, { status: 400 });

  try {
    await (await getAuth()).api.stopImpersonating({ headers: await headers() });
  } catch (e) {
    console.error("[super-admin] gagal kembali", (e as Error).message);
    return Response.json({ galat: "Gagal kembali ke akun Anda. Keluar lalu masuk lagi dengan akun Anda." }, { status: 500 });
  }
  // Tulis langsung, jangan lewat catatAudit: catatAudit membaca sesi lagi, dan di route handler itu berarti
  // getSession dengan cookie lama (sesi pegawai yang sudah dihapus) → Better Auth menghapus cookie sesi baru.
  const db = await getDb();
  await db.insert(s.auditLog).values({ aktorId: sesi.menyamar.pegawaiId, aksi: "selesai-masuk-sebagai", entitas: "akun", entitasId: sesi.userId, sesudah: { pegawaiId: sesi.pegawaiId, nama: sesi.nama } });
  return Response.json({ pegawaiId: sesi.pegawaiId });
}
