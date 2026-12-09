import { bacaSesi } from "@/lib/sesi";
import { BannerMenyamar } from "./masuk-sebagai";

/** Banner di atas layar selama super admin berada di akun pegawai ("Masuk sebagai"). Pasang di dalam <Suspense>. */
export async function PenandaMenyamar() {
  const sesi = await bacaSesi();
  if (!sesi?.menyamar) return null;
  return <BannerMenyamar nama={sesi.nama} oleh={sesi.menyamar.nama} />;
}
