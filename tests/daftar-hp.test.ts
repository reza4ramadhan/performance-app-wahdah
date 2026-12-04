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
const { calonPegawai, daftarPengajuan, sarankanPegawai } = await import("@/lib/daftar-hp");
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
  const [p] = await db.insert(s.pegawai).values({ nama: "Muh. Yusuf Tanpa HP", nip: "7001" }).returning();
  const [p2] = await db.insert(s.pegawai).values({ nama: "Punya HP", nip: "7002", noHp: "081111111111" }).returning();
  const [adm] = await db.insert(s.pegawai).values({ nama: "Admin", nip: "7000" }).returning();
  await db.insert(s.pegawai).values({ nama: "Belum Punya Akun", nip: "7003" });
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

async function ajukan(noHp = "082222222222", nama = "muh yusuf") {
  expect((await daftar.mintaKodeDaftar(null, fd({ nama, noHp })))?.ok).toBe(true);
  return daftar.ajukanNoHp(null, fd({ nama, noHp, kode: kodeTerakhir() }));
}
const setujui = (noHp: string, id: string) => daftar.setujuiNoHp(noHp, null, fd({ pegawaiId: id }));

describe("daftarkan No. HP (tanpa NIP)", () => {
  it("nama + nomor → kode ke nomor itu → pengajuan; Admin menautkan ke pegawai → No. HP tercatat dan lupa password bisa dipakai", async () => {
    const r = await ajukan("+62 822-2222-2222");
    expect(r?.ok).toBe(true);
    expect(terkirim[0].target).toBe("082222222222");
    const db = await getDb();
    expect(await daftarPengajuan(db)).toMatchObject([{ noHp: "082222222222", nama: "muh yusuf" }]);

    expect(await setujui("082222222222", pegawaiId)).toMatchObject({ ok: true });
    const [baru] = await db.select().from(s.pegawai).where(eq(s.pegawai.id, pegawaiId));
    expect(baru.noHp).toBe("082222222222");
    expect(await daftarPengajuan(db)).toHaveLength(0);
    expect(terkirim.at(-1)).toMatchObject({ target: "082222222222", pesan: expect.stringContaining("Lupa password") });

    await db.delete(s.rateLimit);
    expect((await lupa.mintaKodeReset(null, fd({ identitas: "082222222222" })))?.ok).toBe(true);
  });

  it("calon hanya pegawai aktif berakun tanpa No. HP; saran nama cocok walau beda tanda baca/urutan sebagian", async () => {
    const calon = await calonPegawai(await getDb());
    expect(calon.map((c) => c.nama)).toEqual(["Muh. Yusuf Tanpa HP"]);
    expect(sarankanPegawai("MUH YUSUF", calon)).toBe(pegawaiId);
    expect(sarankanPegawai("Budi", calon)).toBeNull();
    expect(sarankanPegawai("", calon)).toBeNull();
  });

  it("kode salah tidak membuat pengajuan; kode untuk nomor lain tidak berlaku", async () => {
    await daftar.mintaKodeDaftar(null, fd({ nama: "Yusuf", noHp: "082222222222" }));
    const kode = kodeTerakhir();
    const salah = kode === "000000" ? "111111" : "000000";
    expect(await daftar.ajukanNoHp(null, fd({ nama: "Yusuf", noHp: "082222222222", kode: salah }))).toMatchObject({ ok: false, galat: { kode: "Kode salah." } });
    expect((await daftar.ajukanNoHp(null, fd({ nama: "Yusuf", noHp: "083333333333", kode })))?.ok).toBe(false);
    expect(await daftarPengajuan(await getDb())).toHaveLength(0);
  });

  it("nomor yang sudah terdaftar, nomor tidak valid, dan nama kosong ditolak tanpa mengirim WA", async () => {
    expect(await daftar.mintaKodeDaftar(null, fd({ nama: "Siapa", noHp: "081111111111" }))).toMatchObject({ ok: false, galat: { noHp: expect.any(String) } });
    expect(await daftar.mintaKodeDaftar(null, fd({ nama: "Siapa", noHp: "12345" }))).toMatchObject({ ok: false, galat: { noHp: expect.any(String) } });
    expect(await daftar.mintaKodeDaftar(null, fd({ nama: " ", noHp: "082222222222" }))).toMatchObject({ ok: false, galat: { nama: expect.any(String) } });
    expect(terkirim).toHaveLength(0);
  });

  it("Admin wajib memilih pegawai; pegawai yang sudah punya No. HP / belum berakun tidak bisa dipilih; bukan Admin ditolak", async () => {
    await ajukan();
    const db = await getDb();
    expect(await daftar.setujuiNoHp("082222222222", null, fd({}))).toMatchObject({ ok: false, galat: { pegawaiId: expect.any(String) } });
    const [punya] = await db.select().from(s.pegawai).where(eq(s.pegawai.nip, "7002"));
    expect(await setujui("082222222222", punya.id)).toMatchObject({ ok: false, pesan: expect.stringContaining("sudah punya No. HP") });
    const [tanpaAkun] = await db.select().from(s.pegawai).where(eq(s.pegawai.nip, "7003"));
    expect(await setujui("082222222222", tanpaAkun.id)).toMatchObject({ ok: false, pesan: expect.stringContaining("belum punya akun") });
    adalahAdmin = false;
    await expect(setujui("082222222222", pegawaiId)).rejects.toThrow("redirect");
    expect(await daftarPengajuan(db)).toHaveLength(1);
  });

  it("Admin menolak → pengajuan hilang, pemohon diberi tahu", async () => {
    await ajukan();
    expect(await daftar.tolakNoHp("082222222222")).toMatchObject({ ok: true });
    const db = await getDb();
    expect(await daftarPengajuan(db)).toHaveLength(0);
    expect(terkirim.at(-1)).toMatchObject({ target: "082222222222", pesan: expect.stringContaining("belum bisa disetujui") });
    const [pg] = await db.select().from(s.pegawai).where(eq(s.pegawai.id, pegawaiId));
    expect(pg.noHp).toBeNull();
  });
});
