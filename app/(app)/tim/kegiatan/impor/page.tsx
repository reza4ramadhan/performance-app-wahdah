// Tim › Jadwal › Impor dari SIMAKPRO: koordinator (dan wakil) unit administrasi mengimpor RPKA departemen di
// bidangnya sendiri. Alur sama dengan Admin › Impor rencana; cakupan departemen dibatasi di server.

import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ImporRencana } from "@/components/app/impor-rencana";
import { Kepala, Kerangka } from "@/components/app/ui";
import { bidangImpor } from "@/lib/data/rencana";
import { wajibSesi } from "@/lib/sesi";

export const metadata: Metadata = { title: "Impor dari SIMAKPRO" };

export default function HalamanImporTim() {
  return (
    <div className="mx-auto max-w-4xl">
      <Kepala
        judul="Impor dari SIMAKPRO"
        sub="Unggah PDF RPKA departemen di bidang Anda. Kegiatan masuk sebagai rencana; konfirmasi tiap bulan di Jadwal: Jalan, Geser, Tunda, atau Batal."
        kembali="/tim/kegiatan"
      />
      <Suspense fallback={<Kerangka />}>
        <Isi />
      </Suspense>
    </div>
  );
}

async function Isi() {
  const bidang = bidangImpor(await wajibSesi());
  if (bidang !== null && !bidang.length) redirect("/?akses=ditolak");
  return <ImporRencana />;
}
