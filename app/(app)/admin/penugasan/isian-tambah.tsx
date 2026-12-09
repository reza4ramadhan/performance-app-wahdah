"use client";

// Isian form Tambah penugasan. Bobot % hanya muncul bila pegawai terpilih sudah punya penugasan
// lain di periode ini (rangkap): bobot hanya berpengaruh pada K1 gabungan beberapa penugasan.

import { useState } from "react";
import { Galat } from "@/components/app/form-aksi";
import { PilihCari } from "@/components/app/pilih-cari";
import { Input } from "@/components/ui/input";
import { PeranUnit } from "./peran-unit";

export function IsianTambah({
  pegawai,
  peran,
  unit,
  periode,
  sudahBertugas,
}: {
  pegawai: { id: string; nama: string }[];
  peran: { nilai: string; label: string }[];
  unit: { id: string; nama: string }[];
  periode: string;
  /** Pegawai yang sudah punya penugasan berlaku di periode ini. */
  sudahBertugas: string[];
}) {
  const [pegawaiId, setPegawaiId] = useState("");
  const rangkap = sudahBertugas.includes(pegawaiId);

  return (
    <>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-heading">Pegawai</span>
        <PilihCari name="pegawaiId" opsi={pegawai} nilaiAwal={null} kosong="Pilih pegawai…" saatBerubah={setPegawaiId} />
        <Galat nama="pegawaiId" />
      </label>
      <PeranUnit peran={peran} unit={unit} />
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-heading">Koordinator (verifikator & penilai K3)</span>
        <PilihCari name="koordinatorId" opsi={pegawai} nilaiAwal={null} kosong="Otomatis" />
        <span className="mt-1 block text-xs text-muted-foreground">Otomatis: SBK → KSBK bidangnya; KSBK/KU → WaKa unitnya. KSBK yang juga SBK di bidangnya boleh menjadi koordinator dirinya; K3-nya dinilai WaKa.</span>
        <Galat nama="koordinatorId" />
      </label>
      <div className={rangkap ? "grid grid-cols-3 gap-3" : "grid grid-cols-2 gap-3"}>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-heading">Mulai</span>
          <Input name="periodeMulai" type="month" defaultValue={periode} required />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-heading">Selesai</span>
          <Input name="periodeSelesai" type="month" />
        </label>
        {rangkap && (
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-heading">Bobot %</span>
            <Input name="bobotAlokasi" type="number" min={1} max={100} />
          </label>
        )}
      </div>
      {rangkap && <p className="text-xs text-muted-foreground">Pegawai ini sudah punya penugasan lain. Bobot % diisi bila ada keputusan tertulis pembagian beban (mis. 60/40); kosongkan untuk rata-rata biasa.</p>}
    </>
  );
}
