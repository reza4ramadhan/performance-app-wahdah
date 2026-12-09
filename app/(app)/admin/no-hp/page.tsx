import type { Metadata } from "next";
import { Suspense } from "react";
import { FormAksi, Galat } from "@/components/app/form-aksi";
import { Avatar, Kartu, Kepala, Kerangka } from "@/components/app/ui";
import { PilihCari } from "@/components/app/pilih-cari";
import { setujuiNoHp, tolakNoHp } from "@/app/aksi/daftar-hp";
import { calonPegawai, daftarPengajuan, sarankanPegawai } from "@/lib/daftar-hp";
import { getDb } from "@/lib/db";
import { wajibPeran } from "@/lib/sesi";
import { labelTanggal, tanggalLokal } from "@/lib/waktu";

export const metadata: Metadata = { title: "Pengajuan No. HP" };

export default function HalamanPengajuanNoHp() {
  return (
    <>
      <Kepala
        judul="Pengajuan No. HP"
        kembali="/tim"
        sub="Pegawai yang No. HP-nya belum terdaftar mengajukan nomor lewat halaman masuk (nama + No. HP, sudah diverifikasi dengan kode WhatsApp). Setelah disetujui, nomor itu bisa dipakai untuk masuk dan membuat password."
      />
      <Suspense fallback={<Kerangka />}>
        <Isi />
      </Suspense>
    </>
  );
}

async function Isi() {
  const sesi = await wajibPeran("admin");
  const db = await getDb();
  const [pengajuan, calon] = await Promise.all([daftarPengajuan(db), calonPegawai(db)]);
  const opsi = calon.map((c) => ({ id: c.id, nama: c.keterangan ? `${c.nama} — ${c.keterangan}` : c.nama }));

  if (!pengajuan.length) {
    return (
      <Kartu className="max-w-2xl">
        <p className="text-sm text-muted-foreground">Belum ada pengajuan. Pegawai bisa mengajukan lewat tautan &ldquo;Daftarkan No. HP&rdquo; di halaman masuk.</p>
      </Kartu>
    );
  }

  return (
    <Kartu className="max-w-2xl">
      <p className="text-sm text-muted-foreground">
        Pilih pegawai yang sesuai (sudah disarankan dari kecocokan nama) dan pastikan nomor itu memang miliknya sebelum menyetujui. Semua pegawai aktif bisa dipilih: bila pegawai itu sudah punya No. HP, nomor lamanya diganti; bila belum punya akun, akun dibuat otomatis.
      </p>
      <ul className="mt-3 divide-y divide-border/70">
        {pengajuan.map((a) => (
          <li key={a.noHp} className="py-3">
            <div className="flex items-center gap-3">
              <Avatar nama={a.nama} ukuran="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-heading">{a.nama}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  <span className="font-medium text-heading">{a.noHp}</span> · diajukan {labelTanggal(tanggalLokal(a.diajukan, sesi.kantor))}
                </span>
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-start gap-2">
              <FormAksi aksi={setujuiNoHp.bind(null, a.noHp)} tombol="Setujui" className="flex min-w-0 flex-1 flex-wrap items-start gap-2 [&>button]:mt-0">
                <span className="min-w-48 flex-1">
                  <PilihCari name="pegawaiId" opsi={opsi} nilaiAwal={sarankanPegawai(a.nama, calon)} kosong={null} placeholder="Pilih pegawai pemilik nomor" required aria-label={`Pegawai pemilik ${a.noHp}`} />
                  <Galat nama="pegawaiId" />
                </span>
              </FormAksi>
              <FormAksi aksi={tolakNoHp.bind(null, a.noHp)} tombol="Tolak" varian="outline" className="[&>button]:mt-0" konfirmasi={`Tolak pengajuan ${a.nama} (${a.noHp})?`} />
            </div>
          </li>
        ))}
      </ul>
    </Kartu>
  );
}
