import type { Metadata } from "next";
import { FormLupa } from "./form";

export const metadata: Metadata = { title: "Lupa password" };

export default function HalamanLupa() {
  return <FormLupa />;
}
