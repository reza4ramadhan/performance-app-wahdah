import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AKUN_CONTOH, PASSWORD_CONTOH, tampilkanAkunContoh } from "@/lib/akun-contoh";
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
          <Link href="/masuk/lupa" className="font-medium text-primary">
            Lupa password?
          </Link>
        </p>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          No. HP belum terdaftar?{" "}
          <Link href="/masuk/daftar-hp" className="font-medium text-primary">
            Daftarkan No. HP
          </Link>
        </p>
      </div>
    </>
  );
}
