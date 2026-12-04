// Kirim pesan WhatsApp lewat gateway Fonnte (https://fonnte.com). Satu-satunya titik yang
// bergantung pada penyedia: untuk pindah ke WAHA / WhatsApp Cloud API cukup ganti fungsi ini.

import "server-only";

/** true bila pesan diterima gateway. Tanpa FONNTE_TOKEN di luar produksi, pesan hanya dicetak ke log. */
export async function kirimWA(target: string, pesan: string): Promise<boolean> {
  const token = process.env.FONNTE_TOKEN?.trim();
  if (!token) {
    if (process.env.NODE_ENV === "production") {
      console.error("[wa] FONNTE_TOKEN belum diisi");
      return false;
    }
    console.info(`[wa] (dev, tidak dikirim) ke ${target}:\n${pesan}`);
    return true;
  }
  const body = new FormData();
  body.set("target", target);
  body.set("message", pesan);
  body.set("countryCode", "62"); // 08xx → 628xx
  try {
    const res = await fetch("https://api.fonnte.com/send", {
      method: "POST",
      headers: { Authorization: token },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => null)) as { status?: boolean; reason?: string; id?: unknown; process?: string } | null;
    if (!res.ok || json?.status !== true) {
      console.error("[wa] Fonnte menolak:", res.status, json?.reason ?? "");
      return false;
    }
    console.info(`[wa] diterima Fonnte → …${target.slice(-4)} (id ${JSON.stringify(json.id ?? null)}, ${json.process ?? "-"})`);
    return true;
  } catch (e) {
    console.error("[wa] gagal menghubungi Fonnte:", (e as Error).message);
    return false;
  }
}
