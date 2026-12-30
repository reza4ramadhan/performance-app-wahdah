"use client";

// Tampilan bersama untuk error boundary (app/**/error.tsx dan app/global-error.tsx).
// Di produksi, pesan galat dari Server Component disamarkan Next.js; yang ditampilkan hanya kode `digest`
// agar Admin bisa mencocokkannya dengan log server.

import { useEffect } from "react";
import Link from "next/link";
import { RotateCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PESAN_ADMIN } from "@/lib/kontak-admin";
import { TautanAdmin } from "./tautan-admin";

export function PanelGalat({ error, retry, beranda = "/" }: { error: unknown; retry: () => void; beranda?: string | null }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const kode = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;

  return (
    <div role="alert" className="mx-auto flex max-w-sm flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-flame-500/12 text-flame-700 dark:text-flame-100">
        <TriangleAlert className="size-7" strokeWidth={1.8} />
      </span>
      <h1 className="text-lg font-semibold text-heading">Halaman ini gagal dimuat</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Biasanya karena koneksi terputus sebentar. Periksa internet Anda lalu coba lagi. Bila terus berulang,{" "}
        <TautanAdmin pesan={kode ? `${PESAN_ADMIN.kendala}halaman gagal dimuat (kode ${kode})` : PESAN_ADMIN.kendala}>hubungi Admin</TautanAdmin>.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>
          <RotateCw /> Coba lagi
        </Button>
        {beranda && (
          <Button variant="outline" asChild>
            <Link href={beranda}>Ke beranda</Link>
          </Button>
        )}
      </div>
      {kode && <p className="mt-6 font-mono text-xs text-muted-foreground">Kode: {kode}</p>}
    </div>
  );
}
