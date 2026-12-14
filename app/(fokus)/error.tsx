"use client";

// Galat di layar fokus (mis. mode periksa).
import { PanelGalat } from "@/components/app/panel-galat";

export default function Galat({ error, retry }: { error: unknown; retry: () => void }) {
  return <PanelGalat error={error} retry={retry} />;
}
