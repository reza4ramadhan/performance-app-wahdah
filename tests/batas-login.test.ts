// Uji penghitung percobaan login terhadap PGlite sungguhan: kegagalan serentak harus terhitung semua.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

process.env.IKP_PGLITE_DIR = mkdtempSync(path.join(tmpdir(), "ikp-uji-batas-"));

const { getDb, schema: s } = await import("@/lib/db");
const { catatGagal, terkunci, bersihkan, MAKS_PER_AKUN } = await import("@/lib/batas-login");
const { hitung, naikkan } = await import("@/lib/penghitung");
const { eq } = await import("drizzle-orm");

beforeEach(async () => {
  await (await getDb()).delete(s.rateLimit);
});

describe("batas percobaan login", () => {
  it("kegagalan serentak terhitung semua", async () => {
    const db = await getDb();
    await Promise.all(Array.from({ length: 8 }, () => catatGagal(db, "198701", "10.0.0.1")));
    expect(await hitung(db, "login:198701", 15 * 60_000)).toBe(8);
    expect(await hitung(db, "login-ip:10.0.0.1", 15 * 60_000)).toBe(8);
  });

  it(`terkunci setelah ${MAKS_PER_AKUN} kegagalan, terbuka lagi setelah berhasil masuk`, async () => {
    const db = await getDb();
    for (let i = 0; i < MAKS_PER_AKUN - 1; i++) await catatGagal(db, "198702", "10.0.0.2");
    expect(await terkunci(db, "198702", "10.0.0.2")).toBe(false);
    await catatGagal(db, "198702", "10.0.0.2");
    expect(await terkunci(db, "198702", "10.0.0.2")).toBe(true);
    await bersihkan(db, "198702");
    expect(await terkunci(db, "198702", "10.0.0.2")).toBe(false);
  });

  it("hitungan mulai dari 1 lagi setelah jendela lewat", async () => {
    const db = await getDb();
    const jendela = 15 * 60_000;
    expect(await naikkan(db, "uji", jendela)).toBe(1);
    expect(await naikkan(db, "uji", jendela)).toBe(2);
    await db.update(s.rateLimit).set({ lastRequest: Date.now() - jendela - 1000 }).where(eq(s.rateLimit.key, "uji"));
    expect(await hitung(db, "uji", jendela)).toBe(0);
    expect(await naikkan(db, "uji", jendela)).toBe(1);
  });
});
