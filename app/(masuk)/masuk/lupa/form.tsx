"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ArrowLeft, Check, CircleCheck, Eye, EyeOff, MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mintaKodeReset, resetDenganKode } from "@/app/aksi/lupa-password";
import type { HasilAksi } from "@/lib/aksi";
import { cn } from "@/lib/utils";

const JEDA_DETIK = 60;

type StatusKirim = { hasil: HasilAksi | null; pernahTerkirim: boolean; terkirimPada: number };

/** Bungkus aksi kirim: catat apakah kode pernah terkirim (pindah ke langkah 2) dan kapan (jeda kirim ulang). */
async function kirimKode(prev: StatusKirim, fd: FormData): Promise<StatusKirim> {
  const hasil = await mintaKodeReset(null, fd);
  return hasil?.ok ? { hasil, pernahTerkirim: true, terkirimPada: Date.now() } : { ...prev, hasil };
}

export function FormLupa() {
  const [status, jalankanKirim, prosesKirim] = useActionState(kirimKode, { hasil: null, pernahTerkirim: false, terkirimPada: 0 });
  const [reset, jalankanReset, prosesReset] = useActionState(resetDenganKode, null);
  const [identitas, setIdentitas] = useState("");
  const [baru, setBaru] = useState("");
  const [ulang, setUlang] = useState("");
  const [lihat, setLihat] = useState(false);
  const [sekarang, setSekarang] = useState(0);

  const kirim = status.hasil;
  const tahap = status.pernahTerkirim ? "kode" : "identitas";
  const sisa = Math.max(0, Math.ceil((status.terkirimPada + JEDA_DETIK * 1000 - Math.max(sekarang, status.terkirimPada)) / 1000));
  // Detak jam untuk hitung mundur kirim ulang (setState hanya di callback interval).
  useEffect(() => {
    if (!status.terkirimPada) return;
    const t = setInterval(() => {
      const n = Date.now();
      setSekarang(n);
      if (n >= status.terkirimPada + JEDA_DETIK * 1000) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [status.terkirimPada]);

  const galat = reset && !reset.ok ? (reset.galat ?? {}) : {};
  const cocok = ulang.length > 0 && baru === ulang;
  const tidakCocok = ulang.length > 0 && baru !== ulang;
  const galatKirim = kirim && !kirim.ok ? kirim.pesan : null;

  return (
    <>
      <Link href="/masuk" className="mt-6 inline-flex items-center gap-1 self-start text-sm font-medium text-muted-foreground hover:text-heading">
        <ArrowLeft className="size-4" /> Kembali ke halaman masuk
      </Link>
      <h1 className="mt-4 text-[28px] font-extrabold leading-tight tracking-tight text-heading">Lupa password</h1>

      {tahap === "identitas" ? (
        <>
          <p className="mt-2 text-[15px] text-muted-foreground">Masukkan NIP atau No. HP Anda. Kode reset akan dikirim ke WhatsApp No. HP yang tercatat.</p>
          <form action={jalankanKirim} className="mt-8 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">NIP atau No. HP</span>
              <Input
                name="identitas"
                autoComplete="username"
                required
                value={identitas}
                onChange={(e) => setIdentitas(e.target.value)}
                placeholder="mis. 2002 atau 0812…"
                className="h-12"
              />
            </label>
            {galatKirim && (
              <p role="alert" className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
                {galatKirim}
              </p>
            )}
            <Button type="submit" size="lg" disabled={prosesKirim} className="h-12 w-full">
              <MessageCircle className="size-5" /> {prosesKirim ? "Mengirim…" : "Kirim kode lewat WhatsApp"}
            </Button>
          </form>
        </>
      ) : (
        <>
          <p role="status" className="mt-4 flex items-start gap-2 rounded-xl bg-mint-500/12 px-3.5 py-2.5 text-sm font-medium text-mint-700 dark:text-mint-100">
            <CircleCheck className="mt-0.5 size-4 shrink-0" /> {kirim?.ok ? kirim.pesan : "Kode sudah dikirim."}
          </p>
          <form
            action={jalankanReset}
            className="mt-6 space-y-4"
            onSubmit={(e) => {
              if (tidakCocok) e.preventDefault();
            }}
          >
            <input type="hidden" name="identitas" value={identitas} />
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">Kode dari WhatsApp</span>
              <Input
                name="kode"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                required
                placeholder="6 angka"
                aria-invalid={Boolean(galat.kode) || undefined}
                className="h-12 text-center font-mono text-xl tracking-[0.4em]"
              />
              {galat.kode && <span className="mt-1 block text-xs font-medium text-destructive">{galat.kode}</span>}
            </label>
            {(
              [
                ["baru", "Password baru", baru, setBaru],
                ["ulang", "Ulangi password baru", ulang, setUlang],
              ] as const
            ).map(([n, label, v, set]) => (
              <label key={n} className="block">
                <span className="mb-1.5 block text-sm font-medium text-heading">{label}</span>
                <span className="relative block">
                  <Input
                    name={n}
                    type={lihat ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={v}
                    onChange={(e) => set(e.target.value)}
                    aria-invalid={(n === "ulang" && tidakCocok) || Boolean(galat[n]) || undefined}
                    className="h-12 pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setLihat((x) => !x)}
                    aria-label={lihat ? "Sembunyikan password" : "Tampilkan password"}
                    className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted-foreground"
                  >
                    {lihat ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                  </button>
                </span>
                {n === "ulang" && (cocok || tidakCocok) ? (
                  <span aria-live="polite" className={cn("mt-1 flex items-center gap-1 text-xs font-medium", cocok ? "text-mint-600 dark:text-mint-100" : "text-destructive")}>
                    {cocok ? <Check className="size-3.5" /> : <X className="size-3.5" />}
                    {cocok ? "Password cocok." : "Password tidak sama dengan password baru."}
                  </span>
                ) : (
                  galat[n] && <span className="mt-1 block text-xs font-medium text-destructive">{galat[n]}</span>
                )}
              </label>
            ))}
            {reset && !reset.ok && !reset.galat?.kode && (
              <p role="alert" className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
                {reset.pesan}
              </p>
            )}
            <Button type="submit" size="lg" disabled={prosesReset || tidakCocok} className="h-12 w-full">
              {prosesReset ? "Menyimpan…" : "Simpan password baru"}
            </Button>
          </form>

          <form action={jalankanKirim} className="mt-4 text-center text-sm">
            <input type="hidden" name="identitas" value={identitas} />
            <button type="submit" disabled={sisa > 0 || prosesKirim} className="font-medium text-primary disabled:text-muted-foreground">
              {prosesKirim ? "Mengirim…" : sisa > 0 ? `Kirim ulang kode (${sisa} dtk)` : "Kirim ulang kode"}
            </button>
            {galatKirim && <p className="mt-2 text-xs font-medium text-destructive">{galatKirim}</p>}
          </form>
          <p className="mt-6 text-center text-xs text-muted-foreground">
            Kode tidak masuk? Mungkin No. HP Anda di data pegawai belum benar. Hubungi Admin Data, Digitalisasi &amp; Monev.
          </p>
        </>
      )}
    </>
  );
}
