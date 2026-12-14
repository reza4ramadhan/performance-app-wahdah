"use client";

// Galat di root layout sendiri (mis. tema atau font gagal). Menggantikan app/layout.tsx saat aktif,
// jadi wajib punya <html>, <body>, gaya global, dan font sendiri.

import { Plus_Jakarta_Sans } from "next/font/google";
import { PanelGalat } from "@/components/app/panel-galat";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"], display: "swap" });

export default function GalatGlobal({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="id" className={`${jakarta.variable} antialiased`}>
      <body className="min-h-dvh">
        <title>Terjadi kesalahan · IKP Pegawai WI</title>
        <PanelGalat error={error} retry={retry} />
      </body>
    </html>
  );
}
