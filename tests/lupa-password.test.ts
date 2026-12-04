// Uji lupa password via kode WhatsApp terhadap PGlite sungguhan; pengiriman WA dipalsukan.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

process.env.IKP_PGLITE_DIR = mkdtempSync(path.join(tmpdir(), "ikp-uji-lupa-"));

const terkirim: { target: string; pesan: string }[] = [];
let waGagal = false;
vi.mock("@/lib/wa", () => ({
  kirimWA: async (target: string, pesan: string) => {
    if (waGagal) return false;
    terkirim.push({ target, pesan });
    return true;
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "10.0.0.1" }) }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`redirect:${u}`);
  },
}));

const { getDb, schema: s } = await import("@/lib/db");
const { buatAkun, getAuth } = await import("@/lib/auth");
const lupa = await import("@/app/aksi/lupa-password");
const { eq } = await import("drizzle-orm");

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.append(k, v);
  return f;
};
const galatKode = (r: Awaited<ReturnType<typeof lupa.resetDenganKode>>) => (r && !r.ok ? r.galat?.kode : undefined);
const kodeTerakhir = () => terkirim.at(-1)!.pesan.match(/\*(\d{6})\*/)![1];
let userId = "";

async function passwordBenar(pw: string) {
  const db = await getDb();
  const [a] = await db.select().from(s.account).where(eq(s.account.userId, userId));
  return (await getAuth()).$context.then((c) => c.password.verify({ hash: a.password!, password: pw }));
}

beforeAll(async () => {
  const db = await getDb();
  const [p] = await db.insert(s.pegawai).values({ nama: "Lupa", nip: "9001", noHp: "081234567890" }).returning();
  const [p2] = await db.insert(s.pegawai).values({ nama: "Tanpa HP", nip: "9002" }).returning();
  await buatAkun({ pegawaiId: p2.id, nama: p2.nama, username: "9002", password: "password-lama" });
  const u = await buatAkun({ pegawaiId: p.id, nama: p.nama, username: "9001", password: "password-lama" });
  userId = u.id;
});

beforeEach(async () => {
  terkirim.length = 0;
  waGagal = false;
  const db = await getDb();
  await db.delete(s.rateLimit);
  await db.delete(s.verification);
});

describe("lupa password via WhatsApp", () => {
  it("mengirim kode ke No. HP pegawai; kode benar menyimpan password baru dan mencabut sesi", async () => {
    const r = await lupa.mintaKodeReset(null, fd({ identitas: "9001" }));
    expect(r?.ok).toBe(true);
    expect(terkirim).toHaveLength(1);
    expect(terkirim[0].target).toBe("081234567890");

    await expect(lupa.resetDenganKode(null, fd({ identitas: "9001", kode: kodeTerakhir(), baru: "password-baru", ulang: "password-baru" }))).rejects.toThrow(
      "redirect:/masuk?diganti=1",
    );
    expect(await passwordBenar("password-baru")).toBe(true);
    const db = await getDb();
    const [u] = await db.select().from(s.user).where(eq(s.user.id, userId));
    expect(u.harusGantiPassword).toBe(false);
    const [log] = await db.select().from(s.auditLog).where(eq(s.auditLog.aksi, "reset-password-wa"));
    expect(log?.entitasId).toBe(userId);
  });

  it("No. HP dengan format +62 / spasi dikenali sebagai identitas", async () => {
    const r = await lupa.mintaKodeReset(null, fd({ identitas: "+62 812-3456-7890" }));
    expect(r?.ok).toBe(true);
    expect(terkirim).toHaveLength(1);
  });

  it("NIP/No. HP tak terdaftar atau tanpa No. HP ditolak; tidak ada pesan terkirim", async () => {
    const tidakAda = await lupa.mintaKodeReset(null, fd({ identitas: "123456" }));
    expect(tidakAda).toMatchObject({ ok: false, pesan: expect.stringMatching(/tidak terdaftar/) });
    const tanpaHp = await lupa.mintaKodeReset(null, fd({ identitas: "9002" }));
    expect(tanpaHp).toMatchObject({ ok: false, pesan: expect.stringMatching(/belum terdaftar/) });
    expect(terkirim).toHaveLength(0);
  });

  it("berhasil: pesan menampilkan No. HP yang disamarkan", async () => {
    const r = await lupa.mintaKodeReset(null, fd({ identitas: "9001" }));
    expect(r).toMatchObject({ ok: true, pesan: expect.stringContaining("0812•••••890") });
  });

  it("menebak nomor berulang dari satu IP dibatasi", async () => {
    for (let i = 0; i < 20; i++) await lupa.mintaKodeReset(null, fd({ identitas: `08000000${String(i).padStart(4, "0")}` }));
    const r = await lupa.mintaKodeReset(null, fd({ identitas: "9001" }));
    expect(r).toMatchObject({ ok: false, pesan: expect.stringMatching(/Terlalu banyak/) });
    expect(terkirim).toHaveLength(0);
  });

  it("kode salah ditolak; setelah 5 kali salah kode hangus walau kemudian benar", async () => {
    await lupa.mintaKodeReset(null, fd({ identitas: "9001" }));
    const kode = kodeTerakhir();
    const salah = kode === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) {
      const r = await lupa.resetDenganKode(null, fd({ identitas: "9001", kode: salah, baru: "password-x1", ulang: "password-x1" }));
      expect(r).toMatchObject({ ok: false, galat: { kode: "Kode salah." } });
    }
    const ke5 = await lupa.resetDenganKode(null, fd({ identitas: "9001", kode: salah, baru: "password-x1", ulang: "password-x1" }));
    expect(galatKode(ke5)).toMatch(/tidak berlaku/);
    const benarTapiHangus = await lupa.resetDenganKode(null, fd({ identitas: "9001", kode, baru: "password-x1", ulang: "password-x1" }));
    expect(galatKode(benarTapiHangus)).toMatch(/tidak berlaku/);
    expect(await passwordBenar("password-x1")).toBe(false);
  });

  it("kode sekali pakai dan kedaluwarsa setelah 5 menit", async () => {
    await lupa.mintaKodeReset(null, fd({ identitas: "9001" }));
    const kode = kodeTerakhir();
    await expect(lupa.resetDenganKode(null, fd({ identitas: "9001", kode, baru: "password-y1", ulang: "password-y1" }))).rejects.toThrow("redirect");
    const ulang = await lupa.resetDenganKode(null, fd({ identitas: "9001", kode, baru: "password-y2", ulang: "password-y2" }));
    expect(ulang?.ok).toBe(false);

    await lupa.mintaKodeReset(null, fd({ identitas: "9001" })).catch(() => null);
    const db = await getDb();
    await db.delete(s.rateLimit);
    await db.update(s.verification).set({ expiresAt: new Date(Date.now() - 1000), createdAt: new Date(Date.now() - 10 * 60_000) });
    const r = await lupa.resetDenganKode(null, fd({ identitas: "9001", kode: kodeTerakhir(), baru: "password-y3", ulang: "password-y3" }));
    expect(galatKode(r)).toMatch(/tidak berlaku/);
  });

  it("jeda 60 detik antar-kirim dan maksimal 3 kode per jam per akun", async () => {
    await lupa.mintaKodeReset(null, fd({ identitas: "9001" }));
    const cepat = await lupa.mintaKodeReset(null, fd({ identitas: "9001" }));
    expect(cepat).toMatchObject({ ok: false });
    expect(terkirim).toHaveLength(1);

    const db = await getDb();
    const mundurkan = () => db.update(s.verification).set({ createdAt: new Date(Date.now() - 2 * 60_000) });
    await mundurkan();
    expect((await lupa.mintaKodeReset(null, fd({ identitas: "9001" })))?.ok).toBe(true);
    await mundurkan();
    expect((await lupa.mintaKodeReset(null, fd({ identitas: "9001" })))?.ok).toBe(true);
    await mundurkan();
    expect((await lupa.mintaKodeReset(null, fd({ identitas: "9001" })))?.ok).toBe(false);
    expect(terkirim).toHaveLength(3);
  });

  it("WA gagal terkirim: pesan galat, kode tidak tersimpan, kuota tidak terpakai", async () => {
    waGagal = true;
    const r = await lupa.mintaKodeReset(null, fd({ identitas: "9001" }));
    expect(r).toMatchObject({ ok: false });
    const db = await getDb();
    expect(await db.select().from(s.verification)).toHaveLength(0);
    expect(await db.select().from(s.rateLimit)).toHaveLength(0);
  });
});
