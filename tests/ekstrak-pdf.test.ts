// Pembaca PDF (impor RPKA): teks terbaca, dan dokumen pdf.js ditutup sesudahnya.

import { describe, expect, it } from "vitest";
import { ekstrakPdf } from "@/lib/data/rencana";

/** PDF satu halaman berisi "Halo RPKA", disusun tangan dengan tabel xref yang benar. */
function pdfMini(): Uint8Array {
  const isi = "BT /F1 12 Tf 72 720 Td (Halo RPKA) Tj ET";
  const obj = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${isi.length} >>\nstream\n${isi}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const ofs: number[] = [];
  obj.forEach((o, i) => {
    ofs.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${ofs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${obj.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}

describe("ekstrakPdf", () => {
  it("membaca teks berposisi per halaman", async () => {
    const hal = await ekstrakPdf(pdfMini());
    expect(hal).toHaveLength(1);
    expect(hal[0].map((i) => i.teks).join("")).toContain("Halo RPKA");
    expect(hal[0][0]).toMatchObject({ x: 72, y: 720 });
  });

  it("PDF rusak ditolak dengan galat", async () => {
    await expect(ekstrakPdf(new TextEncoder().encode("bukan pdf"))).rejects.toThrow();
  });
});
