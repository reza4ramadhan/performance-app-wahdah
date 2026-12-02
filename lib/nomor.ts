/**
 * Normalisasi NIP / No. HP: hanya huruf & angka, +62 → 0.
 * Membuang juga karakter tak terlihat (mis. U+202A/U+202C yang ikut saat menyalin nomor dari WhatsApp),
 * karena nilai ini dipakai sebagai username login.
 */
export function nomor(x: string | null | undefined = ""): string {
  const t = (x ?? "").normalize("NFKC").replace(/[^0-9A-Za-z+]/g, "");
  return t.replace(/^\+62/, "0").replace(/\+/g, "");
}
