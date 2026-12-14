// Hierarki unit: Bidang → Departemen/Lembaga (SKUO). SBK ditugaskan di level SKUO,
// tetapi kegiatan bulanan dan koordinasi KSBK berlaku per bidang.

import "server-only";
import { barisUnit } from "./referensi";
import { bidangDari, wakaDari } from "../unit";

export async function petaBidang() {
  return bidangDari(await barisUnit());
}

export async function petaWaka() {
  return wakaDari(await barisUnit());
}

/** Id bidang itu sendiri beserta semua SKUO/unit di bawahnya. */
export async function unitDalamBidang(bidangId: string) {
  return [...(await petaBidang())].filter(([, b]) => b === bidangId).map(([u]) => u);
}
