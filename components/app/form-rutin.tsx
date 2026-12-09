"use client";

// Form tugas rutin: isian tugas dalam Set Tugas (koordinator, mockup KR-4) dan usulan tugas rutin (staf, Rtn-5).

import { useState } from "react";
import { ChevronLeft, ChevronRight, Folder, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ajukanUsulanRutin, simpanItemSet } from "@/app/aksi/set-tugas";
import { batasTanggalTertentu, type FrekuensiRutin } from "@/lib/set-tugas";
import { cn } from "@/lib/utils";
import { FormAksi, Galat } from "./form-aksi";
import { kelasTeks } from "./kolom";
import { hariDalamPekan, labelPeriode, labelTanggal, NAMA_HARI, periodeBerikut, periodeDari, rentangPeriode, tambahHari } from "@/lib/waktu";

const pilihan = (on: boolean) => cn("h-11 rounded-xl text-[13px]", on ? "border-2 border-primary bg-primary/10 font-semibold text-brand-700 dark:text-brand-200" : "border border-input bg-card");
const kelasPilih = "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm";

const OPSI_FREKUENSI: [FrekuensiRutin, string][] = [
  ["harian", "Setiap hari kerja"],
  ["pekanan", "Sepekan sekali"],
  ["bulanan", "Sebulan sekali"],
  ["tertentu", "Tanggal tertentu"],
];

type AwalJadwal = { frekuensi: FrekuensiRutin; hari: number | null; tanggalBulan: number | null; tanggalTertentu: string[] | null; jamTenggat: string };

/** Kalender pilih banyak tanggal: besok sampai 12 bulan ke depan. Nilai dikirim sebagai `tanggal` (dipisah koma). */
function KalenderTanggal({ hariIni, awal }: { hariIni: string; awal: string[] }) {
  const besok = tambahHari(hariIni, 1);
  const batas = batasTanggalTertentu(hariIni);
  const [pilih, setPilih] = useState(() => awal.filter((t) => t >= besok).sort());
  const [bulan, setBulan] = useState(() => periodeDari(pilih[0] ?? besok));
  const { awal: tgl1, akhir } = rentangPeriode(bulan);
  const kosong = (hariDalamPekan(tgl1) + 6) % 7; // Senin di kolom pertama
  const hari: string[] = [];
  for (let t = tgl1; t <= akhir; t = tambahHari(t, 1)) hari.push(t);
  const ubah = (t: string) => setPilih((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t].sort()));
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-muted/40 p-3">
      <input type="hidden" name="tanggal" value={pilih.join(",")} />
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-heading">Pilih tanggal di kalender</span>
        <span className="text-xs text-muted-foreground">{pilih.length} tanggal dipilih</span>
      </div>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Bulan sebelumnya" disabled={bulan <= periodeDari(besok)} onClick={() => setBulan(periodeBerikut(bulan, -1))} className="grid size-10 place-items-center rounded-xl border border-input bg-card disabled:opacity-40">
          <ChevronLeft className="size-4" aria-hidden />
        </button>
        <span className="text-sm font-bold text-heading">{labelPeriode(bulan)}</span>
        <button type="button" aria-label="Bulan berikutnya" disabled={bulan >= periodeDari(batas)} onClick={() => setBulan(periodeBerikut(bulan, 1))} className="grid size-10 place-items-center rounded-xl border border-input bg-card disabled:opacity-40">
          <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((k) => (
          <span key={k} className="py-1 text-[11px] font-semibold text-muted-foreground">
            {k}
          </span>
        ))}
        {Array.from({ length: kosong }, (_, i) => (
          <span key={`k${i}`} />
        ))}
        {hari.map((t) => {
          const on = pilih.includes(t);
          const mati = t < besok || t > batas;
          const minggu = hariDalamPekan(t) === 0;
          return (
            <button
              key={t}
              type="button"
              disabled={mati}
              aria-pressed={on}
              aria-label={labelTanggal(t, true)}
              onClick={() => ubah(t)}
              className={cn(
                "h-10 rounded-lg text-sm tabular-nums",
                on ? "bg-primary font-bold text-primary-foreground" : mati ? "text-muted-foreground/40" : minggu ? "bg-flame-50 text-flame-700 dark:bg-flame-700/30 dark:text-flame-100" : "bg-card",
              )}
            >
              {Number(t.slice(8))}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">Bisa dipilih dari besok sampai {labelTanggal(batas, true)}. Tugas tetap muncul di tanggal itu walau hari Minggu atau libur.</p>
      {pilih.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-dashed border-border pt-3">
          {pilih.map((t) => (
            <span key={t} className="inline-flex h-8 items-center gap-0.5 rounded-full bg-primary/10 pl-3 text-[13px] font-semibold text-brand-700 dark:text-brand-200">
              {labelTanggal(t, true)}
              <button type="button" aria-label={`Hapus ${labelTanggal(t, true)}`} onClick={() => ubah(t)} className="grid size-8 place-items-center rounded-full">
                <X className="size-3.5" aria-hidden />
              </button>
            </span>
          ))}
        </div>
      )}
      <Galat nama="tanggal" />
    </div>
  );
}

/** Frekuensi (hari kerja / sepekan / sebulan / tanggal tertentu) dan jam tenggat. */
function IsianJadwal({ awal, hariIni }: { awal?: AwalJadwal; hariIni: string }) {
  const [frek, setFrek] = useState<FrekuensiRutin>(awal?.frekuensi ?? "harian");
  return (
    <>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-heading">Frekuensi</legend>
        <input type="hidden" name="frekuensi" value={frek} />
        <div className="grid grid-cols-2 gap-2">
          {OPSI_FREKUENSI.map(([v, label]) => (
            <button key={v} type="button" aria-pressed={frek === v} className={pilihan(frek === v)} onClick={() => setFrek(v)}>
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      {frek === "pekanan" && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-heading">Hari</span>
          <select name="hari" defaultValue={awal?.hari ?? 1} className={kelasPilih}>
            {NAMA_HARI.map((h, i) => (
              <option key={h} value={i}>
                {h}
              </option>
            ))}
          </select>
          <Galat nama="hari" />
        </label>
      )}
      {frek === "bulanan" && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-heading">Setiap bulan pada tanggal</span>
          <select name="tanggalBulan" defaultValue={awal?.tanggalBulan ?? 1} className={kelasPilih}>
            {Array.from({ length: 31 }, (_, i) => (
              <option key={i} value={i + 1}>
                Tanggal {i + 1}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-muted-foreground">Tetap di tanggal itu walau hari libur. Bulan tanpa tanggal 29–31 memakai tanggal terakhirnya.</span>
          <Galat nama="tanggalBulan" />
        </label>
      )}
      {frek === "tertentu" && <KalenderTanggal hariIni={hariIni} awal={awal?.tanggalTertentu ?? []} />}
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-heading">Jam tenggat</span>
        <Input name="jamTenggat" type="time" required defaultValue={awal?.jamTenggat ?? "08:00"} />
        <Galat nama="jamTenggat" />
      </label>
    </>
  );
}

export type AwalItemSet = AwalJadwal & { id: string; judul: string; uraian: string | null; linkWajib: boolean };

/** Tambah/ubah satu tugas dalam Set Tugas. */
export function FormItemSet({ setId, awal, hariIni, setelah }: { setId: string; awal?: AwalItemSet; hariIni: string; setelah?: () => void }) {
  return (
    <FormAksi aksi={simpanItemSet.bind(null, setId, awal?.id ?? null)} tombol={awal ? "Simpan perubahan" : "Tambah tugas"} tombolPenuh className="space-y-3" setelahBerhasil={setelah}>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-heading">Judul tugas</span>
        <Input name="judul" required minLength={3} defaultValue={awal?.judul} placeholder="mis. Patroli area kantor" />
        <Galat nama="judul" />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-heading">
          Uraian <span className="font-normal text-muted-foreground">(opsional)</span>
        </span>
        <textarea name="uraian" rows={2} className={kelasTeks} defaultValue={awal?.uraian ?? ""} />
      </label>
      <IsianJadwal awal={awal} hariIni={hariIni} />
      <label className="flex min-h-11 items-center justify-between gap-3">
        <span className="text-sm font-semibold text-heading">Link bukti wajib</span>
        <input type="checkbox" name="linkWajib" defaultChecked={awal?.linkWajib} className="size-5 accent-primary" />
      </label>
    </FormAksi>
  );
}

/** Usulan tugas rutin dari staf ke set tugas unitnya. */
export function FormUsulanRutin({ penugasanId, set, koordinator, hariIni }: { penugasanId: string; set: { id: string; nama: string; n: number; aktif: boolean }[]; koordinator: string; hariIni: string }) {
  const [pilih, setPilih] = useState(set.find((x) => x.aktif)?.id ?? set[0]?.id ?? "");
  const [putaran, setPutaran] = useState(0);
  return (
    <FormAksi key={putaran} aksi={ajukanUsulanRutin} tombol="Kirim usulan" tombolPenuh className="space-y-3" setelahBerhasil={() => setPutaran((x) => x + 1)}>
      <p className="text-[13px] leading-relaxed text-muted-foreground">Usulan dikirim ke {koordinator}. Bila disetujui, tugas ini masuk ke set tugas yang dipilih dan berlaku mulai besok.</p>
      <input type="hidden" name="penugasanId" value={penugasanId} />
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-heading">Judul tugas</span>
        <Input name="judul" required minLength={3} placeholder="mis. Cek APAR di tiap lantai" />
        <Galat nama="judul" />
      </label>
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-heading">Masukkan ke set tugas</legend>
        <input type="hidden" name="setTugasId" value={pilih} />
        <div className="space-y-2">
          {set.map((x) => (
            <button key={x.id} type="button" aria-pressed={pilih === x.id} onClick={() => setPilih(x.id)} className={cn("flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left", pilih === x.id ? "border-2 border-primary bg-primary/8" : "border border-input")}>
              <Folder className={cn("size-5", pilih === x.id ? "text-primary" : "text-muted-foreground")} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className={cn("block text-sm", pilih === x.id && "font-semibold")}>{x.nama}</span>
                <span className="block text-xs text-muted-foreground">
                  {x.n} tugas{x.aktif ? " · aktif bulan ini" : ""}
                </span>
              </span>
            </button>
          ))}
        </div>
        <span className="mt-1 block text-xs text-muted-foreground">Koordinator tetap bisa memindahkan usulan ke set tugas lain.</span>
        <Galat nama="setTugasId" />
      </fieldset>
      <IsianJadwal hariIni={hariIni} />
      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-heading">Alasan</span>
        <textarea name="alasan" required minLength={5} rows={2} className={kelasTeks} />
        <Galat nama="alasan" />
      </label>
    </FormAksi>
  );
}
