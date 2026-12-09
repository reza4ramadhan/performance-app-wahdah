"use client";

import { useState } from "react";
import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { kembalikanK3 } from "@/app/aksi/periode";
import { kelasTeks } from "./kolom";
import { useAksi } from "./use-aksi";

export function KembalikanK3({ id }: { id: string }) {
  const [buka, setBuka] = useState(false);
  const [catatan, setCatatan] = useState("");
  const { proses, jalankan } = useAksi();
  if (!buka)
    return (
      <Button size="sm" variant="outline" onClick={() => setBuka(true)}>
        <Undo2 className="size-4" /> Kembalikan
      </Button>
    );
  return (
    <div className="mt-2 w-full space-y-2">
      <textarea autoFocus value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={2} className={kelasTeks} placeholder="mis. Skor 5 untuk Inovatif perlu contoh yang lebih spesifik" aria-label="Catatan kalibrasi" />
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="destructive"
          disabled={proses || !catatan.trim()}
          onClick={() => jalankan(() => kembalikanK3(id, catatan))}
        >
          Kembalikan ke penilai
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setBuka(false)}>
          Batal
        </Button>
      </div>
    </div>
  );
}
