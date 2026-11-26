CREATE TYPE "public"."estado" AS ENUM('en-curso', 'atendido', 'no-prd', 'desestimado');--> statement-breakpoint
CREATE TYPE "public"."etapa" AS ENUM('en-cola', 'desarrollo', 'pruebas', 'terminado', 'produccion');--> statement-breakpoint
CREATE TABLE "frentes" (
	"id" serial PRIMARY KEY NOT NULL,
	"solicitud_id" integer NOT NULL,
	"area" text NOT NULL,
	"estado" "estado" DEFAULT 'en-curso' NOT NULL,
	"etapa" "etapa",
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "novedades" (
	"id" serial PRIMARY KEY NOT NULL,
	"frente_id" integer NOT NULL,
	"fecha" date,
	"autor" text,
	"texto" text NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "solicitantes" (
	"id" serial PRIMARY KEY NOT NULL,
	"nombre" text NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "solicitantes_nombre_unique" UNIQUE("nombre")
);
--> statement-breakpoint
CREATE TABLE "solicitudes" (
	"id" serial PRIMARY KEY NOT NULL,
	"clave" text NOT NULL,
	"codigo" text NOT NULL,
	"nombre" text NOT NULL,
	"fecha_ingreso" date,
	"proyecto" text,
	"solicitante_id" integer NOT NULL,
	"nota" text DEFAULT '' NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "solicitudes_clave_unique" UNIQUE("clave")
);
--> statement-breakpoint
ALTER TABLE "frentes" ADD CONSTRAINT "frentes_solicitud_id_solicitudes_id_fk" FOREIGN KEY ("solicitud_id") REFERENCES "public"."solicitudes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "novedades" ADD CONSTRAINT "novedades_frente_id_frentes_id_fk" FOREIGN KEY ("frente_id") REFERENCES "public"."frentes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solicitudes" ADD CONSTRAINT "solicitudes_solicitante_id_solicitantes_id_fk" FOREIGN KEY ("solicitante_id") REFERENCES "public"."solicitantes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "frentes_solicitud_area" ON "frentes" USING btree ("solicitud_id","area");--> statement-breakpoint
CREATE INDEX "novedades_frente" ON "novedades" USING btree ("frente_id");--> statement-breakpoint
CREATE UNIQUE INDEX "solicitudes_codigo_nombre" ON "solicitudes" USING btree ("codigo","nombre");--> statement-breakpoint
CREATE INDEX "solicitudes_fecha_ingreso" ON "solicitudes" USING btree ("fecha_ingreso");