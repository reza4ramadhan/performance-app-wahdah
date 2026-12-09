// Jadikan (atau cabut) super admin: akun yang boleh "Masuk sebagai" pegawai lain (app/aksi/super-admin.ts).
//   npm run super-admin -- <NIP / No. HP / username>          jadikan super admin
//   npm run super-admin -- <NIP / No. HP / username> --cabut  cabut
//   npm run super-admin -- --daftar                          lihat super admin saat ini
// `npm run super-admin` = basis data produksi (DATABASE_URL di .env.local, seperti db:migrate);
// `npm run super-admin:lokal` = PGlite lokal (.env.development.local mengosongkan DATABASE_URL). Pemegang peran ini sebaiknya juga Admin,
// karena tombolnya ada di menu Admin → Pegawai.

import "./env";
import { parseArgs } from "node:util";
import { eq, or } from "drizzle-orm";
import { PERAN_SUPER_ADMIN } from "../lib/auth-config";
import { nomor } from "../lib/nomor";
import { buatDb } from "../lib/db/koneksi";
import { pegawai, session, user } from "../lib/db/schema";

async function main() {
  const { values: a, positionals } = parseArgs({ allowPositionals: true, options: { cabut: { type: "boolean" }, daftar: { type: "boolean" } } });
  console.log(`Basis data: ${process.env.DATABASE_URL ? "Neon (produksi)" : "PGlite lokal"}`);
  const { db, tutup } = await buatDb(process.env.DATABASE_URL);
  try {
    if (a.daftar) {
      const r = await db.select({ nama: user.name, username: user.displayUsername }).from(user).where(eq(user.role, PERAN_SUPER_ADMIN));
      console.log(r.length ? r.map((x) => `- ${x.nama} (${x.username})`).join("\n") : "Belum ada super admin.");
      return;
    }
    const identitas = nomor(positionals[0]).toLowerCase();
    if (!identitas) throw new Error("Tulis NIP, No. HP, atau username akun. Contoh: npm run super-admin -- 2002");
    const [akun] = await db
      .select({ id: user.id, nama: user.name, role: user.role })
      .from(user)
      .innerJoin(pegawai, eq(pegawai.id, user.pegawaiId))
      .where(or(eq(user.username, identitas), eq(pegawai.nip, identitas), eq(pegawai.noHp, identitas)));
    if (!akun) throw new Error(`Akun "${identitas}" tidak ditemukan.`);
    await db.update(user).set({ role: a.cabut ? null : PERAN_SUPER_ADMIN }).where(eq(user.id, akun.id));
    // Sesi "Masuk sebagai" yang masih terbuka milik super admin yang dicabut ikut ditutup.
    if (a.cabut) await db.delete(session).where(eq(session.impersonatedBy, akun.id));
    console.log(a.cabut ? `Super admin dicabut dari ${akun.nama}.` : `${akun.nama} sekarang super admin. Keluar lalu masuk lagi agar berlaku.`);
  } finally {
    await tutup();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
