// Alamat yang tidak dikenal di seluruh aplikasi (dirender di dalam root layout, tanpa navigasi).

import type { Metadata } from "next";
import { PanelTidakDitemukan } from "@/components/app/panel-tidak-ditemukan";

export const metadata: Metadata = { title: "Halaman tidak ditemukan" };

export default function TidakDitemukan() {
  return (
    <main className="min-h-dvh px-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <PanelTidakDitemukan />
    </main>
  );
}
