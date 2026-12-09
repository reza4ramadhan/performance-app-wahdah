// Kondisi query (drizzle) yang dipakai banyak modul data, halaman, dan Server Action.
// Tanpa "server-only": dipakai juga oleh lib/sesi.ts.

import { and, eq, gte, inArray, isNotNull, isNull, lte, or } from "drizzle-orm";
import * as s from "../db/schema";
import { STATUS_ITEM_TERBUKA } from "../ikp/tipe";

/**
 * Penugasan yang berlaku dalam periode `dari` (YYYY-MM), atau — bila `sampai` diisi — yang berlaku pada salah satu
 * periode dalam rentang `dari`..`sampai`.
 */
export const kondisiPenugasanBerlaku = (dari: string, sampai = dari) =>
  and(lte(s.penugasan.periodeMulai, sampai), or(isNull(s.penugasan.periodeSelesai), gte(s.penugasan.periodeSelesai, dari)));

/** SPB staf binaan yang ditandai pending dan belum dikonfirmasi cair (menunggu koordinator). */
export const kondisiSpbPending = (penugasanIds: string[]) =>
  and(
    inArray(s.item.penugasanId, penugasanIds.length ? penugasanIds : ["-"]),
    eq(s.item.indikatorKode, "SBK-2b"),
    inArray(s.item.status, [...STATUS_ITEM_TERBUKA]),
    isNotNull(s.item.pendingDanaSejak),
    isNull(s.item.danaCairPada),
  );
