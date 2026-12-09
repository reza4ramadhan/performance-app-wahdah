import { describe, expect, it } from "vitest";
import { batasTanggalTertentu, jadwalRutin, jatuhPada, labelAturan, rentangPasang, setBerlaku, ujungJadwal, type ItemRutin, type Pemasangan } from "./set-tugas";

const pasang = (setTugasId: string | null, berlakuMulai: string, jam = "08:00"): Pemasangan => ({ setTugasId, berlakuMulai, dibuatPada: new Date(`${berlakuMulai}T${jam}:00Z`) });
const item = (id: string, o: Partial<ItemRutin> = {}): ItemRutin => ({ id, frekuensi: "harian", hari: null, tanggalBulan: null, tanggalTertentu: null, jamTenggat: "08:00", aktif: true, ...o });

describe("Set Tugas", () => {
  it("susunan sebelumnya otomatis berlanjut; yang terbaru untuk tanggal mulai yang sama menang", () => {
    const p = [pasang("pagi", "2026-11-16"), pasang("malam", "2026-11-30"), pasang("gerbang", "2026-11-30", "09:00")];
    expect(setBerlaku(p, "2026-11-26")).toEqual(["pagi"]); // pekan 23 Nov: tidak diubah → berlanjut
    expect(setBerlaku(p, "2026-12-02")).toEqual(["gerbang"]);
    expect(setBerlaku(p, "2026-11-13")).toEqual([]);
    expect(setBerlaku([pasang("pagi", "2026-11-16"), pasang(null, "2026-11-23")], "2026-11-26")).toEqual([]);
  });

  it("harian = hari kerja; pekanan pada hari terpilih; tugas lewat tengah malam bertenggat esok hari", () => {
    const j = jadwalRutin({
      dari: "2026-11-26", // Kamis
      sampai: "2026-11-30", // Senin
      libur: new Set(["2026-11-27"]),
      pasang: [pasang("malam", "2026-11-23")],
      item: new Map([["malam", [item("patroli", { jamTenggat: "22:00" }), item("tutup", { jamTenggat: "05:00" }), item("apar", { frekuensi: "pekanan", hari: 6, jamTenggat: "11:00" }), item("lama", { aktif: false })]]]),
      gantiHari: new Map([["malam", "06:00"]]),
    });
    // Sabtu 28 Nov hari kerja; Jumat 27 Nov libur; Minggu 29 Nov bukan hari kerja.
    expect(j.filter((x) => x.itemId === "patroli").map((x) => x.tanggal)).toEqual(["2026-11-26", "2026-11-28", "2026-11-30"]);
    expect(j.find((x) => x.itemId === "tutup" && x.tanggal === "2026-11-26")?.tenggat).toBe("2026-11-27");
    expect(j.filter((x) => x.itemId === "apar").map((x) => x.tanggal)).toEqual(["2026-11-28"]);
    expect(j.some((x) => x.itemId === "lama")).toBe(false);
  });

  it("beberapa set sekaligus: tugas semua set terbit; baris lama (satu set) tetap terbaca", () => {
    const p: Pemasangan[] = [pasang("pagi", "2026-11-16"), { setTugasId: "pagi", setTugasIds: ["pagi", "gerbang"], berlakuMulai: "2026-12-10", dibuatPada: new Date("2026-12-09T08:00:00Z") }];
    expect(setBerlaku(p, "2026-12-09")).toEqual(["pagi"]);
    expect(setBerlaku(p, "2026-12-10")).toEqual(["pagi", "gerbang"]);
    const j = jadwalRutin({ dari: "2026-12-09", sampai: "2026-12-10", libur: new Set(), pasang: p, item: new Map([["pagi", [item("patroli")]], ["gerbang", [item("kunci", { jamTenggat: "21:00" })]]]) });
    expect(j.map((x) => `${x.tanggal} ${x.itemId}`)).toEqual(["2026-12-09 patroli", "2026-12-10 patroli", "2026-12-10 kunci"]);
  });

  it("pemasangan per bulan: bulan ini mulai besok, bulan depan mulai tanggal 1; berlaku sampai diganti", () => {
    expect(rentangPasang("ini", "2026-12-09")).toEqual({ periode: "2026-12", mulai: "2026-12-10", akhir: "2026-12-31" });
    expect(rentangPasang("depan", "2026-12-09")).toEqual({ periode: "2027-01", mulai: "2027-01-01", akhir: "2027-01-31" });
    const p = [pasang("pagi", "2026-11-16"), pasang("malam", "2026-12-10"), pasang("gerbang", "2027-01-01")];
    expect(setBerlaku(p, "2026-12-09")).toEqual(["pagi"]);
    expect(setBerlaku(p, "2026-12-10")).toEqual(["malam"]);
    expect(setBerlaku(p, "2027-03-15")).toEqual(["gerbang"]);
  });

  it("bulanan tetap di tanggalnya walau libur; bulan pendek memakai tanggal terakhir", () => {
    const b = { frekuensi: "bulanan" as const, hari: null, tanggalBulan: 31, tanggalTertentu: null };
    const libur = new Set(["2027-01-31"]);
    expect(jatuhPada(b, "2027-01-31", libur)).toBe(true); // Minggu & libur tetap
    expect(jatuhPada(b, "2027-02-28", libur)).toBe(true);
    expect(jatuhPada(b, "2027-02-27", libur)).toBe(false);
    expect(jatuhPada({ ...b, tanggalBulan: 25 }, "2026-12-25", new Set(["2026-12-25"]))).toBe(true);
    expect(labelAturan({ ...b, tanggalBulan: 25 })).toBe("Sebulan sekali · tanggal 25");
  });

  it("tanggal tertentu: hanya tanggal terpilih; batas 12 bulan", () => {
    const j = jadwalRutin({
      dari: "2027-01-01",
      sampai: "2027-01-31",
      libur: new Set(),
      pasang: [pasang("s", "2026-12-01")],
      item: new Map([["s", [item("rapat", { frekuensi: "tertentu", tanggalTertentu: ["2027-01-15", "2027-01-17", "2027-02-12"] })]]]),
    });
    expect(j.map((x) => x.tanggal)).toEqual(["2027-01-15", "2027-01-17"]);
    expect(labelAturan({ frekuensi: "tertentu", hari: null, tanggalBulan: null, tanggalTertentu: ["2027-02-12", "2027-01-15"] }, "2027-01-20")).toBe("2 tanggal · berikutnya 12 Feb 2027");
    expect(batasTanggalTertentu("2026-12-09")).toBe("2027-12-09");
    expect(batasTanggalTertentu("2027-03-31")).toBe("2028-03-31");
    expect(batasTanggalTertentu("2027-02-28")).toBe("2028-02-28");
  });

  it("ujung jadwal = Minggu pekan depan", () => {
    expect(ujungJadwal("2026-11-26")).toBe("2026-12-06");
  });
});
