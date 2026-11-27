ALTER TABLE "kegiatan" ADD COLUMN "kode_rencana" text;--> statement-breakpoint
ALTER TABLE "kegiatan" ADD COLUMN "belum_dijadwalkan" boolean DEFAULT false NOT NULL;