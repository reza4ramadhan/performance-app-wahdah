"use client";

// Tugas khusus: kartu jadwal, pembaruan status oleh staf, putusan pemberi tugas, serta kartu usulan tugas.

import { useLayoutEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, ExternalLink, Pencil, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { batalkanUsulan, perbaruiTugas, putuskanUsulan, verifikasiTugas } from "@/app/aksi/tugas";
import type { HasilAksi } from "@/lib/aksi";
import type { BarisTugas, BarisUsulan } from "@/lib/data/tugas";
import { LABEL_FREKUENSI_TUGAS, LABEL_STATUS_TUGAS, type StatusTugas } from "@/lib/ikp/tipe";
import { jamLokal, labelTanggal, LABEL_ZONA, tanggalLokal } from "@/lib/waktu";
import { Kolom, kelasTeks } from "./kolom";
import { TombolAksi } from "./tombol-aksi";
import { Batang, Lencana, type Nada } from "./ui";
import { PilihCari } from "./pilih-cari";

const NADA_STATUS: Record<StatusTugas, Nada> = { belum: "netral", dikerjakan: "brand", diajukan: "gold", disetujui: "mint", ditolak: "flame" };

const labelTenggat = (t: BarisTugas) => `${labelTanggal(tanggalLokal(t.tenggat, t.kantor))}, ${jamLokal(t.tenggat, t.kantor)} ${LABEL_ZONA[t.kantor]}`;

/** Satu jadwal tugas khusus. Staf bisa memperbarui; pemberi tugas bisa memverifikasi. */
export function KartuTugas({ tugas: t, sebagai }: { tugas: BarisTugas; sebagai: "staf" | "pemberi" }) {
  const [buka, setBuka] = useState(false);
  // Halaman disimpan <Activity> saat pindah menu; tutup form agar tidak terbuka sendiri ketika kembali.
  useLayoutEffect(() => () => setBuka(false), []);
  const bisaUbah = sebagai === "staf" && (t.status === "belum" || t.status === "dikerjakan" || t.status === "ditolak");
  // Tugas yang belum disentuh menampilkan sisa waktu; bila sudah lewat cukup lencana "Lewat tenggat".
  const lencana: [string, Nada] | null =
    t.status === "belum" ? (t.lewat ? null : [t.sisa.teks, t.sisa.nada]) : [t.status === "dikerjakan" ? `${t.persen}%` : LABEL_STATUS_TUGAS[t.status], NADA_STATUS[t.status]];
  return (
    <div id={t.id} className="rounded-2xl border border-border/70 bg-card p-3.5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-heading">{t.judul}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {sebagai === "staf" ? `dari ${t.pemberiNama} · ` : ""}
            {LABEL_FREKUENSI_TUGAS[t.frekuensi]} · tenggat {labelTenggat(t)}
          </p>
        </div>
        <span className="flex shrink-0 flex-col items-end gap-1">
          {lencana && <Lencana nada={lencana[1]}>{lencana[0]}</Lencana>}
          {t.lewat && <Lencana nada="flame">Lewat tenggat</Lencana>}
        </span>
      </div>
      {t.uraian && <p className="mt-2 text-sm text-muted-foreground">{t.uraian}</p>}
      {t.status === "dikerjakan" && <Batang nilai={t.persen} className="mt-2" />}
      {t.status === "ditolak" && t.alasanTolak && <p className="mt-2 text-xs font-medium text-flame-600">Ditolak: {t.alasanTolak}</p>}
      {(t.catatan || t.linkBukti) && (
        <p className="mt-2 text-xs text-muted-foreground">
          {t.catatan}
          {t.linkBukti && (
            <a href={t.linkBukti} target="_blank" rel="noopener noreferrer" className="ml-1 inline-flex items-center gap-0.5 font-medium text-primary">
              bukti <ExternalLink className="size-3" />
            </a>
          )}
        </p>
      )}
      {bisaUbah &&
        (buka ? (
          <UbahStatusTugas tugas={t} tutup={() => setBuka(false)} />
        ) : (
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setBuka(true)}>
            <Pencil className="size-4" /> Perbarui status
          </Button>
        ))}
      {sebagai === "pemberi" && t.status === "diajukan" && (
        <div className="mt-3">
          <PutusanTugas ids={[t.id]} />
        </div>
      )}
    </div>
  );
}

/** Dropdown status: Sementara dikerjakan (wajib persentase) atau Selesai. */
function UbahStatusTugas({ tugas: t, tutup }: { tugas: BarisTugas; tutup: () => void }) {
  const [status, setStatus] = useState<"" | "dikerjakan" | "selesai">(t.status === "dikerjakan" ? "dikerjakan" : "");
  const [persen, setPersen] = useState(t.status === "dikerjakan" ? String(t.persen) : "");
  const [catatan, setCatatan] = useState(t.catatan ?? "");
  const [linkBukti, setLinkBukti] = useState(t.linkBukti ?? "");
  const [galat, setGalat] = useState<Record<string, string>>({});
  const [proses, mulai] = useTransition();
  const router = useRouter();

  return (
    <form
      className="mt-3 space-y-3 border-t border-border pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!status) return setGalat({ status: "Pilih status." });
        mulai(async () => {
          const r = await perbaruiTugas(t.id, { status, persen, catatan, linkBukti });
          if (!r.ok) {
            setGalat(r.galat ?? {});
            toast.error(r.pesan);
            return;
          }
          toast.success(r.pesan);
          tutup();
          router.refresh();
        });
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
        <Kolom label="Status" galat={galat.status} className={status === "dikerjakan" ? "" : "col-span-2"}>
          <PilihCari
            opsi={[
              { id: "dikerjakan", nama: LABEL_STATUS_TUGAS.dikerjakan },
              { id: "selesai", nama: "Selesai" },
            ]}
            nilai={status}
            saatBerubah={(x) => setStatus(x as typeof status)}
            kosong={null}
            placeholder="Pilih status…"
            aria-invalid={!!galat.status}
          />
        </Kolom>
        {status === "dikerjakan" && (
          <Kolom label="Persentase" galat={galat.persen}>
            <div className="relative">
              <Input type="number" inputMode="numeric" min={1} max={99} required value={persen} onChange={(e) => setPersen(e.target.value)} className="pr-8" aria-invalid={!!galat.persen} />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">%</span>
            </div>
          </Kolom>
        )}
      </div>
      <Kolom label="Catatan (opsional)" galat={galat.catatan}>
        <textarea value={catatan} onChange={(e) => setCatatan(e.target.value)} rows={2} className={kelasTeks} placeholder="mis. Menunggu data dari SKUO" />
      </Kolom>
      <Kolom label={t.linkWajib ? "Link bukti (wajib saat selesai)" : "Link bukti (opsional)"} galat={galat.linkBukti}>
        <Input type="url" inputMode="url" value={linkBukti} onChange={(e) => setLinkBukti(e.target.value)} required={t.linkWajib && status === "selesai"} placeholder="https://drive.google.com/…" />
      </Kolom>
      <div className="flex gap-2">
        <Button type="submit" className="flex-1" disabled={proses}>
          {proses ? "Menyimpan…" : status === "selesai" ? "Tandai selesai & ajukan" : "Simpan"}
        </Button>
        <Button type="button" variant="outline" onClick={tutup}>
          Batal
        </Button>
      </div>
    </form>
  );
}

/** Pemberi tugas: setujui atau tolak dengan alasan. Dipakai juga untuk usulan tugas (`aksi={putuskanUsulan}`). */
export function PutusanTugas({
  ids,
  aksi = verifikasiTugas,
  labelSetuju = "Setujui",
  labelTolak = "Tolak",
}: {
  ids: string[];
  aksi?: (ids: string[], keputusan: "setuju" | "tolak", alasan?: string) => Promise<HasilAksi>;
  labelSetuju?: string;
  labelTolak?: string;
}) {
  const [tolak, setTolak] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [proses, mulai] = useTransition();
  const router = useRouter();
  const kirim = (k: "setuju" | "tolak") =>
    mulai(async () => {
      const r = await aksi(ids, k, alasan);
      if (!r.ok) return void toast.error(r.pesan);
      toast.success(r.pesan);
      setTolak(false);
      setAlasan("");
      router.refresh();
    });

  if (tolak)
    return (
      <div className="space-y-2">
        <textarea autoFocus value={alasan} onChange={(e) => setAlasan(e.target.value)} rows={2} placeholder="Alasan penolakan, mis. hasil belum sesuai arahan" className={kelasTeks} aria-label="Alasan penolakan" />
        <div className="flex gap-2">
          <Button variant="destructive" className="flex-1" disabled={proses || !alasan.trim()} onClick={() => kirim("tolak")}>
            Tolak
          </Button>
          <Button variant="outline" onClick={() => setTolak(false)}>
            Batal
          </Button>
        </div>
      </div>
    );

  return (
    <div className="flex gap-2">
      <Button className="flex-1" disabled={proses} onClick={() => kirim("setuju")}>
        <Check className="size-4" /> {labelSetuju}
      </Button>
      <Button variant="outline" className="flex-1" disabled={proses} onClick={() => setTolak(true)}>
        <X className="size-4" /> {labelTolak}
      </Button>
    </div>
  );
}

// ── Usulan tugas (Staf Khusus) ────────────────────────────────────────────────

const NADA_USULAN: Record<BarisUsulan["status"], Nada> = { diajukan: "gold", disetujui: "mint", ditolak: "flame" };
const LABEL_USULAN: Record<BarisUsulan["status"], string> = { diajukan: "Menunggu persetujuan", disetujui: "Disetujui", ditolak: "Ditolak" };

const labelRentang = (u: BarisUsulan) =>
  `${LABEL_FREKUENSI_TUGAS[u.frekuensi]} · ${u.frekuensi === "sekali" ? `tenggat ${labelTanggal(u.tanggalMulai)}` : `${labelTanggal(u.tanggalMulai)}–${labelTanggal(u.tanggalAkhir)}`} pukul ${u.jamTenggat}`;

/** Satu usulan. Staf bisa membatalkan selama belum diputuskan; atasan bisa menyetujui atau menolak. */
export function KartuUsulan({ usulan: u, sebagai, tampilStaf = false }: { usulan: BarisUsulan; sebagai: "staf" | "atasan"; tampilStaf?: boolean }) {
  return (
    <div className="rounded-2xl border border-border/70 bg-card p-3.5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-heading">{u.judul}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {tampilStaf && `${u.stafNama} · `}
            {labelRentang(u)}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-1">
          <Lencana nada={NADA_USULAN[u.status]}>{LABEL_USULAN[u.status]}</Lencana>
          {sebagai === "staf" && u.status === "diajukan" && (
            <TombolAksi aksi={batalkanUsulan.bind(null, u.id)} konfirmasi="Batalkan usulan ini?" varian="ghost" ukuran="icon" label="Batalkan usulan">
              <Trash2 className="size-4" />
            </TombolAksi>
          )}
        </span>
      </div>
      {u.uraian && <p className="mt-2 text-sm text-muted-foreground">{u.uraian}</p>}
      {u.status === "ditolak" && u.alasanTolak && (
        <p className="mt-2 text-xs font-medium text-flame-600">
          Ditolak{u.pemutusNama ? ` ${u.pemutusNama}` : ""}: {u.alasanTolak}
        </p>
      )}
      {sebagai === "staf" && u.status === "disetujui" && u.tugasId && (
        <Link href="/tugas" className="mt-2 inline-flex min-h-9 items-center gap-1 text-xs font-medium text-primary">
          Sudah masuk daftar tugas khusus <ChevronRight className="size-3.5" />
        </Link>
      )}
      {sebagai === "atasan" && u.status === "diajukan" && (
        <div className="mt-3">
          <PutusanTugas ids={[u.id]} aksi={putuskanUsulan} />
        </div>
      )}
    </div>
  );
}
