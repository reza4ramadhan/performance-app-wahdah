import type { Metadata } from "next";
import { FormDaftarHp } from "./form";

export const metadata: Metadata = { title: "Daftarkan No. HP" };

export default function HalamanDaftarHp() {
  return <FormDaftarHp />;
}
