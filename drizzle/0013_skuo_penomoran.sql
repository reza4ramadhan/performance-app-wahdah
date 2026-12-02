-- Penomoran SKUO mengikuti kode bidang SK (A–R): "1.1 Departemen …" → "A.1 Departemen …".
-- Bidang A–J ditempatkan di bawah Kantor Pusat seperti K–R.
UPDATE "unit" SET "induk_id" = (SELECT "id" FROM "unit" WHERE "jenis" = 'kantor' AND "nama" = 'Kantor Pusat' LIMIT 1)
WHERE "jenis" = 'bidang' AND "induk_id" IS NULL AND "nama" ~ '^[A-R] · '
  AND EXISTS (SELECT 1 FROM "unit" WHERE "jenis" = 'kantor' AND "nama" = 'Kantor Pusat');--> statement-breakpoint
-- SKUO di "11. Badan-Badan" dan "12. Biro-Biro" (bukan unit SK) pindah ke K · Kesekretariatan Jenderal, bernomor lanjut K.n.
WITH k AS (SELECT "id" FROM "unit" WHERE "jenis" = 'bidang' AND "nama" LIKE 'K · %' LIMIT 1),
pindah AS (
  SELECT s."id",
    (SELECT count(*) FROM "unit" x, k WHERE x."induk_id" = k."id" AND x."jenis" = 'skuo')
      + row_number() OVER (ORDER BY split_part(s."nama", '.', 1)::int, substring(s."nama" FROM '^\d+\.(\d+)')::int) AS no
  FROM "unit" s JOIN "unit" b ON b."id" = s."induk_id"
  WHERE s."jenis" = 'skuo' AND b."jenis" = 'bidang' AND b."nama" IN ('11. Badan-Badan', '12. Biro-Biro') AND s."nama" ~ '^\d+\.\d+\s'
)
UPDATE "unit" u SET "induk_id" = k."id", "nama" = 'K.' || p."no" || ' ' || regexp_replace(u."nama", '^[\d.]+\s*', '')
FROM pindah p, k WHERE u."id" = p."id";--> statement-breakpoint
DELETE FROM "unit" b WHERE b."jenis" = 'bidang' AND b."nama" IN ('11. Badan-Badan', '12. Biro-Biro')
  AND NOT EXISTS (SELECT 1 FROM "unit" c WHERE c."induk_id" = b."id");--> statement-breakpoint
-- SKUO lain: nomor bidang lama diganti huruf bidangnya, nomor urut di dalam bidang tetap.
UPDATE "unit" s SET "nama" = left(b."nama", 1) || '.' || substring(s."nama" FROM '^\d+\.(\d+)') || ' ' || regexp_replace(s."nama", '^[\d.]+\s*', '')
FROM "unit" b
WHERE s."induk_id" = b."id" AND s."jenis" = 'skuo' AND b."nama" ~ '^[A-R] · ' AND s."nama" ~ '^\d+\.\d+\s';
