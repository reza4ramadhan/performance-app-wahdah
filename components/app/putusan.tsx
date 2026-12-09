"use client";

// Tombol Setujui / Tolak (alasan wajib) untuk satu atau beberapa baris: item, jadwal tugas, usulan tugas.

import { useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HasilAksi } from "@/lib/aksi";
import { kelasTeks } from "./kolom";
import { useAksi } from "./use-aksi";

export type AksiPutusan = (ids: string[], keputusan: "setuju" | "tolak", alasan?: string) => Promise<HasilAksi>;

export function Putusan({
  ids,
  aksi,
  labelSetuju = "Setujui",
  labelTolak = "Tolak",
  labelKirimTolak = "Tolak",
  contohAlasan,
  alasanCepat = [],
}: {
  ids: string[];
  aksi: AksiPutusan;
  labelSetuju?: string;
  labelTolak?: string;
  /** Label tombol kirim penolakan. */
  labelKirimTolak?: string;
  /** Placeholder isian alasan. */
  contohAlasan: string;
  /** Alasan siap pilih di bawah isian. */
  alasanCepat?: readonly string[];
}) {
  const [tolak, setTolak] = useState(false);
  const [alasan, setAlasan] = useState("");
  const { proses, jalankan } = useAksi();
  const kirim = (k: "setuju" | "tolak") =>
    jalankan(
      () => aksi(ids, k, alasan),
      () => {
        setTolak(false);
        setAlasan("");
      },
    );

  if (tolak)
    return (
      <div className="space-y-2">
        <textarea autoFocus value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} placeholder={contohAlasan} className={kelasTeks} aria-label="Alasan penolakan" />
        {alasanCepat.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {alasanCepat.map((a) => (
              <button key={a} type="button" onClick={() => setAlasan(a)} className="min-h-9 rounded-full border border-border px-3 text-xs font-medium hover:border-primary/40">
                {a}
              </button>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="destructive" className="flex-1" disabled={proses || !alasan.trim()} onClick={() => kirim("tolak")}>
            {labelKirimTolak}
          </Button>
          <Button variant="outline" onClick={() => setTolak(false)}>
            Batal
          </Button>
        </div>
      </div>
    );

  return (
    <div className="flex gap-2">
      <Button className="flex-1" disabled={proses || !ids.length} onClick={() => kirim("setuju")}>
        <Check className="size-4" /> {labelSetuju}
      </Button>
      <Button variant="outline" className="flex-1" disabled={proses || !ids.length} onClick={() => setTolak(true)}>
        <X className="size-4" /> {labelTolak}
      </Button>
    </div>
  );
}
