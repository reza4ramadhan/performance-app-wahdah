// Uji pendaftaran No. HP (akun ada, No. HP belum tercatat) terhadap PGlite sungguhan; WA dipalsukan.

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

process.env.IKP_PGLITE_DIR = mkdtempSync(path.join(tmpdir(), "ikp-uji-daftar-hp-"));

const terkirim: { target: string; pesan: string }[] = [];
let adalahAdmin = true;
let adminId = "";
vi.mock("@/lib/wa", () => ({
  kirimWA: async (target: string, pesan: string) => {
    terkirim.push({ target, pesan });
    return true;
  },
}));
vi.mock("next/cache", () => ({ refresh: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "10.0.0.2" }) }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`redirect:${u}`);
  },
}));
vi.mock("@/lib/sesi", () => ({
  wajibPeran: async () => {
    if (!adalahAdmin) throw new Error("redirect:/?akses=ditolak");
    return { pegawaiId: adminId, peran: new Set(["admin"]) };
  },
}));

const { getDb, schema: s } = await import("@/lib/db");
const { buatAkun } = await import("@/lib/auth");
const daftar = await import("@/app/aksi/daftar-hp");
const lupa = await import("@/app/aksi/lupa-password");
const { daftarPengajuan } = await import("@/lib/daftar-hp");
const { eq } = await import("drizzle-orm");

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.append(k, v);
  return f;
};
const kodeTerakhir = () => terkirim.at(-1)!.pesan.match(/\*(\d{6})\*/)![1];
let pegawaiId = "";

beforeAll(async () => {
  const db = await getDb();
  const [p] = await db.insert(s.pegawai).values({ nama: "Tanpa HP", nip: "7001" }).returning();
  const [p2] = await db.insert(s.pegawai).values({ nama: "Punya HP", nip: "7002", noHp: "081111111111" }).returning();
  const [adm] = await db.insert(s.pegawai).values({ nama: "Admin", nip: "7000" }).returning();
  await buatAkun({ pegawaiId: p.id, nama: p.nama, username: "7001", password: "password-lama" });
  await buatAkun({ pegawaiId: p2.id, nama: p2.nama, username: "7002", password: "password-lama" });
  pegawaiId = p.id;
  adminId = adm.id;
});

beforeEach(async () => {
  terkirim.length = 0;
  adalahAdmin = true;
  const db = await getDb();
  await db.delete(s.rateLimit);
  await db.delete(s.verification);
  await db.update(s.pegawai).set({ noHp: null }).where(eq(s.pegawai.id, pegawaiId));
});

async function ajukan(noHp = "082222222222") {
  expect((await daftar.mintaKodeDaftar(null, fd({ nip: "7001", noHp })))?.ok).toBe(true);
  return daftar.ajukanNoHp(null, fd({ nip: "7001", noHp, kode: kodeTerakhir() }));
}

describe("daftarkan No. HP", () => {
  it("kode dikirim ke nomor baru; kode benar → pengajuan; Admin setuju → No. HP tercatat dan lupa password bisa dipakai", async () => {
    const r = await ajukan("+62 822-2222-2222");
    expect(r?.ok).toBe(true);
    expect(terkirim[0].target).toBe("082222222222");
    const db = await getDb();
    const [pg] = await db.select().from(s.pegawai).where(eq(s.pegawai.id, pegawaiId));
    expect(pg.noHp).toBeNull();
    expect(await daftarPengajuan(db)).toMatchObject([{ pegawaiId, noHp: "082222222222", nip: "7001" }]);

    expect(await daftar.setujuiNoHp(pegawaiId)).toMatchObject({ ok: true });
    const [baru] = await db.select().from(s.pegawai).where(eq(s.pegawai.id, pegawaiId));
    expect(baru.noHp).toBe("082222222222");
    expect(await daftarPengajuan(db)).toHaveLength(0);
    expect(terkirim.at(-1)).toMatchObject({ target: "082222222222", pesan: expect.stringContaining("sudah terdaftar") });

    await db.delete(s.rateLimit);
    expect((await lupa.mintaKodeReset(null, fd({ identitas: "082222222222" })))?.ok).toBe(true);
  });

  it("kode salah tidak membuat pengajuan; kode untuk nomor lain tidak berlaku", async () => {
    await daftar.mintaKodeDaftar(null, fd({ nip: "7001", noHp: "082222222222" }));
    const kode = kodeTerakhir();
    const salah = kode === "000000" ? "111111" : "000000";
    expect(await daftar.ajukanNoHp(null, fd({ nip: "7001", noHp: "082222222222", kode: salah }))).toMatchObject({ ok: false, galat: { kode: "Kode salah." } });
    const tukar = await daftar.ajukanNoHp(null, fd({ nip: "7001", noHp: "083333333333", kode }));
    expect(tukar?.ok).toBe(false);
    expect(await daftarPengajuan(await getDb())).toHaveLength(0);
  });

  it("NIP tak terdaftar, akun yang sudah punya No. HP, nomor milik akun lain, dan nomor tidak valid ditolak tanpa mengirim WA", async () => {
    expect(await daftar.mintaKodeDaftar(null, fd({ nip: "9999", noHp: "082222222222" }))).toMatchObject({ ok: false, galat: { nip: expect.any(String) } });
    expect(await daftar.mintaKodeDaftar(null, fd({ nip: "7002", noHp: "082222222222" }))).toMatchObject({ ok: false, pesan: expect.stringContaining("0811") });
    expect(await daftar.mintaKodeDaftar(null, fd({ nip: "7001", noHp: "081111111111" }))).toMatchObject({ ok: false, galat: { noHp: expect.any(String) } });
    expect(await daftar.mintaKodeDaftar(null, fd({ nip: "7001", noHp: "12345" }))).toMatchObject({ ok: false, galat: { noHp: expect.any(String) } });
    expect(terkirim).toHaveLength(0);
  });

  it("Admin menolak → pengajuan hilang, No. HP tetap kosong; bukan Admin tidak bisa menyetujui", async () => {
    await ajukan();
    adalahAdmin = false;
    await expect(daftar.setujuiNoHp(pegawaiId)).rejects.toThrow("redirect");
    adalahAdmin = true;
    expect(await daftar.tolakNoHp(pegawaiId)).toMatchObject({ ok: true });
    const db = await getDb();
    expect(await daftarPengajuan(db)).toHaveLength(0);
    const [pg] = await db.select().from(s.pegawai).where(eq(s.pegawai.id, pegawaiId));
    expect(pg.noHp).toBeNull();
    const [log] = await db.select().from(s.auditLog).where(eq(s.auditLog.aksi, "tolak-no-hp"));
    expect(log?.entitasId).toBe(pegawaiId);
  });

  it("persetujuan ditolak bila nomor sudah dipakai pegawai lain sejak diajukan", async () => {
    await ajukan("084444444444");
    const db = await getDb();
    await db.update(s.pegawai).set({ noHp: "084444444444" }).where(eq(s.pegawai.nip, "7002"));
    expect(await daftar.setujuiNoHp(pegawaiId)).toMatchObject({ ok: false, pesan: expect.stringContaining("sudah dipakai") });
    await db.update(s.pegawai).set({ noHp: "081111111111" }).where(eq(s.pegawai.nip, "7002"));
  });
});
