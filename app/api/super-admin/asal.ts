/** Permintaan berasal dari halaman aplikasi ini sendiri (fetch same-origin), bukan dari situs lain. */
export function asalSah(req: Request): boolean {
  const asal = req.headers.get("origin");
  return req.headers.get("sec-fetch-site") !== "cross-site" && (!asal || asal === new URL(req.url).origin);
}
