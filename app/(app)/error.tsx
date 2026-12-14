"use client";

// Galat di halaman aplikasi: navigasi tetap tampil karena boundary ini berada di dalam layout (app).
import { PanelGalat } from "@/components/app/panel-galat";

export default function Galat({ error, retry }: { error: unknown; retry: () => void }) {
  return <PanelGalat error={error} retry={retry} />;
}
