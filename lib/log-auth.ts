// Logger Better Auth yang menyamarkan data rahasia sebelum ditulis ke log (Vercel menyimpan log server).
// Tanpa ini, kueri yang gagal dicatat lengkap dengan parameternya, termasuk token sesi: siapa pun yang membaca
// log bisa masuk sebagai pegawai itu. Tanpa "server-only": dipakai lib/auth-config.ts, yang juga dipakai skrip.

import { inspect } from "node:util";

type Level = "debug" | "info" | "success" | "warn" | "error";

const DISAMARKAN = "[disamarkan]";

/**
 * Samarkan teks log: baris/isi `params` kueri, dan setiap string 32 karakter alfanumerik
 * (format token sesi dan id Better Auth).
 */
export function samarkan(teks: string): string {
  return teks
    .replace(/(params:\s*)(\[[^\]]*\]|[^\n]*)/g, `$1${DISAMARKAN}`)
    .replace(/(?<![A-Za-z0-9])[A-Za-z0-9]{32}(?![A-Za-z0-9])/g, DISAMARKAN);
}

/** Ubah pesan dan argumen log menjadi satu teks tersamar. */
export function teksLog(pesan: string, args: unknown[]): string {
  const bagian = [pesan, ...args.map((a) => (typeof a === "string" ? a : inspect(a, { depth: 4, breakLength: Infinity })))];
  return samarkan(bagian.join(" "));
}

export function logAuth(level: Level, pesan: string, ...args: unknown[]) {
  const teks = `[Better Auth] ${teksLog(pesan, args)}`;
  if (level === "error") console.error(teks);
  else if (level === "warn") console.warn(teks);
  else console.log(teks);
}
