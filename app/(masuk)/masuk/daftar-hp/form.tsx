"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { ArrowLeft, CircleCheck, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ajukanNoHp, mintaKodeDaftar } from "@/app/aksi/daftar-hp";
import type { HasilAksi } from "@/lib/aksi";
import { KotakOtp } from "../lupa/kotak-otp";

/** Jeda setelah tombol kirim kode ditekan, agar OTP WhatsApp tidak di-spam. Sama dengan JEDA_KIRIM_MS di lib/reset-wa.ts. */
const JEDA_DETIK = 30;

type StatusKirim = { hasil: HasilAksi | null; pernahTerkirim: boolean; ditekanPada: number };

async function kirimKode(prev: StatusKirim, fd: FormData): Promise<StatusKirim> {
  const hasil = await mintaKodeDaftar(null, fd);
  // Jeda dihitung dari setiap permintaan, berhasil atau gagal; kecuali isian ditolak (tidak ada yang dikirim).
  const ditekanPada = hasil && !hasil.ok && hasil.galat ? prev.ditekanPada : Date.now();
  return { hasil, pernahTerkirim: prev.pernahTerkirim || Boolean(hasil?.ok), ditekanPada };
}

const Pesan = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
    {children}
  </p>
);

export function FormDaftarHp() {
  const [status, jalankanKirim, prosesKirim] = useActionState(kirimKode, { hasil: null, pernahTerkirim: false, ditekanPada: 0 });
  const [aju, jalankanAju, prosesAju] = useActionState(ajukanNoHp, null);
  const [nama, setNama] = useState("");
  const [noHp, setNoHp] = useState("");
  const [sekarang, setSekarang] = useState(0);

  const kirim = status.hasil;
  const tahap = aju?.ok ? "selesai" : status.pernahTerkirim ? "kode" : "isian";
  const sisa = Math.max(0, Math.ceil((status.ditekanPada + JEDA_DETIK * 1000 - Math.max(sekarang, status.ditekanPada)) / 1000));
  useEffect(() => {
    if (!status.ditekanPada) return;
    const t = setInterval(() => {
      const n = Date.now();
      setSekarang(n);
      if (n >= status.ditekanPada + JEDA_DETIK * 1000) clearInterval(t);
    }, 1000);
    return () => clearInterval(t);
  }, [status.ditekanPada]);

  const galatIsian = kirim && !kirim.ok ? (kirim.galat ?? {}) : {};
  const galatKode = aju && !aju.ok ? aju.galat?.kode : undefined;

  return (
    <>
      <Link href="/masuk" className="mt-6 inline-flex items-center gap-1 self-start text-sm font-medium text-muted-foreground hover:text-heading">
        <ArrowLeft className="size-4" /> Kembali ke halaman masuk
      </Link>
      <h1 className="mt-4 text-[28px] font-extrabold leading-tight tracking-tight text-heading">Daftarkan No. HP</h1>

      {tahap === "isian" && (
        <>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Untuk pegawai yang No. HP-nya belum terdaftar. Admin akan mencocokkan nama Anda dengan data pegawai; setelah disetujui, Anda bisa masuk dengan No. HP ini.
          </p>
          <form action={jalankanKirim} className="mt-8 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">Nama lengkap</span>
              <Input
                name="nama"
                autoComplete="name"
                autoCapitalize="words"
                required
                minLength={3}
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Sesuai data kepegawaian"
                aria-invalid={Boolean(galatIsian.nama) || undefined}
                className="h-12"
              />
              {galatIsian.nama && <span className="mt-1 block text-xs font-medium text-destructive">{galatIsian.nama}</span>}
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-heading">No. HP WhatsApp</span>
              <Input
                name="noHp"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                value={noHp}
                onChange={(e) => setNoHp(e.target.value)}
                placeholder="08…"
                aria-invalid={Boolean(galatIsian.noHp) || undefined}
                className="h-12"
              />
              {galatIsian.noHp && <span className="mt-1 block text-xs font-medium text-destructive">{galatIsian.noHp}</span>}
            </label>
            {kirim && !kirim.ok && !kirim.galat && <Pesan>{kirim.pesan}</Pesan>}
            <Button type="submit" size="lg" disabled={prosesKirim || sisa > 0} className="h-12 w-full">
              <MessageCircle className="size-5" /> {prosesKirim ? "Mengirim…" : sisa > 0 ? `Tunggu ${sisa} dtk` : "Kirim kode verifikasi"}
            </Button>
          </form>
        </>
      )}

      {tahap === "kode" && (
        <>
          <p role="status" className="mt-4 flex items-start gap-2 rounded-xl bg-mint-500/12 px-3.5 py-2.5 text-sm font-medium text-mint-700 dark:text-mint-100">
            <CircleCheck className="mt-0.5 size-4 shrink-0" /> {kirim?.ok ? kirim.pesan : "Kode sudah dikirim."}
          </p>
          <form action={jalankanAju} className="mt-6 space-y-4">
            <input type="hidden" name="nama" value={nama} />
            <input type="hidden" name="noHp" value={noHp} />
            <div className="block">
              <span className="mb-2 block text-sm font-medium text-heading">Kode dari WhatsApp</span>
              <KotakOtp name="kode" salah={Boolean(galatKode)} />
              {galatKode && <span className="mt-1 block text-xs font-medium text-destructive">{galatKode}</span>}
            </div>
            {aju && !aju.ok && !galatKode && <Pesan>{aju.pesan}</Pesan>}
            <Button type="submit" size="lg" disabled={prosesAju} className="h-12 w-full">
              {prosesAju ? "Mengirim…" : "Ajukan No. HP"}
            </Button>
          </form>
          <form action={jalankanKirim} className="mt-4 text-center text-sm">
            <input type="hidden" name="nama" value={nama} />
            <input type="hidden" name="noHp" value={noHp} />
            <button type="submit" disabled={sisa > 0 || prosesKirim} className="font-medium text-primary disabled:text-muted-foreground">
              {prosesKirim ? "Mengirim…" : sisa > 0 ? `Kirim ulang kode (${sisa} dtk)` : "Kirim ulang kode"}
            </button>
            {kirim && !kirim.ok && <p className="mt-2 text-xs font-medium text-destructive">{kirim.pesan}</p>}
          </form>
        </>
      )}

      {tahap === "selesai" && (
        <>
          <p role="status" className="mt-4 flex items-start gap-2 rounded-xl bg-mint-500/12 px-3.5 py-2.5 text-sm font-medium text-mint-700 dark:text-mint-100">
            <CircleCheck className="mt-0.5 size-4 shrink-0" /> {aju?.ok && aju.pesan}
          </p>
          <p className="mt-4 text-[15px] text-muted-foreground">
            Setelah disetujui, buka &ldquo;Lupa password?&rdquo; di halaman masuk dan masukkan No. HP {noHp} untuk membuat password Anda.
          </p>
          <Button asChild size="lg" className="mt-8 h-12 w-full">
            <Link href="/masuk">Kembali ke halaman masuk</Link>
          </Button>
        </>
      )}
    </>
  );
}
