// Koneksi Neon: aplikasi lewat HTTP dengan transaksi sekali pakai; skrip lewat pool WebSocket.

import { Pool } from "@neondatabase/serverless";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buatDb } from "@/lib/db/koneksi";

// Alamat yang tidak bisa dihubungi: tidak ada kueri yang benar-benar sampai ke basis data.
const URL_PALSU = "postgres://x:x@127.0.0.1:1/x";

afterEach(() => vi.restoreAllMocks());

describe("koneksi Neon untuk aplikasi", () => {
  it("kueri biasa lewat HTTP: tidak ada pool yang bertahan", async () => {
    const { db, tutup } = await buatDb(URL_PALSU, { aplikasi: true });
    // Klien HTTP Neon berupa fungsi kueri, bukan Pool.
    expect(db.$client).not.toBeInstanceOf(Pool);
    await tutup();
  });

  it("transaksi membuka pool sendiri dan selalu menutupnya, juga saat koneksi gagal", async () => {
    const end = vi.spyOn(Pool.prototype, "end");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { db } = await buatDb(URL_PALSU, { aplikasi: true });
    await expect(db.transaction(async () => "tidak pernah sampai")).rejects.toThrow();
    expect(end).toHaveBeenCalledOnce();
  });
});

describe("koneksi Neon untuk skrip", () => {
  it("galat koneksi di pool ditangani, tidak menjadi uncaught exception", async () => {
    const { db, tutup } = await buatDb(URL_PALSU);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Tanpa pendengar "error", emit ini melempar dan mematikan proses.
    expect(() => db.$client.emit("error", new Error("Connection terminated unexpectedly"))).not.toThrow();
    expect(log).toHaveBeenCalledWith("[db] koneksi WebSocket terputus:", "Connection terminated unexpectedly");
    await tutup();
  });
});
