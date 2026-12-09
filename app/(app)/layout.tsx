import { Suspense } from "react";
import { Cangkang } from "@/components/app/cangkang";
import { PenandaMenyamar } from "@/components/app/penanda-menyamar";
import { labelAmanah } from "@/lib/amanah";
import { unitPendek } from "@/lib/tugas-saya";
import { getDb } from "@/lib/db";
import { tanggalPalingAwal } from "@/lib/data/batas";
import { paramIndikator } from "@/lib/data/ikp";
import { jumlahMengantre } from "@/lib/data/lencana";
import { indikatorAktif } from "@/lib/ikp/k1";
import { LABEL_PERAN_SISTEM, PERAN_MANUAL } from "@/lib/ikp/tipe";
import { hrefMenu, lencanaTab, menuUntuk } from "@/lib/menu";
import { bacaSesi } from "@/lib/sesi";
import { hariIni } from "@/lib/waktu";

export default function LayoutAplikasi({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={null}>
        <PenandaMenyamar />
      </Suspense>
      <div className="flex min-h-dvh">
        <Suspense fallback={<div className="hidden w-64 shrink-0 border-r border-border bg-card lg:block" />}>
          <Navigasi />
        </Suspense>
        <main className="pb-nav min-w-0 flex-1 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] lg:px-10 lg:pt-8">
          <div className="mx-auto w-full max-w-2xl lg:max-w-5xl">{children}</div>
        </main>
      </div>
    </>
  );
}

async function Navigasi() {
  const sesi = await bacaSesi();
  if (!sesi || sesi.harusGantiPassword) return null;
  const db = await getDb();
  const { grup, tabBawah, catat, mengambang } = menuUntuk(sesi);
  const [param, minTanggal, mengantre] = await Promise.all([
    paramIndikator(db),
    tanggalPalingAwal(db, sesi.pegawaiId, sesi.kantor),
    jumlahMengantre(sesi, hrefMenu(grup, tabBawah)),
  ]);
  // + Catat untuk semua penugasan yang punya indikator item (daftar gabungan, berlabel unit).
  const penugasan = sesi.amanahPn.map((p) => ({
    id: p.id,
    label: unitPendek(p.unitNama),
    indikator: indikatorAktif(p.peranKerja, param)
      .filter((d) => d.tipe === "item" && d.item && !d.otomatis)
      .map((d) => ({ kode: d.kode, pendek: d.pendek, nama: d.nama })),
  }));
  const utama = sesi.amanah;
  const amanah = utama ? labelAmanah(sesi.amanahPn.filter((p) => p.peranKerja === utama.peranKerja)) : null;
  const peranFungsi = PERAN_MANUAL.filter((x) => sesi.peran.has(x)).map((x) => LABEL_PERAN_SISTEM[x]);
  return (
    <Cangkang
      grup={grup}
      tabBawah={tabBawah}
      catat={catat}
      mengambang={mengambang}
      lencana={mengantre}
      lencanaTab={lencanaTab(tabBawah, grup, mengantre)}
      nama={sesi.nama}
      peran={[amanah, ...peranFungsi].filter(Boolean).join(" · ") || "Pegawai"}
      penugasan={penugasan.filter((p) => p.indikator.length)}
      hariIni={hariIni(sesi.kantor)}
      minTanggal={minTanggal}
    />
  );
}
