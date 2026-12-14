// Pool Neon: koneksi menganggur yang terputus tidak boleh mematikan proses.

import { describe, expect, it, vi } from "vitest";
import { buatDb } from "@/lib/db/koneksi";

// Alamat yang tidak bisa dihubungi: pool dibuat tanpa pernah tersambung.
const URL_PALSU = "postgres://x:x@127.0.0.1:1/x";

describe("koneksi Neon", () => {
  it("galat koneksi menganggur ditangani pool, tidak menjadi uncaught exception", async () => {
    const { db, tutup } = await buatDb(URL_PALSU);
    const pool = db.$client;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Tanpa pendengar "error", emit ini melempar (inilah yang mematikan proses di produksi).
    expect(() => pool.emit("error", new Error("Connection terminated unexpectedly"))).not.toThrow();
    expect(log).toHaveBeenCalledWith("[db] koneksi menganggur terputus:", "Connection terminated unexpectedly");
    log.mockRestore();
    await tutup();
  });

  it("koneksi menganggur ditutup cepat dan pool terpasang ke Vercel (attachDatabasePool)", async () => {
    const { db, tutup } = await buatDb(URL_PALSU);
    expect(db.$client.options.idleTimeoutMillis).toBe(5_000);
    expect(db.$client.listenerCount("release")).toBe(1);
    await tutup();
  });
});
