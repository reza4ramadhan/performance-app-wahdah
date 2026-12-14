// Tab Tugas · Saya untuk staf (docs/rombak-v2/02 bagian A.1, mockup Adm-1): ringkasan Terlambat · Hari ini · Pekan ini,
// chip skor K1 berjalan, filter unit bagi yang rangkap, lalu daftar gabungan checklist kegiatan, delegasi, dan item
// yang dicatat sendiri. + Catat hanya untuk Staf Administrasi.

import Link from "next/link";
import { and, count, eq, gte } from "drizzle-orm";
import { BookOpen, ChevronRight, CircleCheck, ClipboardList, Clock3, ListPlus, NotebookPen } from "lucide-react";
import { TombolCatat, TombolCatatMengambang } from "@/components/app/tombol-catat";
import { Avatar, BarisTautan, JudulBagian, Kartu, Lencana } from "@/components/app/ui";
import { getDb, schema as skema } from "@/lib/db";
import { hasilPeriode } from "@/lib/data/ikp";
import { muatTugasSaya } from "@/lib/data/tugas-saya";
import { angka } from "@/lib/format";
import type { Sesi } from "@/lib/sesi";
import { kelompokkanTugasSaya, unitDari, unitPendek, type BarisTugasSaya, type KelompokTugasSaya } from "@/lib/tugas-saya";
import { cn } from "@/lib/utils";
import { keUtc, labelPeriode, labelTanggal, labelTanggalPanjang, periodeDari, rentangPeriode, rentangTanggal } from "@/lib/waktu";

/**
 * `segmen`: tab Saya | Tim untuk koordinator (ditampilkan di bawah judul); `sub`: baris kecil di atas judul.
 * `dasar`: awalan URL filter unit (koordinator: "/?segmen=saya&").
 * `tambahan`: tugas koordinator otomatis (lib/data/tugas-koordinator.ts), selalu tampil apa pun filter unitnya.
 * `prioritas`: kartu Prioritas koordinator di atas daftar.
 */
export async function TugasSaya({
  sesi,
  hariIni,
  sp,
  segmen,
  sub,
  dasar = "/?",
  tambahan = [],
  prioritas,
}: {
  sesi: Sesi;
  hariIni: string;
  sp: Record<string, string | string[] | undefined>;
  segmen?: React.ReactNode;
  sub?: string;
  dasar?: string;
  tambahan?: BarisTugasSaya[];
  prioritas?: React.ReactNode;
}) {
  const periode = periodeDari(hariIni);
  const [{ baris }, { hasil }, pribadi] = await Promise.all([muatTugasSaya(sesi), hasilPeriode(periode), muatAktivitasPribadi(sesi.pegawaiId, hariIni)]);
  const k1 = hasil.find((h) => h.pegawaiId === sesi.pegawaiId)?.k1 ?? null;
  const unit = unitDari(baris.length ? baris : sesi.penugasan.map((p) => ({ unitId: p.unitId, unitNama: p.unitNama })));
  const rangkap = new Set(sesi.penugasan.filter((p) => p.peranKerja === "SBK" || p.peranKerja === "SK").map((p) => p.unitId)).size > 1;
  const pilihUnit = typeof sp.unit === "string" && unit.some((u) => u.id === sp.unit) ? sp.unit : null;
  const kelompok = kelompokkanTugasSaya([...tambahan, ...(pilihUnit ? baris.filter((b) => b.unitId === pilihUnit) : baris)], hariIni, keUtc(rentangTanggal("pekan", hariIni).awal, sesi.kantor));
  const catat = sesi.penugasan.some((p) => p.peranKerja === "SBK");
  const labelUnit = rangkap ? (b: BarisTugasSaya) => unitPendek(b.unitNama) : () => null;
  const usul = sesi.penugasan.some((p) => p.peranKerja === "SK");

  return (
    <div className="mx-auto max-w-xl pb-24 lg:max-w-none lg:pb-0">
      <header className="mb-4 flex items-start justify-between gap-3 lg:items-end">
        <div className="flex flex-col gap-1">
          <p className="text-[13px] text-muted-foreground">{sub ?? labelTanggalPanjang(hariIni)}</p>
          <h1 className="text-xl font-bold text-heading">{segmen ? "Tugas" : "Tugas saya"}</h1>
          <Link href="/progres" className="mt-0.5 inline-flex h-7 items-center gap-1.5 self-start rounded-full border border-border bg-card px-2.5 text-[12.5px]">
            <span className="text-muted-foreground">Skor K1 berjalan</span>
            <strong className="text-primary">{k1 === null ? "belum ada" : angka(k1)}</strong>
            <ChevronRight className="size-3 text-muted-foreground" aria-hidden />
          </Link>
        </div>
        <Link href="/akun" aria-label="Akun" className="lg:hidden">
          <Avatar nama={sesi.nama} ukuran="lg" />
        </Link>
        {/* Desktop: aksi di kepala halaman, bukan tombol mengambang / tautan di bawah daftar. */}
        <div className="hidden flex-wrap gap-2.5 lg:flex">
          {usul && (
            <Link
              href="/tugas/usulan"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold text-primary hover:bg-muted"
            >
              <ListPlus className="size-4" aria-hidden /> Usulkan tugas rutin
            </Link>
          )}
          {catat && <TombolCatat />}
        </div>
      </header>

      {segmen && <div className="lg:max-w-xs">{segmen}</div>}

      {prioritas && <div className="mb-3 lg:max-w-xl">{prioritas}</div>}

      {sp.akses === "ditolak" && <p className="mb-4 rounded-xl bg-flame-500/10 px-4 py-3 text-sm font-medium text-flame-700 dark:text-flame-100">Halaman itu tidak tersedia untuk peran Anda.</p>}

      <div className="mb-3 grid grid-cols-3 gap-2 lg:mb-5">
        <Angka n={kelompok.terlambat.length} label="Terlambat" nada="flame" />
        <Angka n={kelompok.hariIni.length} label="Hari ini" nada="brand" />
        <Angka n={kelompok.pekanIni.length + kelompok.hariIni.length + kelompok.terlambat.length} label="Pekan ini" nada="netral" />
      </div>

      {rangkap && (
        <nav aria-label="Filter unit" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
          {[{ id: null, nama: "Semua" }, ...unit].map((u) => {
            const on = u.id === pilihUnit;
            return (
              <Link
                key={u.id ?? "semua"}
                href={u.id ? `${dasar}unit=${u.id}` : dasar.replace(/[?&]$/, "") || "/"}
                aria-current={on ? "true" : undefined}
                className={cn("inline-flex h-8 shrink-0 items-center rounded-full px-3.5 text-[13px]", on ? "bg-heading font-semibold text-white dark:bg-primary" : "border border-border bg-card font-medium")}
              >
                {u.id ? unitPendek(u.nama) : u.nama}
              </Link>
            );
          })}
        </nav>
      )}

      {/* Desktop: daftar bertab di kiri, aktivitas pribadi (jurnal, pengembangan diri) di kanan. */}
      <div className="hidden lg:grid lg:grid-cols-[minmax(0,1fr)_310px] lg:items-start lg:gap-5">
        <DaftarDesktop kelompok={kelompok} unit={labelUnit} hariIni={hariIni} sp={sp} dasar={dasar} pilihUnit={pilihUnit} />
        <aside>
          <Kartu className="p-2">
            <div className="px-2 pt-2">
              <JudulBagian>Aktivitas pribadi · {labelPeriode(periode)}</JudulBagian>
            </div>
            <BarisTautan
              href="/jurnal"
              ikon={NotebookPen}
              nada="gold"
              judul="Jurnal harian"
              sub={`${pribadi.jurnalBulanIni} entri bulan ini`}
              kanan={pribadi.jurnalHariIni ? <Lencana nada="mint">Sudah isi</Lencana> : <Lencana nada="gold">Belum hari ini</Lencana>}
            />
            <BarisTautan href="/jurnal?tab=belajar" ikon={BookOpen} nada="mint" judul="Pengembangan diri" sub={pribadi.pdBulanIni ? `${pribadi.pdBulanIni} catatan bulan ini` : "Belum ada catatan bulan ini"} />
          </Kartu>
        </aside>
      </div>

      <div className="space-y-2 lg:hidden">
        {kelompok.perbaiki.length > 0 && (
          <Bagian judul="Perlu diperbaiki" nada="flame">
            {kelompok.perbaiki.map((b) => (
              <Link key={b.id} href={b.href} className="flex flex-col gap-1.5 rounded-2xl border border-flame-500/30 bg-card px-3.5 py-3">
                <span className="flex items-center justify-between gap-2">
                  <span className="text-[15px] font-semibold text-heading">{b.judul}</span>
                  <span className="shrink-0 rounded-md bg-flame-500/12 px-2 py-0.5 text-[11.5px] font-semibold text-flame-700 dark:text-flame-100">Ditolak</span>
                </span>
                <span className="text-[12.5px] text-flame-700 dark:text-flame-100">
                  {b.alasanTolak ? `“${b.alasanTolak}”` : "Perbaiki lalu ajukan lagi."}
                  {labelUnit(b) && ` · ${labelUnit(b)}`}
                </span>
              </Link>
            ))}
          </Bagian>
        )}

        {kelompok.terlambat.length > 0 && (
          <Bagian judul="Terlambat" nada="flame">
            {kelompok.terlambat.map((b) => (
              <Baris key={b.id} b={b} unit={labelUnit(b)} hariIni={hariIni} />
            ))}
          </Bagian>
        )}

        <Bagian judul="Hari ini">
          {kelompok.hariIni.length ? (
            kelompok.hariIni.map((b) => <Baris key={b.id} b={b} unit={labelUnit(b)} hariIni={hariIni} />)
          ) : (
            <p className="flex items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-4 text-sm text-muted-foreground">
              <CircleCheck className="size-4 text-mint-500" aria-hidden /> Tidak ada tugas bertenggat hari ini.
            </p>
          )}
        </Bagian>

        <div className="mt-2 overflow-hidden rounded-2xl border border-border bg-card">
          {kelompok.pending.length > 0 && <Lipat judul="Pending dana" ringkas={`${kelompok.pending.length} SPB`} titik baris={kelompok.pending} unit={labelUnit} hariIni={hariIni} />}
          <Lipat judul="Pekan ini" ringkas={`${kelompok.pekanIni.length} tugas`} baris={kelompok.pekanIni} unit={labelUnit} hariIni={hariIni} />
          <Lipat judul="Nanti" ringkas={`${kelompok.nanti.length} tugas`} baris={kelompok.nanti} unit={labelUnit} hariIni={hariIni} />
          <Lipat
            judul="Selesai minggu ini"
            ringkas={`${kelompok.selesai.menunggu.length} menunggu · ${kelompok.selesai.disetujui.length} disetujui`}
            baris={[...kelompok.selesai.menunggu, ...kelompok.selesai.disetujui]}
            unit={labelUnit}
            hariIni={hariIni}
          />
        </div>

        {usul && (
          <Link
            href="/tugas/usulan"
            className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/10 text-sm font-semibold text-primary hover:bg-primary/15"
          >
            <ListPlus className="size-4" aria-hidden /> Usulkan tugas rutin
          </Link>
        )}
      </div>

      {catat && (
        <div className="lg:hidden">
          <TombolCatatMengambang />
        </div>
      )}
    </div>
  );
}

/** Ringkasan jurnal & pengembangan diri pegawai untuk panel kanan desktop. */
async function muatAktivitasPribadi(pegawaiId: string, hariIni: string) {
  const db = await getDb();
  const { awal } = rentangPeriode(periodeDari(hariIni));
  const [jb, jh, pd] = await Promise.all([
    db.select({ n: count() }).from(skema.jurnal).where(and(eq(skema.jurnal.pegawaiId, pegawaiId), gte(skema.jurnal.tanggal, awal))),
    db.select({ n: count() }).from(skema.jurnal).where(and(eq(skema.jurnal.pegawaiId, pegawaiId), eq(skema.jurnal.tanggal, hariIni))),
    db.select({ n: count() }).from(skema.pengembanganDiri).where(and(eq(skema.pengembanganDiri.pegawaiId, pegawaiId), gte(skema.pengembanganDiri.tanggal, awal))),
  ]);
  return { jurnalBulanIni: jb[0].n, jurnalHariIni: jh[0].n > 0, pdBulanIni: pd[0].n };
}

function Angka({ n, label, nada }: { n: number; label: string; nada: "flame" | "brand" | "netral" }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-px rounded-xl px-3 py-2.5",
        nada === "flame" && "bg-flame-500/10 text-flame-700 dark:text-flame-100",
        nada === "brand" && "bg-primary/10 text-brand-700 dark:text-brand-200",
        nada === "netral" && "border border-border bg-card",
      )}
    >
      <span className="text-xl font-bold tabular-nums">{n}</span>
      <span className={cn("text-xs font-medium", nada === "netral" && "text-muted-foreground")}>{label}</span>
    </div>
  );
}

function Bagian({ judul, nada, children }: { judul: string; nada?: "flame"; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className={cn("mt-2 text-[12.5px] font-semibold tracking-wide uppercase", nada === "flame" ? "text-flame-700 dark:text-flame-100" : "text-muted-foreground")}>{judul}</h2>
      {children}
    </section>
  );
}

function sisa(b: BarisTugasSaya, hariIni: string) {
  if (b.status === "menunggu") return { teks: "Menunggu diperiksa", nada: "gold" as const };
  if (b.status === "disetujui") return { teks: "Disetujui", nada: "mint" as const };
  if (b.pending) return { teks: "Dana belum cair", nada: "gold" as const };
  if (!b.tenggat) return { teks: "Tanpa tenggat", nada: "netral" as const };
  if (b.lewat || b.tenggat < hariIni) return { teks: `Lewat · ${labelTanggal(b.tenggat)}`, nada: "flame" as const };
  if (b.tenggat === hariIni) return { teks: b.jam ? `s.d. ${b.jam}` : "Hari ini", nada: "gold" as const };
  return { teks: `s.d. ${labelTanggal(b.tenggat)}${b.jam ? ` ${b.jam}` : ""}`, nada: "netral" as const };
}

/** Satu tugas: lingkaran Tandai selesai (membuka form selesai), judul + konteks, dan sisa waktu. */
function Baris({ b, unit, hariIni }: { b: BarisTugasSaya; unit: string | null; hariIni: string }) {
  const s = sisa(b, hariIni);
  const buka = b.status === "buka" || b.status === "ditolak";
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border bg-card px-3.5 py-3">
      {b.jenis === "koordinator" ? (
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <ClipboardList className="size-4" />
        </span>
      ) : buka ? (
        <Link href={b.jenis === "item" ? `${b.href}?selesai=1` : b.href} aria-label={`Tandai selesai: ${b.judul}`} className="grid size-11 shrink-0 place-items-center -m-2">
          <span className="size-7 rounded-full border-2 border-primary bg-card" />
        </Link>
      ) : b.status === "disetujui" ? (
        <CircleCheck className="size-7 shrink-0 text-mint-500" aria-hidden />
      ) : (
        <Clock3 className="size-7 shrink-0 text-gold-500" aria-hidden />
      )}
      <Link href={b.href} className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate text-[15px] font-semibold text-heading">{b.judul}</span>
        <span className="truncate text-[12.5px] text-muted-foreground">
          {b.jenis === "delegasi" &&
            (b.rutin ? <span className="font-semibold text-primary">Rutin · </span> : <span className="font-semibold text-indigo-700 dark:text-indigo-200">Delegasi · </span>)}
          {b.jenis === "koordinator" && (b.rutin ? <span className="font-semibold text-primary">Rutin · </span> : <span className="font-semibold text-brand-700 dark:text-brand-200">Koordinator · </span>)}
          {[b.konteks, unit].filter(Boolean).join(" · ") || "—"}
        </span>
      </Link>
      <span
        className={cn(
          "shrink-0 text-right text-xs font-semibold",
          s.nada === "flame" && "text-flame-600 dark:text-flame-100",
          s.nada === "gold" && "text-gold-700 dark:text-gold-100",
          s.nada === "mint" && "text-mint-700 dark:text-mint-100",
          s.nada === "netral" && "font-medium text-muted-foreground",
        )}
      >
        {s.teks}
      </span>
    </div>
  );
}

/** Bagian yang dilipat (Pending dana, Pekan ini, Nanti, Selesai minggu ini). */
function Lipat({ judul, ringkas, baris, unit, hariIni, titik = false }: { judul: string; ringkas: string; baris: BarisTugasSaya[]; unit: (b: BarisTugasSaya) => string | null; hariIni: string; titik?: boolean }) {
  return (
    <details className="group border-b border-border/60 last:border-b-0">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-3.5 text-sm font-medium">
        <span className="flex items-center gap-2">
          {titik && <span aria-hidden className="size-2 rounded-full bg-gold-500" />}
          {judul}
        </span>
        <span className="flex items-center gap-1 text-muted-foreground">
          {ringkas} <ChevronRight className="size-4 transition group-open:rotate-90" aria-hidden />
        </span>
      </summary>
      <div className="space-y-2 px-2 pb-2">
        {baris.length ? baris.map((b) => <Baris key={b.id} b={b} unit={unit(b)} hariIni={hariIni} />) : <p className="px-2 pb-2 text-sm text-muted-foreground">Kosong.</p>}
      </div>
    </details>
  );
}

const TAB = [
  { id: "perbaiki", judul: "Perlu diperbaiki", ambil: (k: KelompokTugasSaya) => k.perbaiki, merah: true, opsional: true },
  { id: "terlambat", judul: "Terlambat", ambil: (k: KelompokTugasSaya) => k.terlambat, merah: true },
  { id: "hari-ini", judul: "Hari ini", ambil: (k: KelompokTugasSaya) => k.hariIni },
  { id: "pekan-ini", judul: "Pekan ini", ambil: (k: KelompokTugasSaya) => k.pekanIni },
  { id: "nanti", judul: "Nanti", ambil: (k: KelompokTugasSaya) => k.nanti },
  { id: "pending", judul: "Pending dana", ambil: (k: KelompokTugasSaya) => k.pending, opsional: true },
  { id: "selesai", judul: "Selesai minggu ini", ambil: (k: KelompokTugasSaya) => [...k.selesai.menunggu, ...k.selesai.disetujui] },
] as const;

const KOSONG: Record<(typeof TAB)[number]["id"], string> = {
  perbaiki: "Tidak ada yang perlu diperbaiki.",
  terlambat: "Tidak ada tugas terlambat.",
  "hari-ini": "Tidak ada tugas bertenggat hari ini.",
  "pekan-ini": "Tidak ada tugas lain pekan ini.",
  nanti: "Belum ada tugas sesudah pekan ini.",
  pending: "Tidak ada SPB yang menunggu dana.",
  selesai: "Belum ada tugas yang diselesaikan minggu ini.",
};

/**
 * Tampilan desktop (lg+): kelompok tenggat jadi tab berangka (?tab=, filter unit ikut) dan tugas jadi tabel
 * Tugas · Jenis · Asal/Unit · Tenggat. Tab bawaan: yang paling mendesak dan berisi.
 */
function DaftarDesktop({
  kelompok,
  unit,
  hariIni,
  sp,
  dasar,
  pilihUnit,
}: {
  kelompok: KelompokTugasSaya;
  unit: (b: BarisTugasSaya) => string | null;
  hariIni: string;
  sp: Record<string, string | string[] | undefined>;
  dasar: string;
  pilihUnit: string | null;
}) {
  const tab = TAB.filter((t) => !("opsional" in t) || t.ambil(kelompok).length > 0);
  const bawaan = tab.find((t) => ["perbaiki", "terlambat"].includes(t.id) && t.ambil(kelompok).length)?.id ?? "hari-ini";
  const aktif = tab.find((t) => t.id === sp.tab) ?? tab.find((t) => t.id === bawaan)!;
  const href = (id: string) => dasar + new URLSearchParams({ ...(pilihUnit ? { unit: pilihUnit } : {}), tab: id }).toString();
  const baris = aktif.ambil(kelompok);

  return (
    <div className="hidden lg:block">
      <nav aria-label="Kelompok tugas" className="mb-4 flex flex-wrap gap-1 border-b border-border">
        {tab.map((t) => {
          const on = t.id === aktif.id;
          const n = t.ambil(kelompok).length;
          const merah = "merah" in t && n > 0;
          return (
            <Link
              key={t.id}
              href={href(t.id)}
              scroll={false}
              aria-current={on ? "page" : undefined}
              className={cn(
                "-mb-px inline-flex h-11 items-center gap-2 border-b-2 px-3.5 text-sm",
                on ? (merah ? "border-flame-600 font-semibold text-flame-700 dark:text-flame-100" : "border-primary font-semibold text-heading") : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.judul}
              <span className={cn("rounded-full px-2 text-xs tabular-nums", merah ? "bg-flame-500/12 text-flame-700 dark:text-flame-100" : "bg-muted text-muted-foreground")}>{n}</span>
            </Link>
          );
        })}
      </nav>

      {baris.length ? (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="grid grid-cols-[2.75rem_minmax(0,2.2fr)_6rem_minmax(0,2.4fr)_9rem] items-center gap-3 border-b border-border bg-muted/50 px-5 py-2.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            <span />
            <span>Tugas</span>
            <span>Jenis</span>
            <span>{aktif.id === "perbaiki" ? "Alasan ditolak" : "Asal / unit"}</span>
            <span className="text-right">Tenggat</span>
          </div>
          <ul>
            {baris.map((b) => (
              <BarisTabel key={b.id} b={b} unit={unit(b)} hariIni={hariIni} />
            ))}
          </ul>
        </div>
      ) : (
        <p className="flex items-center gap-2 rounded-2xl border border-dashed border-border px-5 py-5 text-sm text-muted-foreground">
          <CircleCheck className="size-4 text-mint-500" aria-hidden /> {KOSONG[aktif.id]}
        </p>
      )}
    </div>
  );
}

function BarisTabel({ b, unit, hariIni }: { b: BarisTugasSaya; unit: string | null; hariIni: string }) {
  const s = b.status === "ditolak" ? { teks: "Ditolak", nada: "flame" as const } : sisa(b, hariIni);
  const buka = b.status === "buka" || b.status === "ditolak";
  const jenis = b.jenis === "item" ? "Item" : b.rutin ? "Rutin" : b.jenis === "koordinator" ? "Koordinator" : "Delegasi";
  const asal = b.status === "ditolak" ? (b.alasanTolak ? `“${b.alasanTolak}”` : "Perbaiki lalu ajukan lagi.") : [b.konteks, unit].filter(Boolean).join(" · ") || "—";
  return (
    <li className="grid min-h-14 grid-cols-[2.75rem_minmax(0,2.2fr)_6rem_minmax(0,2.4fr)_9rem] items-center gap-3 border-b border-border/60 px-5 last:border-b-0 hover:bg-muted/40">
      {b.jenis === "koordinator" ? (
        <span aria-hidden className="grid size-6.5 place-items-center rounded-full bg-primary/10 text-primary">
          <ClipboardList className="size-3.5" />
        </span>
      ) : buka ? (
        <Link href={b.jenis === "item" ? `${b.href}?selesai=1` : b.href} aria-label={`Tandai selesai: ${b.judul}`} className="grid size-11 place-items-center -ml-2">
          <span className="size-6.5 rounded-full border-2 border-primary bg-card" />
        </Link>
      ) : b.status === "disetujui" ? (
        <CircleCheck className="size-6.5 text-mint-500" aria-hidden />
      ) : (
        <Clock3 className="size-6.5 text-gold-500" aria-hidden />
      )}
      <Link href={b.href} className="truncate text-[15px] font-semibold text-heading hover:underline">
        {b.judul}
      </Link>
      <span>
        <span
          className={cn(
            "inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold",
            jenis === "Rutin" && "bg-primary/10 text-brand-700 dark:text-brand-200",
            jenis === "Delegasi" && "bg-indigo-500/10 text-indigo-700 dark:text-indigo-200",
            jenis === "Koordinator" && "bg-heading/8 text-heading",
            jenis === "Item" && "bg-gold-400/25 text-gold-700 dark:text-gold-100",
          )}
        >
          {jenis}
        </span>
      </span>
      <span className={cn("truncate text-[13px]", b.status === "ditolak" ? "text-flame-700 dark:text-flame-100" : "text-muted-foreground")} title={asal}>
        {asal}
      </span>
      <span
        className={cn(
          "text-right text-[13px] font-semibold",
          s.nada === "flame" && "text-flame-600 dark:text-flame-100",
          s.nada === "gold" && "text-gold-700 dark:text-gold-100",
          s.nada === "mint" && "text-mint-700 dark:text-mint-100",
          s.nada === "netral" && "font-medium text-muted-foreground",
        )}
      >
        {s.teks}
      </span>
    </li>
  );
}
