// Mulai "Masuk sebagai" (impersonation) untuk super admin: membuka aplikasi persis seperti yang dilihat pegawai,
// untuk membantu pegawai yang kesulitan dan menelusuri bug di akunnya.
// - Hanya akun dengan user.role = "superadmin" (atur dengan: npm run super-admin -- <NIP/No. HP>).
// - Sesi pegawai berumur 1 jam; sesi super admin disimpan dan dipulihkan lewat ../kembali.
// - Mulai/selesai dicatat di audit log; setiap perubahan selama itu tercatat dengan penyamar_id = super admin.
// - Selama "Masuk sebagai", password pegawai tidak bisa diganti (lihat gantiPassword di app/aksi/akun.ts).
//
// Route handler, bukan Server Action: lihat alasannya di ../kembali/route.ts (render ulang dengan cookie lama
// dapat menimpa cookie sesi yang baru dipasang).

import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { getDb, schema as s } from "@/lib/db";
import { bacaSesi } from "@/lib/sesi";
import { asalSah } from "../asal";

const galat = (pesan: string, status = 400) => Response.json({ galat: pesan }, { status });

export async function POST(req: Request) {
  if (!asalSah(req)) return galat("Asal permintaan tidak sah.", 403);
  const sesi = await bacaSesi();
  if (!sesi || sesi.harusGantiPassword) return galat("Silakan masuk dulu.", 401);
  if (sesi.menyamar) return galat("Kembali ke akun Anda dulu sebelum masuk sebagai pegawai lain.");
  if (!sesi.superAdmin) return galat("Hanya super admin yang bisa masuk sebagai pegawai lain.", 403);
  const { pegawaiId } = ((await req.json().catch(() => ({}))) ?? {}) as { pegawaiId?: unknown };
  if (typeof pegawaiId !== "string" || !pegawaiId) return galat("Pegawai tidak dikenal.");
  if (pegawaiId === sesi.pegawaiId) return galat("Ini akun Anda sendiri.");

  const db = await getDb();
  const [target] = await db
    .select({ userId: s.user.id, nama: s.pegawai.nama, aktif: s.pegawai.aktif })
    .from(s.user)
    .innerJoin(s.pegawai, eq(s.pegawai.id, s.user.pegawaiId))
    .where(eq(s.user.pegawaiId, pegawaiId));
  if (!target) return galat("Pegawai ini belum punya akun.");
  if (!target.aktif) return galat("Pegawai ini nonaktif, akunnya tidak bisa dibuka.");

  try {
    await (await getAuth()).api.impersonateUser({ body: { userId: target.userId }, headers: await headers() });
  } catch (e) {
    console.error("[super-admin] gagal masuk sebagai", pegawaiId, (e as Error).message);
    return galat("Gagal membuka akun pegawai ini.", 500);
  }
  // Dicatat atas nama super admin, bukan pegawai.
  await db.insert(s.auditLog).values({ aktorId: sesi.pegawaiId, aksi: "mulai-masuk-sebagai", entitas: "akun", entitasId: target.userId, sesudah: { pegawaiId, nama: target.nama } });
  return Response.json({ nama: target.nama });
}
