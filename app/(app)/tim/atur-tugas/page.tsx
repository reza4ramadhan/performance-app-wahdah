// Atur Tugas Staf (docs/rombak-v2/05 KR-5): set tugas per staf per bulan. Susunan bulan lalu otomatis berlanjut;
// ubah hanya staf yang dirotasi. Bulan ini: berlaku mulai besok.

import type { Metadata } from "next";
import { Suspense } from "react";
import { and, eq, inArray } from "drizzle-orm";
import { CalendarDays } from "lucide-react";
import { ChipFilter } from "@/components/app/filter";
import { BarisAturStaf } from "@/components/app/set-tugas";
import { Kepala, Kerangka, Kosong } from "@/components/app/ui";
import { koordinatorAtauWakil } from "@/lib/akses";
import { getDb, schema as s } from "@/lib/db";
import { stafRutin } from "@/lib/data/set-tugas";
import { unitRutin } from "@/lib/data/tim-rutin";
import { rentangPasang, setBerlaku } from "@/lib/set-tugas";
import { wajibSesi } from "@/lib/sesi";
import { hariIni, labelPeriode, labelTanggal, periodeDari, tambahHari } from "@/lib/waktu";

export const metadata: Metadata = { title: "Atur Tugas Staf" };

export default function HalamanAturTugas(props: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <div className="mx-auto max-w-xl">
      <Kepala judul="Atur Tugas Staf" kembali="/?segmen=tim" />
      <Suspense fallback={<Kerangka />}>
        <Isi searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Isi({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sesi = await wajibSesi();
  const sp = await searchParams;
  const unit = unitRutin(sesi);
  if (!unit.length) return <Kosong ikon={CalendarDays} judul="Khusus koordinator unit tugas rutin" />;
  const bulan: "ini" | "depan" = sp.bulan === "ini" ? "ini" : "depan";
  const db = await getDb();
  const today = hariIni(sesi.kantor);
  const { periode, mulai: acuan } = rentangPasang(bulan, today);
  const unitIds = unit.map((u) => u.unitId);
  const [staf, set] = await Promise.all([
    stafRutin(db, unitIds, periodeDari(today)),
    db.select({ id: s.setTugas.id, nama: s.setTugas.nama, unitId: s.setTugas.unitId }).from(s.setTugas).where(and(inArray(s.setTugas.unitId, unitIds), eq(s.setTugas.aktif, true))).orderBy(s.setTugas.nama),
  ]);
  const milik = staf.filter((x) => koordinatorAtauWakil(sesi, x.koordinatorId) && x.pegawaiId !== sesi.pegawaiId);
  const pasang = milik.length ? await db.select().from(s.setTugasStaf).where(inArray(s.setTugasStaf.penugasanId, milik.map((x) => x.penugasanId))) : [];
  const nama = new Map(set.map((x) => [x.id, x.nama]));

  return (
    <div className="space-y-3">
      <ChipFilter
        pilihan={[
          { nilai: "ini", label: "Bulan ini" },
          { nilai: "depan", label: "Bulan depan" },
        ]}
        aktif={bulan}
        href={(v) => `/tim/atur-tugas?bulan=${v}`}
      />
      <p className="text-sm font-semibold text-heading">
        {labelPeriode(periode)}
        {bulan === "ini" && <span className="font-normal text-muted-foreground"> · mulai besok, {labelTanggal(acuan)}</span>}
      </p>
      <p className="rounded-xl bg-muted px-3 py-2.5 text-[13px] text-muted-foreground">
        Pengaturan bulan sebelumnya <strong className="text-heading">berlanjut otomatis</strong>. Satu staf boleh memakai beberapa set. Ketuk nama staf yang dirotasi untuk mengubah{bulan === "ini" ? "; berlaku mulai besok sampai akhir bulan" : ""}.
      </p>
      {milik.length ? (
        <ul className="overflow-hidden rounded-2xl border border-border bg-card">
          {milik.map((x) => {
            const p = pasang.filter((q) => q.penugasanId === x.penugasanId);
            const kini = setBerlaku(p, acuan);
            const sebelum = setBerlaku(p, tambahHari(acuan, -1));
            const berubah = kini.length !== sebelum.length || kini.some((id) => !sebelum.includes(id));
            const label = (ids: string[]) => (ids.length ? ids.map((id) => nama.get(id) ?? "set nonaktif").join(" + ") : "tanpa set");
            return (
              <li key={x.penugasanId} className="border-b border-border/60 last:border-0">
                <BarisAturStaf
                  key={`${x.penugasanId}-${bulan}-${kini.join(",")}`}
                  penugasanId={x.penugasanId}
                  nama={x.nama}
                  set={set.filter((y) => y.unitId === x.unitId)}
                  nilai={kini}
                  bulan={bulan}
                  catatan={berubah ? `Berubah dari ${label(sebelum)}` : null}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <Kosong ikon={CalendarDays} judul="Belum ada staf tugas rutin" />
      )}
      {!set.length && <p className="text-sm text-muted-foreground">Buat set tugas lebih dulu di menu Set Tugas.</p>}
    </div>
  );
}
