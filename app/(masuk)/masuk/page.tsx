import type { Metadata } from "next";
import { Suspense } from "react";
import { TautanAdmin } from "@/components/app/tautan-admin";
import { AKUN_CONTOH, PASSWORD_CONTOH, tampilkanAkunContoh } from "@/lib/akun-contoh";
import { PESAN_ADMIN } from "@/lib/kontak-admin";
import { FormMasuk, PesanDiganti } from "./form";

export const metadata: Metadata = { title: "Masuk" };

export default function HalamanMasuk() {
  return (
    <>
      <h1 className="mt-8 text-[34px] font-extrabold leading-[1.1] tracking-tight text-heading">
        Kerja tercatat,
        <br />
        <span className="text-primary">kinerja</span> terukur.
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">Catat pekerjaan harian, pantau progres, dan lihat IKP bulanan Anda di satu tempat.</p>
      <div className="mt-auto pt-10">
        <Suspense fallback={null}>
          <PesanDiganti />
        </Suspense>
        {tampilkanAkunContoh() ? <FormMasuk akunContoh={AKUN_CONTOH} passwordContoh={PASSWORD_CONTOH} /> : <FormMasuk />}
        <p className="mt-6 text-center text-sm">
          <TautanAdmin pesan={PESAN_ADMIN.lupaPassword}>Lupa password? Hubungi Admin lewat WhatsApp</TautanAdmin>
        </p>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          No. HP belum terdaftar?{" "}
          <TautanAdmin pesan={PESAN_ADMIN.daftarHp}>Daftarkan No. HP</TautanAdmin>
        </p>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          Ada kendala lain? <TautanAdmin>Hubungi Admin</TautanAdmin>
        </p>
      </div>
    </>
  );
}
