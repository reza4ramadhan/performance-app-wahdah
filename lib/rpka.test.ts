import { describe, expect, it } from "vitest";
import { bacaRpka, namaDepartemen, normalNama, rencanaDariRpka, type ItemPdf } from "./rpka";

// Tata letak meniru cetakan SIMAK (posisi x judul kolom & sel), dengan isi buatan.
const i = (x: number, y: number, teks: string, lebar = teks.length * 4.5): ItemPdf => ({ teks, x, y, lebar });
const kepala = (halaman: number): ItemPdf[] => [
  i(363, 670, "RANCANGAN PROGRAM KERJA, KEGIATAN, DAN ANGGARAN"),
  i(331, 653, "BIDANG UJI - LEMBAGA PENDIDIKAN DAI DAN MURABBI"),
  i(492, 635, "TAHUN ANGGARAN 2027"),
  i(83, 600, "NO.", 11.5),
  i(156, 600, "KEGIATAN", 35),
  i(283, 600, "TUJUAN", 26.5),
  i(403, 600, "SASARAN", 31.7),
  i(724, 600, "TEMPAT", 27),
  i(814, 600, "WAKTU", 25),
  i(904, 608, "PENDAPATAN", 45),
  i(1039, 608, "BELANJA", 30),
  ...[515, 885, 1012].map((x) => i(x, 592, "AWAL", 20.4)),
  ...[610, 938, 1065].map((x) => i(x, 592, "PERUBAHAN", 41.6)),
  i(62, 39, "Dicetak Menggunakan SIMAK Versi 2.1.21"),
  i(1064, 39, `Halaman ${halaman} Dari 2`),
];

const hal1: ItemPdf[] = [
  ...kepala(1),
  i(63, 576, "20001.PROGRAM UJI"),
  i(71, 559, "20001.00001", 35.7),
  i(127, 559, "Rapat Perdana", 50),
  i(233, 559, "Tujuan panjang yang membungkus", 126),
  i(233, 549, "ke baris kedua", 40),
  i(800, 559, "2027-03-10 - 2027-", 53),
  i(819, 549, "03-10", 16),
  i(1021, 559, "2,720,000", 27),
  i(1085, 559, "3,000,000", 27),
  i(71, 520, "20001.00002", 35.7),
  i(127, 520, "P e m e l i h a r a a n", 47.7),
  i(191, 520, "A p l i k a s i", 29.8),
  i(127, 510, "Portal", 25),
  i(800, 520, "2027-04-11 - 2027-", 53),
  i(799, 510, "04-11, 2027-04-25 -", 55),
  i(800, 500, "2027-04-25", 35),
  i(1045, 520, "0", 3.4),
  i(1109, 520, "0", 3.4),
  // Baris yang bersambung ke halaman 2.
  i(71, 60, "20001.00003", 35.7),
  i(127, 60, "Proses Belajar", 50),
  i(800, 60, "2027-01-01 - 2027-", 53),
];
const hal2: ItemPdf[] = [
  ...kepala(2),
  i(127, 576, "Mengajar", 30),
  i(819, 576, "12-31", 16),
  i(1085, 590, "12,000,000", 30),
  i(71, 540, "20001.00004", 35.7),
  i(127, 540, "Penyusunan Panduan", 70),
  i(800, 540, "2027-01-01 - 2027-", 53),
  i(819, 530, "01-01", 16),
  i(1085, 540, "1,000,000", 27),
  i(71, 500, "20001.00005", 35.7),
  i(127, 500, "Kemah Tahunan", 50),
  i(800, 500, "2027-08-29 - 2028-", 53),
  i(819, 490, "08-30", 16),
  i(1085, 500, "500,000", 27),
  i(75, 460, "JUMLAH", 27),
  i(1073, 460, "99,999,999", 39),
];

describe("pembaca RPKA SIMAK", () => {
  const h = bacaRpka([hal1, hal2]);

  it("judul, tahun, dan baris per kode kegiatan (termasuk yang bersambung antarhalaman)", () => {
    expect(h).toMatchObject({ judul: "BIDANG UJI - LEMBAGA PENDIDIKAN DAI DAN MURABBI", tahun: 2027 });
    expect(h.baris.map((b) => b.kode)).toEqual(["20001.00001", "20001.00002", "20001.00003", "20001.00004", "20001.00005"]);
    expect(h.baris[0]).toMatchObject({ program: "20001.PROGRAM UJI", nama: "Rapat Perdana", rentang: [["2027-03-10", "2027-03-10"]], belanja: 3_000_000 });
  });

  it("huruf berspasi dirapatkan; beberapa rentang tanggal; belanja nol", () => {
    expect(h.baris[1]).toMatchObject({ nama: "Pemeliharaan Aplikasi Portal", belanja: 0 });
    expect(h.baris[1].rentang).toEqual([["2027-04-11", "2027-04-11"], ["2027-04-25", "2027-04-25"]]);
    expect(h.baris[2]).toMatchObject({ nama: "Proses Belajar Mengajar", rentang: [["2027-01-01", "2027-12-31"]] });
  });

  it("baris JUMLAH tidak ikut ke kegiatan terakhir", () => {
    expect(h.baris[4].belanja).toBe(500_000);
  });

  it("rencana: satu per tanggal, per bulan untuk rentang panjang, 1 Januari = belum dijadwalkan, salah ketik diperbaiki", () => {
    const r = rencanaDariRpka(h.baris, 2027);
    const dari = (kode: string) => r.filter((x) => x.kode === kode);
    expect(dari("20001.00001")).toMatchObject([{ tanggal: "2027-03-10", perluSppSpb: true, kunci: "20001.00001#2027-03-10" }]);
    expect(dari("20001.00002").map((x) => [x.tanggal, x.perluSppSpb])).toEqual([["2027-04-11", false], ["2027-04-25", false]]);
    const pbm = dari("20001.00003");
    expect(pbm).toHaveLength(12);
    expect(pbm[0]).toMatchObject({ tanggal: "2027-01-01", nama: "Proses Belajar Mengajar · Januari" });
    expect(pbm[11]).toMatchObject({ tanggal: "2027-12-01", nama: "Proses Belajar Mengajar · Desember" });
    expect(dari("20001.00004")).toMatchObject([{ tanggal: null, kunci: "20001.00004#belum" }]);
    expect(dari("20001.00005")).toMatchObject([{ tanggal: "2027-08-29", catatan: [expect.stringContaining("salah ketik tahun")] }]);
  });

  it("tanggal akhir sebelum tanggal mulai: dipakai tanggal mulai", () => {
    const r = rencanaDariRpka([{ kode: "1.1", program: "", nama: "Lomba", rentang: [["2027-06-29", "2027-02-19"]], belanja: 1 }], 2027);
    expect(r).toMatchObject([{ tanggal: "2027-06-29", catatan: [expect.stringContaining("sebelum tanggal mulai")] }]);
  });

  it("nama departemen dari judul dan pencocokan nama unit", () => {
    expect(namaDepartemen(h.judul)).toBe("LEMBAGA PENDIDIKAN DAI DAN MURABBI");
    expect(normalNama("1.3 Lembaga Pendidikan Dai dan Murabbi")).toBe(normalNama("LEMBAGA PENDIDIKAN DAI DAN MURABBI"));
    expect(normalNama("A.3 Lembaga Pendidikan Dai dan Murabbi")).toBe(normalNama("LEMBAGA PENDIDIKAN DAI DAN MURABBI"));
    expect(normalNama("K.10 Biro Kantor Pusat")).toBe("biro kantor pusat");
    expect(normalNama("2. Bidang Khidmah Al-Qur’an")).toBe("bidang khidmah al quran");
  });
});
