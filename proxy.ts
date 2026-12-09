// 1. Mode pemeliharaan (lib/pemeliharaan.ts): semua halaman dialihkan ke /pemeliharaan, API dijawab 503.
// 2. Pemeriksaan optimistis: tanpa cookie sesi → ke halaman masuk.
//    Otorisasi sebenarnya tetap di lib/sesi.ts (setiap halaman dan Server Action).

import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_LEWATI, kunciSah, LEWATI_DETIK, pemeliharaanAktif } from "@/lib/pemeliharaan";

const HALAMAN_PEMELIHARAAN = "/pemeliharaan";

function pemeliharaan(req: NextRequest): NextResponse | null {
  const { pathname, searchParams } = req.nextUrl;

  if (!pemeliharaanAktif()) {
    // Halaman pemeliharaan tidak berguna saat aplikasi normal.
    return pathname === HALAMAN_PEMELIHARAAN ? NextResponse.redirect(new URL("/", req.url)) : null;
  }

  // Admin membuka ?kunci=… sekali → cookie lewati, lalu kembali ke alamat yang sama tanpa kunci di URL.
  const kunci = searchParams.get("kunci");
  if (kunci && kunciSah(kunci)) {
    const bersih = req.nextUrl.clone();
    bersih.searchParams.delete("kunci");
    if (bersih.pathname === HALAMAN_PEMELIHARAAN) bersih.pathname = "/";
    const res = NextResponse.redirect(bersih);
    res.cookies.set(COOKIE_LEWATI, kunci, { httpOnly: true, secure: req.nextUrl.protocol === "https:", sameSite: "lax", path: "/", maxAge: LEWATI_DETIK });
    return res;
  }
  if (kunciSah(req.cookies.get(COOKIE_LEWATI)?.value)) return null;

  // Cron punya keputusannya sendiri (app/api/cron), login tetap hidup untuk Admin yang melewati.
  if (pathname.startsWith("/api/cron/") || pathname.startsWith("/api/auth/")) return null;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ galat: "Aplikasi sedang dalam pemeliharaan." }, { status: 503, headers: { "Retry-After": "600" } });
  }
  if (pathname === HALAMAN_PEMELIHARAAN) return null;
  return NextResponse.redirect(new URL(HALAMAN_PEMELIHARAAN, req.url));
}

export function proxy(req: NextRequest) {
  const hasil = pemeliharaan(req);
  if (hasil) return hasil;

  const { pathname } = req.nextUrl;
  const publik = pathname.startsWith("/masuk") || pathname.startsWith("/api/") || pathname === HALAMAN_PEMELIHARAAN;
  if (!publik && !getSessionCookie(req)) {
    return NextResponse.redirect(new URL("/masuk", req.url));
  }
  return NextResponse.next();
}

export const config = {
  // Semua halaman dan API, kecuali aset statis, manifest, dan service worker.
  matcher: ["/((?!_next/|sw\\.js|manifest\\.webmanifest|ikon-|logo-|favicon).*)"],
};
