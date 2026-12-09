"use client";

// Tombol "Masuk sebagai" (halaman Admin → pegawai) dan banner penanda selama super admin berada di akun pegawai.
// Keduanya memuat ulang halaman penuh setelah berhasil: router di browser masih menyimpan halaman milik akun sebelumnya.

import { useTransition } from "react";
import { LogIn, ShieldAlert, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { kembaliKeAkunSaya, masukSebagai } from "@/app/aksi/super-admin";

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
          const h = await masukSebagai(pegawaiId);
          if (h.ok) window.location.replace("/");
          else toast.error(h.pesan);
        });
      }}
    >
      <LogIn className="size-4" /> {proses ? "Membuka akun…" : `Masuk sebagai ${nama}`}
    </Button>
  );
}

export function BannerMenyamar({ nama, oleh }: { nama: string; oleh: string }) {
  const [proses, mulai] = useTransition();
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
        onClick={() =>
          mulai(async () => {
            const h = await kembaliKeAkunSaya();
            if (h.ok) window.location.replace(h.id ? `/admin/pegawai/${h.id}` : "/admin/pegawai");
            else toast.error(h.pesan);
          })
        }
        className="inline-flex items-center gap-1 rounded-full bg-black/80 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60"
      >
        <Undo2 className="size-3.5" /> {proses ? "Kembali…" : "Kembali ke akun saya"}
      </button>
    </div>
  );
}
