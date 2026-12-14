"use client";

// Galat di halaman masuk / lupa password: kembali ke halaman masuk, bukan beranda.
import { PanelGalat } from "@/components/app/panel-galat";

export default function Galat({ error, retry }: { error: unknown; retry: () => void }) {
  return <PanelGalat error={error} retry={retry} beranda="/masuk" />;
}
