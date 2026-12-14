import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { DashboardKantor } from "@/components/app/dashboard-kantor";
import { Kerangka } from "@/components/app/ui";
import { wajibPeran } from "@/lib/sesi";

export const metadata: Metadata = { title: "Dashboard kantor" };

export default function HalamanKantor() {
  return (
    <Suspense fallback={<Kerangka />}>
      <Isi />
    </Suspense>
  );
}

async function Isi() {
  const sesi = await wajibPeran("waka", "kepala", "admin");
  // WaKa: dashboard kantor adalah berandanya (tab Kantor = "/").
  if (sesi.amanah?.peranKerja === "WAKA") redirect("/");
  return <DashboardKantor sesi={sesi} />;
}
