CREATE TABLE "glosario" (
	"estado" text PRIMARY KEY NOT NULL,
	"descripcion" text,
	"orden" integer NOT NULL,
	"creado_en" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizado_en" timestamp with time zone DEFAULT now() NOT NULL
);
