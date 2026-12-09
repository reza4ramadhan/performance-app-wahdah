"use client";

// Tombol "Masuk sebagai" (halaman Admin → pegawai) dan banner penanda selama super admin berada di akun pegawai.
// Keduanya memanggil route handler app/api/super-admin/* (bukan Server Action, lihat kembali/route.ts), lalu memuat
// ulang halaman penuh: router di browser masih menyimpan halaman milik akun sebelumnya.

import { useTransition } from "react";
import { LogIn, ShieldAlert, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function TombolMasukSebagai({ pegawaiId, nama }: { pegawaiId: string; nama: string }) {
  const [proses, mulai] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      className="mt-3 w-full"
      disabled={proses}
      onClick={() => {
        if (!window.confirm(`Masuk sebagai ${nama}? Semua perubahan akan tercatat atas nama ${nama}, dengan keterangan dilakukan oleh Anda.`)) return;
        mulai(async () => {
          const res = await fetch("/api/super-admin/masuk", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pegawaiId }) }).catch(() => null);
          const h = (await res?.json().catch(() => null)) as { galat?: string } | null;
          if (res?.ok) window.location.replace("/");
          else toast.error(h?.galat ?? "Gagal membuka akun pegawai ini.");
        });
      }}
    >
      <LogIn className="size-4" /> {proses ? "Membuka akun…" : `Masuk sebagai ${nama}`}
    </Button>
  );
}

/** Akhiri "Masuk sebagai" lewat route handler, lalu muat ulang penuh di halaman pegawai tadi. */
function useKembali() {
  const [proses, mulai] = useTransition();
  const kembali = () =>
    mulai(async () => {
      const res = await fetch("/api/super-admin/kembali", { method: "POST" }).catch(() => null);
      const h = (await res?.json().catch(() => null)) as { pegawaiId?: string; galat?: string } | null;
      if (res?.ok) window.location.replace(h?.pegawaiId ? `/admin/pegawai/${h.pegawaiId}` : "/admin/pegawai");
      else toast.error(h?.galat ?? "Gagal kembali ke akun Anda.");
    });
  return [proses, kembali] as const;
}

/** Pengganti tombol Keluar di halaman Akun selama "Masuk sebagai". */
export function TombolKembali() {
  const [proses, kembali] = useKembali();
  return (
    <Button type="button" variant="outline" size="lg" className="w-full rounded-2xl" disabled={proses} onClick={kembali}>
      <Undo2 className="size-4" /> {proses ? "Kembali…" : "Kembali ke akun saya"}
    </Button>
  );
}

export function BannerMenyamar({ nama, oleh }: { nama: string; oleh: string }) {
  const [proses, kembali] = useKembali();
  return (
    <div role="status" className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-gold-400 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-sm font-medium text-black/85 shadow-sm">
      <span className="flex items-center gap-1.5">
        <ShieldAlert className="size-4 shrink-0" />
        <span>
          Anda ({oleh}) sedang masuk sebagai <strong>{nama}</strong>. Setiap perubahan ditandai dilakukan oleh Anda.
        </span>
      </span>
      <button
        type="button"
        disabled={proses}
        onClick={kembali}
        className="inline-flex items-center gap-1 rounded-full bg-black/80 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60"
      >
        <Undo2 className="size-3.5" /> {proses ? "Kembali…" : "Kembali ke akun saya"}
      </button>
    </div>
  );
}
