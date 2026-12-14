// IP peminta: header Vercel didahulukan, x-forwarded-for hanya cadangan.

import { describe, expect, it, vi } from "vitest";

let h = new Headers();
vi.mock("next/headers", () => ({ headers: async () => h }));
const { ipPeminta } = await import("@/lib/reset-wa");

describe("ipPeminta", () => {
  it("memakai x-vercel-forwarded-for walau x-forwarded-for berbeda", async () => {
    h = new Headers({ "x-vercel-forwarded-for": "203.0.113.7", "x-forwarded-for": "1.2.3.4, 203.0.113.7" });
    expect(await ipPeminta()).toBe("203.0.113.7");
  });
  it("cadangan x-forwarded-for (lokal/pengujian), entri pertama", async () => {
    h = new Headers({ "x-forwarded-for": "10.0.0.1, 10.0.0.2" });
    expect(await ipPeminta()).toBe("10.0.0.1");
  });
  it("tanpa header → lokal", async () => {
    h = new Headers();
    expect(await ipPeminta()).toBe("lokal");
  });
});
