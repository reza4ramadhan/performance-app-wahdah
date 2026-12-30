import { cn } from "@/lib/utils";
import { PESAN_ADMIN, tautanAdmin } from "@/lib/kontak-admin";

/** Tautan ke obrolan WhatsApp Admin dengan pesan awal yang tinggal dilengkapi. */
export function TautanAdmin({ pesan = PESAN_ADMIN.kendala, className, children }: { pesan?: string; className?: string; children: React.ReactNode }) {
  return (
    <a href={tautanAdmin(pesan)} target="_blank" rel="noopener noreferrer" className={cn("font-medium text-primary", className)}>
      {children}
    </a>
  );
}
