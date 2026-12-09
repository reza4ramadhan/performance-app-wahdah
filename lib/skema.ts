// Potongan skema zod yang dipakai bersama Server Action dan form (format tanggal, periode, jam, link),
// serta pengubah galat zod ke bentuk `galat` per field pada HasilAksi.

import { z } from "zod";

/** Galat zod → { field: pesan } (field = segmen path pertama), untuk `gagal(pesan, galat)`. */
export const galatDari = (e: z.ZodError): Record<string, string> => Object.fromEntries(e.issues.map((i) => [String(i.path[0]), i.message]));

/** YYYY-MM-DD */
export const zTanggal = (pesan = "Isi tanggal.") => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, pesan);

/** YYYY-MM */
export const zPeriode = (pesan?: string) => z.string().regex(/^\d{4}-\d{2}$/, pesan);

/** HH:MM (00:00–23:59) */
export const zJam = (pesan = "Isi jam tenggat.") => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, pesan);

/** Alamat http(s) lengkap. */
export const zLink = (pesan = "Link harus alamat lengkap (https://…).") => z.url({ protocol: /^https?$/, error: pesan });
