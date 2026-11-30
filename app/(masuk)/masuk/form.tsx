"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, CircleCheck, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { masuk } from "@/app/aksi/akun";
import type { AkunContoh } from "@/lib/akun-contoh";

/** Konfirmasi setelah ganti password (aksi gantiPassword mengarahkan ke /masuk?diganti=1). */
export function PesanDiganti() {
  if (useSearchParams().get("diganti") !== "1") return null;
  return (
    <p role="status" className="mb-4 flex items-start gap-2 rounded-xl bg-mint-500/12 px-3.5 py-2.5 text-sm font-medium text-mint-700 dark:text-mint-100">
      <CircleCheck className="mt-0.5 size-4 shrink-0" /> Password berhasil diganti. Silakan masuk dengan password baru.
    </p>
  );
}

export function FormMasuk({ akunContoh, passwordContoh }: { akunContoh?: AkunContoh[]; passwordContoh?: string }) {
  const [hasil, jalankan, proses] = useActionState(masuk, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [lihat, setLihat] = useState(false);
  const berhasil = hasil?.ok === true;
  // Pemuatan penuh membuang cache router dari sesi sebelumnya (lihat aksi `masuk`).
  useEffect(() => {
    if (berhasil) window.location.replace("/");
  }, [berhasil]);
  // Dev lokal: isi form dengan akun contoh lalu kirim.
  const masukSebagai = (nip: string) => {
    const f = formRef.current;
    if (!f || !passwordContoh) return;
    (f.elements.namedItem("identitas") as HTMLInputElement).value = nip;
    (f.elements.namedItem("password") as HTMLInputElement).value = passwordContoh;
    f.requestSubmit();
  };
  return (
    <>
    <form ref={formRef} action={jalankan} className="space-y-4">
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-heading">NIP atau No. HP</span>
        <Input name="identitas" autoComplete="username" inputMode="text" required placeholder="mis. 2002 atau 0812…" className="h-12" />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium text-heading">Password</span>
        <span className="relative block">
          <Input name="password" type={lihat ? "text" : "password"} autoComplete="current-password" required className="h-12 pr-12" />
          <button
            type="button"
            onClick={() => setLihat((v) => !v)}
            aria-label={lihat ? "Sembunyikan password" : "Tampilkan password"}
            className="absolute inset-y-0 right-0 grid w-12 place-items-center text-muted-foreground"
          >
            {lihat ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </span>
      </label>
      {hasil && !hasil.ok && (
        <p role="alert" className="rounded-xl bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive">
          {hasil.pesan}
        </p>
      )}
      <Button type="submit" size="lg" disabled={proses || berhasil} className="h-13 w-full rounded-full bg-ink text-base text-white hover:bg-ink/90 dark:bg-primary dark:text-primary-foreground">
        {proses ? "Memeriksa…" : berhasil ? "Membuka…" : "Masuk"} <ArrowRight className="size-5" />
      </Button>
    </form>
    {akunContoh?.length ? (
      <section className="mt-6 rounded-2xl border border-dashed border-border bg-card/60 p-3">
        <p className="px-1 pb-2 text-xs font-semibold text-muted-foreground">
          Akun contoh lokal · password <code className="font-mono">{passwordContoh}</code>
        </p>
        <ul className="grid gap-1">
          {akunContoh.map((a) => (
            <li key={a.nip}>
              <button type="button" disabled={proses || berhasil} onClick={() => masukSebagai(a.nip)} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-muted disabled:opacity-50">
                <span className="w-10 shrink-0 font-mono text-xs text-muted-foreground">{a.nip}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-heading">{a.peran}</span>
                  <span className="block truncate text-xs text-muted-foreground">{a.nama}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    ) : null}
    </>
  );
}
