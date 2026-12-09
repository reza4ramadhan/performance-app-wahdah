"use client";

// Menjalankan Server Action dari tombol (di luar <form>): transisi, toast hasil, lalu segarkan halaman.

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { HasilAksi } from "@/lib/aksi";

type Berhasil = Extract<HasilAksi, { ok: true }>;
type Gagal = Extract<HasilAksi, { ok: false }>;

/** `galatPertama`: toast galat menampilkan pesan field pertama (bila ada), bukan pesan umum. */
export function useAksi({ galatPertama = false }: { galatPertama?: boolean } = {}) {
  const [proses, mulai] = useTransition();
  const router = useRouter();
  const jalankan = (aksi: () => Promise<HasilAksi>, lalu?: (r: Berhasil) => void, gagal?: (r: Gagal) => void) =>
    mulai(async () => {
      const r = await aksi();
      if (r.ok) {
        toast.success(r.pesan);
        lalu?.(r);
      } else {
        toast.error(galatPertama && r.galat ? Object.values(r.galat)[0] : r.pesan);
        gagal?.(r);
      }
      router.refresh();
    });
  return { proses, jalankan, router };
}
