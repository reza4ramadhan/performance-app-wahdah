// Tampilan bersama untuk app/not-found.tsx dan app/(app)/not-found.tsx.

import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PanelTidakDitemukan() {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center px-6 py-14 text-center">
      <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-brand-500/12 text-brand-700 dark:text-brand-100">
        <SearchX className="size-7" strokeWidth={1.8} />
      </span>
      <h1 className="text-lg font-semibold text-heading">Halaman tidak ditemukan</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Tautannya mungkin salah, atau data yang dibuka sudah dihapus atau bukan bagian Anda.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">Ke beranda</Link>
      </Button>
    </div>
  );
}
