CREATE TABLE "cargas" (
	"id" serial PRIMARY KEY NOT NULL,
	"archivo" text NOT NULL,
	"registros" integer NOT NULL,
	"tareas" integer NOT NULL,
	"cargado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listas" (
	"id" serial PRIMARY KEY NOT NULL,
	"lista" text NOT NULL,
	"valor" text NOT NULL,
	"orden" integer NOT NULL,
	"activo" boolean DEFAULT true NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "registros" (
	"id_solicitud_equipo" text PRIMARY KEY NOT NULL,
	"solicitud" text NOT NULL,
	"fecha_ultimo_ingreso" date,
	"equipo" text,
	"proyecto" text,
	"nombre_solicitud" text,
	"resumen_solicitud" text,
	"area" text,
	"negocio" text,
	"usuario" text,
	"estado" text,
	"fecha_tentativa_produccion" date,
	"fecha_inicio_desarrollo" date,
	"fecha_fin_desarrollo" date,
	"fecha_fin_qa" date,
	"fecha_fin_uat" date,
	"fecha_produccion" date,
	"flag_requiere_comunicacion" boolean,
	"responsable_comunicacion" text,
	"flag_comite" boolean,
	"comentario" text,
	"flag_eliminado" boolean,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tareas" (
	"id_tarea" text PRIMARY KEY NOT NULL,
	"tarea" text,
	"id_solicitud_equipo" text,
	"solicitud" text,
	"nombre_solicitud" text,
	"equipo" text,
	"estado_tarea" text,
	"fecha_fin_tarea" date,
	"responsable" text,
	"comentarios" text,
	"flag_eliminado" boolean,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tareas" ADD CONSTRAINT "tareas_id_solicitud_equipo_registros_id_solicitud_equipo_fk" FOREIGN KEY ("id_solicitud_equipo") REFERENCES "public"."registros"("id_solicitud_equipo") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "listas_lista_valor" ON "listas" USING btree ("lista","valor");--> statement-breakpoint
CREATE INDEX "registros_solicitud" ON "registros" USING btree ("solicitud");--> statement-breakpoint
CREATE INDEX "registros_fecha_ultimo_ingreso" ON "registros" USING btree ("fecha_ultimo_ingreso");--> statement-breakpoint
CREATE INDEX "registros_fecha_produccion" ON "registros" USING btree ("fecha_produccion");--> statement-breakpoint
CREATE INDEX "tareas_id_solicitud_equipo" ON "tareas" USING btree ("id_solicitud_equipo");