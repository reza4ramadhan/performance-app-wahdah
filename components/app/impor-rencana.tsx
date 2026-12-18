"use client";

// Impor rencana tahunan (Admin): unggah RPKA PDF cetakan SIMAK → pratinjau → simpan sebagai rencana kegiatan.

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { imporRpka, lihatRpka, type HasilPratinjauRencana } from "@/app/aksi/rencana";
import { labelTanggal } from "@/lib/waktu";
import { cn } from "@/lib/utils";
import { Kartu, Lencana } from "./ui";

export function ImporRencana() {
  const form = useRef<HTMLFormElement>(null);
  const [hasil, setHasil] = useState<HasilPratinjauRencana | null>(null);
  const [departemenId, setDepartemenId] = useState("");
  const [proses, mulai] = useTransition();
  const router = useRouter();

  const kirim = (aksi: "lihat" | "simpan", dep = departemenId) => {
    if (!form.current) return;
    const fd = new FormData(form.current);
    fd.set("departemenId", dep);
    mulai(async () => {
      // Galat yang lolos dari aksi (koneksi putus, tab dari versi sebelum deploy) jangan sampai ke error boundary:
      // di dalam transition, galat itu mengganti seluruh halaman. Tampilkan sebagai toast saja.
      try {
        if (aksi === "lihat") {
          const r = await lihatRpka(fd);
          setHasil(r);
          if (r.ok) setDepartemenId(r.pilih?.id ?? "");
          else toast.error(r.pesan);
          return;
        }
        const r = await imporRpka(fd);
        if (r.ok) {
          toast.success(r.pesan);
          const ulang = await lihatRpka(fd);
          setHasil(ulang);
          router.refresh();
        } else toast.error(r.pesan);
      } catch (e) {
        console.error("[impor-rpka]", e);
        toast.error("Gagal memproses RPKA. Muat ulang halaman lalu coba lagi. Bila terus berulang, hubungi Admin.");
      }
    });
  };

  const baris = hasil?.ok ? hasil.baris : [];
  const baru = baris.filter((b) => b.keadaan === "baru");
  const lewat = baris.filter((b) => b.keadaan === "lewat").length;
  const sudah = baris.filter((b) => b.keadaan === "sudah-ada").length;

  return (
    <div className="space-y-4">
      <Kartu>
        <form ref={form} onSubmit={(e) => (e.preventDefault(), kirim("lihat"))} className="flex flex-wrap items-center gap-3">
          <input name="berkas" type="file" accept="application/pdf,.pdf" required className="min-w-0 flex-1 text-sm" onChange={() => setHasil(null)} />
          <Button type="submit" disabled={proses}>
            <FileUp className="size-4" /> {proses && !hasil ? "Membaca…" : "Baca RPKA"}
          </Button>
        </form>
        <p className="mt-2 text-xs text-muted-foreground">
          PDF &quot;Rancangan Program Kerja, Kegiatan, dan Anggaran&quot; dari SIMAK, satu departemen per berkas. Rentang ≤ 31 hari menjadi satu kegiatan; rentang lebih panjang dipecah per bulan;
          tanggal 1 Januari masuk &quot;belum dijadwalkan&quot;; belanja &gt; 0 berarti butuh SPP &amp; SPB.
        </p>
      </Kartu>

      {hasil?.ok && (
        <>
          <Kartu className="space-y-3">
            <div>
              <p className="text-xs text-muted-foreground">
                {hasil.judul} · Tahun anggaran {hasil.tahun} · {hasil.jumlahBarisRpka} baris RPKA
              </p>
              <label className="mt-2 block">
                <span className="mb-1.5 block text-sm font-semibold text-heading">Departemen tujuan</span>
                <select
                  value={departemenId}
                  onChange={(e) => {
                    setDepartemenId(e.target.value);
                    kirim("lihat", e.target.value);
                  }}
                  className={cn("h-11 w-full rounded-xl border bg-card px-3 text-sm", departemenId ? "border-input" : "border-flame-500")}
                >
                  <option value="">Pilih departemen…</option>
                  {hasil.departemen.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.bidangNama} › {d.nama}
                    </option>
                  ))}
                </select>
                {!hasil.pilih && <span className="mt-1 block text-xs text-flame-600">Nama di RPKA tidak cocok otomatis dengan departemen mana pun. Pilih manual.</span>}
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Lencana nada="brand">{baru.filter((b) => b.tanggal).length} rencana baru</Lencana>
              <Lencana nada="gold">{baru.filter((b) => !b.tanggal).length} belum dijadwalkan</Lencana>
              {lewat > 0 && <Lencana>{lewat} tanggal sudah lewat (dilewati)</Lencana>}
              {sudah > 0 && <Lencana nada="mint">{sudah} sudah diimpor</Lencana>}
            </div>
            <Button className="w-full" size="lg" disabled={proses || !departemenId || !baru.length} onClick={() => kirim("simpan")}>
              {proses ? "Memproses…" : `Simpan ${baru.length} rencana`}
            </Button>
          </Kartu>

          <div className="overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Tanggal</th>
                  <th className="px-3 py-2 font-semibold">Kegiatan</th>
                  <th className="px-3 py-2 font-semibold">SPP/SPB</th>
                  <th className="px-3 py-2 font-semibold">Keadaan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {baris.map((b) => (
                  <tr key={b.kunci} className={b.keadaan !== "baru" ? "text-muted-foreground" : ""}>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">{b.tanggal ? labelTanggal(b.tanggal, true) : "—"}</td>
                    <td className="px-3 py-2">
                      <span className="font-medium">{b.nama}</span>
                      <span className="block text-xs text-muted-foreground">{b.kode}</span>
                      {b.catatan.map((c) => (
                        <span key={c} className="block text-xs text-gold-700 dark:text-gold-100">
                          Catatan: {c}
                        </span>
                      ))}
                    </td>
                    <td className="px-3 py-2">{b.perluSppSpb ? "Ya" : "—"}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{b.keadaan === "baru" ? (b.tanggal ? "Baru" : "Belum dijadwalkan") : b.keadaan === "lewat" ? "Sudah lewat" : "Sudah diimpor"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">Nilai belanja tidak disimpan; hanya dipakai untuk menentukan butuh SPP &amp; SPB atau tidak.</p>
        </>
      )}
    </div>
  );
}
