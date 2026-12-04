"use client";

import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

const PANJANG = 6;

/** 6 kotak kode OTP: pindah otomatis, Backspace mundur, tempel 6 angka sekaligus. Nilai dikirim lewat input tersembunyi `name`. */
export function KotakOtp({ name, salah }: { name: string; salah?: boolean }) {
  const [digit, setDigit] = useState<string[]>(Array(PANJANG).fill(""));
  const kotak = useRef<(HTMLInputElement | null)[]>([]);
  const fokus = (i: number) => kotak.current[Math.max(0, Math.min(PANJANG - 1, i))]?.focus();

  // Isi mulai dari kotak `i` (mengetik satu angka, tempel, atau isi otomatis dari SMS/WA).
  const isi = (i: number, teks: string) => {
    const angka = teks.replace(/\D/g, "").slice(0, PANJANG - i).split("");
    if (!angka.length) return;
    setDigit((d) => {
      const baru = [...d];
      angka.forEach((a, k) => (baru[i + k] = a));
      return baru;
    });
    fokus(i + angka.length);
  };

  return (
    <div className="flex justify-between gap-2" role="group" aria-label="Kode 6 angka">
      <input type="hidden" name={name} value={digit.join("")} />
      {digit.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            kotak.current[i] = el;
          }}
          value={d}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Angka ke-${i + 1}`}
          aria-invalid={salah || undefined}
          maxLength={i === 0 ? PANJANG : 1}
          onChange={(e) => {
            const v = e.target.value;
            if (!v) return setDigit((x) => x.map((y, k) => (k === i ? "" : y)));
            // Ketik di kotak yang sudah terisi: ambil angka terakhir yang diketik.
            isi(i, v.length > 1 && i > 0 ? v.slice(-1) : v);
          }}
          onPaste={(e) => {
            e.preventDefault();
            isi(i, e.clipboardData.getData("text"));
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !d && i > 0) {
              e.preventDefault();
              setDigit((x) => x.map((y, k) => (k === i - 1 ? "" : y)));
              fokus(i - 1);
            } else if (e.key === "ArrowLeft") fokus(i - 1);
            else if (e.key === "ArrowRight") fokus(i + 1);
          }}
          onFocus={(e) => e.target.select()}
          className={cn(
            "h-14 w-full min-w-0 rounded-xl border border-input bg-card text-center font-mono text-2xl font-semibold text-heading outline-none transition-colors",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30",
            "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
          )}
        />
      ))}
    </div>
  );
}
