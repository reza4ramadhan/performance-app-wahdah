"use client";

import { Button } from "@/components/ui/button";
import type { HasilAksi } from "@/lib/aksi";
import { useAksi } from "./use-aksi";

/** Tombol untuk Server Action yang sudah di-bind (mis. hapusKegiatan.bind(null, id)). */
export function TombolAksi({
  aksi,
  children,
  konfirmasi,
  varian = "outline",
  ukuran = "default",
  className,
  label,
}: {
  aksi: () => Promise<HasilAksi>;
  children: React.ReactNode;
  konfirmasi?: string;
  varian?: "default" | "outline" | "ghost" | "destructive" | "secondary";
  ukuran?: "default" | "sm" | "lg" | "icon";
  className?: string;
  label?: string;
}) {
  const { proses, jalankan } = useAksi();
  return (
    <Button
      type="button"
      variant={varian}
      size={ukuran}
      className={className}
      aria-label={label}
      disabled={proses}
      onClick={() => {
        if (konfirmasi && !window.confirm(konfirmasi)) return;
        jalankan(aksi);
      }}
    >
      {children}
    </Button>
  );
}
