// Admin › Impor rencana (docs/rombak-v2/04 Keputusan: rencana SIMAK/RKA diimpor Admin setahun sekali).

import type { Metadata } from "next";
import { Suspense } from "react";
import { ImporRencana } from "@/components/app/impor-rencana";
import { Kepala, Kerangka } from "@/components/app/ui";
import { wajibPeran } from "@/lib/sesi";

export const metadata: Metadata = { title: "Impor rencana" };

export default function HalamanImporRencana() {
  return (
    <div className="max-w-4xl">
      <Kepala judul="Impor rencana tahunan" sub="Rencana kegiatan dari RPKA SIMAK. Koordinator mengonfirmasi setiap kegiatan tiap bulan: Jalan, Geser, Tunda, atau Batal." />
      <Suspense fallback={<Kerangka />}>
        <Isi />
      </Suspense>
    </div>
  );
}

async function Isi() {
  await wajibPeran("admin");
  return <ImporRencana />;
}
