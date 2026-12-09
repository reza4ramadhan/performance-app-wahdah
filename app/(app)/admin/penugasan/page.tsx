import type { Metadata } from "next";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { CalendarX2, Trash2 } from "lucide-react";
import { ChipFilter } from "@/components/app/filter";
import { FormAksi, Galat } from "@/components/app/form-aksi";
import { PilihCari } from "@/components/app/pilih-cari";
import { TombolAksi } from "@/components/app/tombol-aksi";
import { Kartu, Kepala, Kerangka, Lencana } from "@/components/app/ui";
import { Input } from "@/components/ui/input";
import { akhiriPenugasan, hapusPenugasan, tambahPenugasan, ubahPenugasan } from "@/app/aksi/admin";
import { getDb, schema as s } from "@/lib/db";
import { penilaiK3 } from "@/lib/akses";
import { kondisiPenugasanBerlaku } from "@/lib/data/kondisi";
import { petaWaka } from "@/lib/data/unit";
import { kelompokkan } from "@/lib/format";
import { LABEL_PERAN_KERJA, PERAN_KERJA } from "@/lib/ikp/tipe";
import { wajibPeran } from "@/lib/sesi";
import { leluhurDari, urutNama } from "@/lib/unit";
import { FilterUnit } from "./filter-unit";
import { PeranUnit } from "./peran-unit";
import { hariIni, labelPeriode, periodeBerikut, periodeDari } from "@/lib/waktu";

export const metadata: Metadata = { title: "Penugasan" };

export default function HalamanPenugasan(props: PageProps<"/admin/penugasan">) {
  return (
    <>
      <Kepala judul="Penugasan" kembali="/tim" sub="Satu peran di satu unit, berlaku per periode. Koordinator = verifikator item dan penilai K3 penugasan itu (rangkap jabatan: K3 naik ke WaKa). Bobot alokasi diisi bila ada keputusan tertulis (mis. 60/40)." />
      <Suspense fallback={<Kerangka />}>
        <Isi searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Isi({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sesi = await wajibPeran("admin");
  const kini = periodeDari(hariIni(sesi.kantor));
  const sp = await searchParams;
  const pilihan = [periodeBerikut(kini, -1), kini, periodeBerikut(kini, 1)];
  const periode = pilihan.includes(String(sp.periode)) ? String(sp.periode) : kini;
  const db = await getDb();
  const koord = alias(s.pegawai, "koord");
  const [rows, pegawai, unit, waka] = await Promise.all([
    db
      .select({ pn: s.penugasan, nama: s.pegawai.nama, unit: s.unit.nama, koordinator: koord.nama })
      .from(s.penugasan)
      .innerJoin(s.pegawai, eq(s.pegawai.id, s.penugasan.pegawaiId))
      .innerJoin(s.unit, eq(s.unit.id, s.penugasan.unitId))
      .leftJoin(koord, eq(koord.id, s.penugasan.koordinatorId))
      .where(kondisiPenugasanBerlaku(periode))
      .orderBy(asc(s.unit.nama), asc(s.pegawai.nama)),
    db.select({ id: s.pegawai.id, nama: s.pegawai.nama }).from(s.pegawai).where(eq(s.pegawai.aktif, true)).orderBy(asc(s.pegawai.nama)),
    db.select({ id: s.unit.id, nama: s.unit.nama, jenis: s.unit.jenis, indukId: s.unit.indukId }).from(s.unit),
    petaWaka(db),
  ]);
  const namaPegawai = new Map(pegawai.map((p) => [p.id, p.nama]));
  // Urutan nomor: 1., 1.1, 2., …, 10. (bukan 1., 10., 2.).
  unit.sort((a, b) => urutNama(a.nama, b.nama));
  // Unit tingkat atas A–R: bidang kerja (A–M) plus unit pendukung & staf khusus (N–R).
  const bidang = unit.filter((u) => u.jenis === "bidang" || u.jenis === "unit_pendukung" || u.jenis === "staf_khusus");
  const skuo = unit.filter((u) => u.jenis === "skuo");
  const skuoAktif = skuo.find((u) => u.id === sp.skuo)?.id ?? "";
  const bidangAktif = skuo.find((u) => u.id === skuoAktif)?.indukId ?? bidang.find((u) => u.id === sp.bidang)?.id ?? "";
  const saring = skuoAktif || bidangAktif;
  const leluhur = leluhurDari(unit);
  const opsiPeran = PERAN_KERJA.map((p) => ({ nilai: p, label: `${p} · ${LABEL_PERAN_KERJA[p]}` }));
  const tampil = saring ? rows.filter((r) => leluhur.get(r.pn.unitId)?.has(saring)) : rows;
  // Dalam tiap unit: pimpinan/koordinator dulu, lalu wakil koordinator, lalu anggota (urut nama).
  const tingkat = (pn: (typeof rows)[number]["pn"]) =>
    pn.peranKerja === "KAKAN" ? 0 : pn.peranKerja === "WAKA" ? 1 : pn.peranKerja === "KSBK" || pn.peranKerja === "KU" ? 2 : pn.wakil ? 3 : 4;
  const perUnit = new Map(
    [...kelompokkan(tampil, (r) => r.unit)]
      .sort(([a], [b]) => urutNama(a, b))
      .map(([u, xs]) => [u, [...xs].sort((a, b) => tingkat(a.pn) - tingkat(b.pn) || a.nama.localeCompare(b.nama, "id"))] as const),
  );
  const pilihPegawai = (nama: string, nilai?: string | null, kosong = "—") => <PilihCari name={nama} opsi={pegawai} nilaiAwal={nilai} kosong={kosong} />;

  return (
    <>
      <ChipFilter pilihan={pilihan.map((p) => ({ nilai: p, label: labelPeriode(p) }))} aktif={periode} href={(v) => `/admin/penugasan?${new URLSearchParams({ periode: v, ...(bidangAktif && { bidang: bidangAktif }), ...(skuoAktif && { skuo: skuoAktif }) })}`} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <section className="order-2 space-y-4 lg:order-1">
          <FilterUnit bidang={bidang} skuo={skuo} periode={periode} bidangAktif={bidangAktif} skuoAktif={skuoAktif} />
          {!perUnit.size && <p className="rounded-2xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">{saring ? "Belum ada penugasan di unit ini" : "Belum ada penugasan"} pada {labelPeriode(periode)}.</p>}
          {[...perUnit].map(([u, xs]) => (
            <div key={u}>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {u} · {xs.length}
              </h2>
              <ul className="space-y-2">
                {xs.map(({ pn, nama, koordinator }) => (
                  <li key={pn.id}>
                    <details className="rounded-2xl border border-border/70 bg-card">
                      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-heading">{nama}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {pn.wakil ? "Wakil Koordinator" : LABEL_PERAN_KERJA[pn.peranKerja]} · koordinator {koordinator ?? "—"}
                          </span>
                        </span>
                        {pn.bobotAlokasi && <Lencana nada="brand">{pn.bobotAlokasi}%</Lencana>}
                        {!pn.koordinatorId && pn.peranKerja !== "KAKAN" && pn.peranKerja !== "WAKA" && <Lencana nada="gold">Tanpa koordinator</Lencana>}
                        {pn.koordinatorId === pn.pegawaiId &&
                          (() => {
                            const penilai = penilaiK3(pn, waka.get(pn.unitId) ?? null);
                            return penilai ? <Lencana nada="brand">Rangkap · K3 oleh {namaPegawai.get(penilai) ?? "WaKa"}</Lencana> : <Lencana nada="flame">Tanpa penilai K3</Lencana>;
                          })()}
                      </summary>
                      <div className="space-y-3 border-t border-border px-4 pb-4">
                        {/* key: muat ulang isian setelah tersimpan (nilai awal ikut berubah). */}
                        <FormAksi
                          key={[pn.peranKerja, pn.unitId, pn.koordinatorId, pn.periodeMulai, pn.periodeSelesai, pn.bobotAlokasi, pn.wakil].join("|")}
                          aksi={ubahPenugasan.bind(null, pn.id)}
                          tombol="Simpan perubahan"
                          className="mt-3 space-y-3"
                        >
                          <PeranUnit peran={opsiPeran} unit={unit} peranAwal={pn.peranKerja} unitAwal={pn.unitId} wakilAwal={pn.wakil} />
                          <label className="block">
                            <span className="mb-1.5 block text-sm font-medium text-heading">Koordinator</span>
                            {pilihPegawai("koordinatorId", pn.koordinatorId, "Otomatis")}
                            <Galat nama="koordinatorId" />
                          </label>
                          <div className="grid grid-cols-3 gap-3">
                            <label className="block">
                              <span className="mb-1.5 block text-sm font-medium text-heading">Mulai</span>
                              <Input name="periodeMulai" type="month" defaultValue={pn.periodeMulai} required />
                            </label>
                            <label className="block">
                              <span className="mb-1.5 block text-sm font-medium text-heading">Selesai</span>
                              <Input name="periodeSelesai" type="month" defaultValue={pn.periodeSelesai ?? ""} />
                              <Galat nama="periodeSelesai" />
                            </label>
                            <label className="block">
                              <span className="mb-1.5 block text-sm font-medium text-heading">Bobot %</span>
                              <Input name="bobotAlokasi" type="number" min={1} max={100} defaultValue={pn.bobotAlokasi ?? ""} />
                            </label>
                          </div>
                        </FormAksi>
                        <p className="text-xs text-muted-foreground">
                          Berlaku {labelPeriode(pn.periodeMulai)} – {pn.periodeSelesai ? labelPeriode(pn.periodeSelesai) : "sekarang"}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {!pn.periodeSelesai && (
                            <TombolAksi aksi={akhiriPenugasan.bind(null, pn.id, periode)} konfirmasi={`Akhiri penugasan ini setelah ${labelPeriode(periode)}?`} ukuran="sm">
                              <CalendarX2 className="size-4" /> Akhiri setelah {labelPeriode(periode)}
                            </TombolAksi>
                          )}
                          <TombolAksi aksi={hapusPenugasan.bind(null, pn.id)} konfirmasi={`Hapus penugasan ${nama} di ${u}? Hanya untuk salah input.`} ukuran="sm" varian="ghost" className="text-destructive">
                            <Trash2 className="size-4" /> Hapus
                          </TombolAksi>
                        </div>
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <Kartu className="order-1 lg:order-2 lg:sticky lg:top-8">
          <h2 className="text-[15px] font-semibold text-heading">Tambah penugasan</h2>
          <FormAksi aksi={tambahPenugasan} tombol="Tambah" tombolPenuh className="mt-3 space-y-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">Pegawai</span>
              {pilihPegawai("pegawaiId", null, "Pilih pegawai…")}
              <Galat nama="pegawaiId" />
            </label>
            <PeranUnit peran={opsiPeran} unit={unit} />
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">Koordinator (verifikator & penilai K3)</span>
              {pilihPegawai("koordinatorId", null, "Otomatis")}
              <span className="mt-1 block text-xs text-muted-foreground">Otomatis: SBK → KSBK bidangnya; KSBK/KU → WaKa unitnya. KSBK yang juga SBK di bidangnya boleh menjadi koordinator dirinya; K3-nya dinilai WaKa.</span>
              <Galat nama="koordinatorId" />
            </label>
            <div className="grid grid-cols-3 gap-3">
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-heading">Mulai</span>
                <Input name="periodeMulai" type="month" defaultValue={periode} required />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-heading">Selesai</span>
                <Input name="periodeSelesai" type="month" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-heading">Bobot %</span>
                <Input name="bobotAlokasi" type="number" min={1} max={100} />
              </label>
            </div>
          </FormAksi>
        </Kartu>
      </div>
    </>
  );
}
