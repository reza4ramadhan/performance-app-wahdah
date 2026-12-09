import { describe, expect, it } from "vitest";
import { bulanWajibKegiatan } from "./kegiatan-wajib";

describe("kewajiban input kegiatan SKUO", () => {
  it("bulan ini saja sebelum tanggal 25; mulai tanggal 25 juga bulan depan", () => {
    expect(bulanWajibKegiatan("2026-11-24")).toEqual(["2026-11"]);
    expect(bulanWajibKegiatan("2026-11-25")).toEqual(["2026-11", "2026-12"]);
    expect(bulanWajibKegiatan("2026-12-28")).toEqual(["2026-12", "2027-01"]);
  });

});

describe("bulan berikutnya (kegiatan ditunda)", () => {
  it("tanggal sama bulan depan, dibatasi akhir bulan, melewati pergantian tahun", async () => {
    const { bulanBerikutnya } = await import("./kegiatan-wajib");
    expect(bulanBerikutnya("2026-11-13")).toBe("2026-12-13");
    expect(bulanBerikutnya("2027-01-31")).toBe("2027-02-28");
    expect(bulanBerikutnya("2026-12-20")).toBe("2027-01-20");
  });
});
