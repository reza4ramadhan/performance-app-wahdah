// Logger Better Auth: token sesi dan parameter kueri tidak boleh sampai ke log.

import { afterEach, describe, expect, it, vi } from "vitest";
import { logAuth, samarkan, teksLog } from "@/lib/log-auth";

// Token rekaan dengan format yang sama (32 karakter alfanumerik), bukan token sungguhan.
const TOKEN = "AbCdEf0123456789GhIjKl0123456789";

/** Bentuk galat yang dicatat Better Auth saat kueri sesi gagal (drizzle: query + params + cause). */
function galatKueri() {
  const e = new Error(`Failed query: select "id", "token" from "session" where "session"."token" = $1\nparams: ${TOKEN}`) as Error & { query: string; params: string[] };
  e.query = 'select "id", "token" from "session" where "session"."token" = $1';
  e.params = [TOKEN];
  e.cause = new Error("Connection terminated unexpectedly");
  return e;
}

afterEach(() => vi.restoreAllMocks());

describe("log Better Auth", () => {
  it("token sesi tidak muncul di pesan, properti params, maupun objek where", () => {
    const teks = teksLog("INTERNAL_SERVER_ERROR", [galatKueri(), { where: [{ field: "token", value: TOKEN }] }]);
    expect(teks).not.toContain(TOKEN);
    expect(teks).toContain("[disamarkan]");
    // Yang berguna untuk menelusuri masalah tetap ada.
    expect(teks).toContain("Failed query");
    expect(teks).toContain("Connection terminated unexpectedly");
  });

  it("tidak menyamarkan teks biasa, angka, atau string yang lebih panjang/pendek dari 32", () => {
    expect(samarkan("Base URL is not set. 2026-12-14 sesi 30 hari")).toBe("Base URL is not set. 2026-12-14 sesi 30 hari");
    expect(samarkan(`x${TOKEN}`)).toBe(`x${TOKEN}`);
  });

  it("error ke console.error, warn ke console.warn, dengan penanda [Better Auth]", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    logAuth("error", "INTERNAL_SERVER_ERROR", galatKueri());
    logAuth("warn", "Base URL is not set.");
    expect(err).toHaveBeenCalledOnce();
    expect(String(err.mock.calls[0][0])).toMatch(/^\[Better Auth\] INTERNAL_SERVER_ERROR/);
    expect(String(err.mock.calls[0][0])).not.toContain(TOKEN);
    expect(warn).toHaveBeenCalledWith("[Better Auth] Base URL is not set.");
  });
});
