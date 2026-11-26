ALTER TABLE "frentes" ADD COLUMN "nota" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "frentes" ADD COLUMN "nota_autor" text;--> statement-breakpoint
ALTER TABLE "frentes" ADD COLUMN "nota_fecha" date;