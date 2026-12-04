import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { asc, ilike, or } from "drizzle-orm";
import { ChevronRight, Search } from "lucide-react";
import { FormAksi, Galat } from "@/components/app/form-aksi";
import { Avatar, Kartu, Kepala, Kerangka, Lencana } from "@/components/app/ui";
import { PilihCari } from "@/components/app/pilih-cari";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { tambahPegawai } from "@/app/aksi/admin";
import { setujuiNoHp, tolakNoHp } from "@/app/aksi/daftar-hp";
import { calonPegawai, daftarPengajuan, sarankanPegawai } from "@/lib/daftar-hp";
import { getDb, schema as s } from "@/lib/db";
import { kelompokkan } from "@/lib/format";
import { LABEL_PERAN_SISTEM, OPSI_KANTOR, OPSI_STATUS_KEPEGAWAIAN, PERAN_MANUAL } from "@/lib/ikp/tipe";
import { wajibPeran } from "@/lib/sesi";

export const metadata: Metadata = { title: "Pegawai & akun" };

export default function HalamanAdminPegawai(props: PageProps<"/admin/pegawai">) {
  return (
    <>
      <Kepala judul="Pegawai & akun" kembali="/tim" sub="Login memakai NIP (atau No. HP bila NIP kosong). Akun baru wajib mengganti password saat login pertama." />
      <Suspense fallback={<Kerangka />}>
        <Isi searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Isi({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await wajibPeran("admin");
  const q = String((await searchParams).q ?? "").trim();
  const db = await getDb();
  const [pegawai, peran, pengajuan, calon] = await Promise.all([
    db
      .select()
      .from(s.pegawai)
      .where(q ? or(ilike(s.pegawai.nama, `%${q}%`), ilike(s.pegawai.nip, `%${q}%`), ilike(s.pegawai.noHp, `%${q}%`)) : undefined)
      .orderBy(asc(s.pegawai.nama)),
    db.select().from(s.peranSistem),
    daftarPengajuan(db),
    calonPegawai(db),
  ]);
  const peranPer = kelompokkan(peran, (p) => p.pegawaiId);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
      <section className="order-2 lg:order-1">
        {pengajuan.length > 0 && (
          <Kartu className="mb-4 border-gold-400/50">
            <h2 className="text-[15px] font-semibold text-heading">Pengajuan No. HP · {pengajuan.length}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Nomor sudah diverifikasi lewat kode WhatsApp. Pilih pegawai yang sesuai (disarankan dari kecocokan nama) dan pastikan nomor itu memang miliknya: setelah disetujui, nomor ini bisa dipakai untuk masuk dan membuat password.
            </p>
            <ul className="mt-3 divide-y divide-border/70">
              {pengajuan.map((a) => (
                <li key={a.noHp} className="py-3">
                  <div className="flex items-center gap-3">
                    <Avatar nama={a.nama} ukuran="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-heading">{a.nama}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        <span className="font-medium text-heading">{a.noHp}</span> · diajukan {a.diajukan.toLocaleDateString("id-ID", { day: "numeric", month: "short" })}
                      </span>
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-start gap-2">
                    <FormAksi aksi={setujuiNoHp.bind(null, a.noHp)} tombol="Setujui" className="flex min-w-0 flex-1 flex-wrap items-start gap-2 [&>button]:mt-0">
                      <span className="min-w-48 flex-1">
                        <PilihCari name="pegawaiId" opsi={calon} nilaiAwal={sarankanPegawai(a.nama, calon)} kosong={null} placeholder="Pilih pegawai pemilik nomor" required aria-label={`Pegawai pemilik ${a.noHp}`} />
                        <Galat nama="pegawaiId" />
                      </span>
                    </FormAksi>
                    <FormAksi aksi={tolakNoHp.bind(null, a.noHp)} tombol="Tolak" varian="outline" className="[&>button]:mt-0" konfirmasi={`Tolak pengajuan ${a.nama} (${a.noHp})?`} />
                  </div>
                </li>
              ))}
            </ul>
          </Kartu>
        )}
        <Form action="/admin/pegawai" className="relative mb-3">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" type="search" defaultValue={q} placeholder="Cari nama, NIP, atau No. HP" className="pl-10" aria-label="Cari pegawai" />
        </Form>
        <p className="mb-2 text-sm text-muted-foreground">{pegawai.length} pegawai</p>
        <ul className="space-y-2">
          {pegawai.map((p) => (
            <li key={p.id}>
              <Link href={`/admin/pegawai/${p.id}`} className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card p-3.5 hover:border-primary/30">
                <Avatar nama={p.nama} ukuran="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-heading">{p.nama}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {p.nip ?? p.noHp} · {p.statusKepegawaian} · {p.kantor === "jakarta" ? "Jakarta" : "Makassar"}
                  </span>
                </span>
                <span className="hidden flex-wrap justify-end gap-1 sm:flex">
                  {!p.aktif && <Lencana nada="flame">Nonaktif</Lencana>}
                  {(peranPer.get(p.id) ?? []).map((r) => (
                    <Lencana key={r.peran} nada="brand">
                      {LABEL_PERAN_SISTEM[r.peran]}
                    </Lencana>
                  ))}
                </span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <Kartu className="order-1 lg:order-2 lg:sticky lg:top-8">
        <h2 className="text-[15px] font-semibold text-heading">Tambah pegawai</h2>
        <FormAksi aksi={tambahPegawai} tombol="Buat pegawai & akun" tombolPenuh pesanTetap className="mt-3 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-heading">Nama lengkap</span>
            <Input name="nama" required />
            <Galat nama="nama" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">NIP</span>
              <Input name="nip" inputMode="numeric" />
              <Galat nama="nip" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">No. HP</span>
              <Input name="noHp" inputMode="tel" placeholder="08…" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">Status</span>
              <PilihCari name="statusKepegawaian" opsi={OPSI_STATUS_KEPEGAWAIAN} nilaiAwal="Kontrak" kosong={null} required />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">Kantor</span>
              <PilihCari name="kantor" opsi={OPSI_KANTOR} nilaiAwal="makassar" kosong={null} required />
            </label>
          </div>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-heading">Peran fungsi</legend>
            <p className="mb-1.5 text-xs text-muted-foreground">Koordinator, Wakil Kepala Kantor, dan Kepala Kantor otomatis mengikuti Penugasan.</p>
            <div className="grid grid-cols-2 gap-x-3">
              {PERAN_MANUAL.map((p) => (
                <label key={p} className="flex min-h-10 items-center gap-2 text-sm">
                  <Checkbox name="peran" value={p} className="size-5" /> {LABEL_PERAN_SISTEM[p]}
                </label>
              ))}
            </div>
          </fieldset>
        </FormAksi>
      </Kartu>
    </div>
  );
}
