import type { Metadata } from "next";
import Link from "next/link";
import { RefreshCw, Wrench } from "lucide-react";
import { TautanAdmin } from "@/components/app/tautan-admin";
import { Button } from "@/components/ui/button";
import { pesanPemeliharaan } from "@/lib/pemeliharaan";

export const metadata: Metadata = { title: "Sedang pemeliharaan", robots: { index: false } };

// Hanya terjangkau saat MAINTENANCE_MODE=1 (lihat proxy.ts). Env dibaca saat build; perubahan env memang perlu redeploy.
export default function HalamanPemeliharaan() {
  const pesan = pesanPemeliharaan();
  return (
    <>
      <span className="mt-8 grid size-12 place-items-center rounded-2xl bg-gold-400/15 text-gold-700 dark:text-gold-100">
        <Wrench className="size-6" />
      </span>
      <h1 className="mt-4 text-[28px] font-extrabold leading-tight tracking-tight text-heading">Sedang pemeliharaan</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">
        IKP Pegawai WI sedang diperbarui dan untuk sementara tidak bisa dibuka. Data Anda aman. Silakan coba lagi beberapa saat lagi.
      </p>
      {pesan && <p className="mt-4 rounded-xl bg-brand-500/10 px-3.5 py-2.5 text-sm font-medium text-heading">{pesan}</p>}
      <div className="mt-auto pt-10">
        <Button asChild size="lg" className="h-12 w-full">
          <Link href="/" prefetch={false}>
            <RefreshCw className="size-5" /> Coba lagi
          </Link>
        </Button>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Ada yang mendesak? <TautanAdmin>Hubungi Admin</TautanAdmin>
        </p>
      </div>
    </>
  );
}
