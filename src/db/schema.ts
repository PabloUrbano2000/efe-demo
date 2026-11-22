import {
	date,
	integer,
	pgEnum,
	pgTable,
	serial,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

// Tabla del scaffold que usa src/routes/demo/drizzle.tsx.
export const todos = pgTable("todos", {
	id: serial().primaryKey(),
	title: text().notNull(),
	createdAt: timestamp("created_at").defaultNow(),
});

// --- Ticketera ---------------------------------------------------------------
// Una solicitud se reparte en frentes, uno por área. Cada frente avanza por las
// mismas etapas, tiene sus propios pases a producción y su propia bitácora.

export const estadoEnum = pgEnum("estado", [
	"en-curso",
	"atendido",
	"no-prd",
	"desestimado",
]);

export const etapaEnum = pgEnum("etapa", [
	"en-cola",
	"desarrollo",
	"pruebas",
	"conformidad",
	"produccion",
]);

export const solicitudes = pgTable(
	"solicitudes",
	{
		id: serial().primaryKey(),
		codigo: text().notNull(),
		nombre: text().notNull(),
		fechaIngreso: date("fecha_ingreso"),
		proyecto: text(),
		usuario: text().notNull(),
		// Contexto que aplica a todas las áreas.
		nota: text().notNull().default(""),
		creadoEn: timestamp("creado_en").defaultNow().notNull(),
	},
	(t) => [uniqueIndex("solicitudes_codigo_nombre").on(t.codigo, t.nombre)],
);

export const frentes = pgTable(
	"frentes",
	{
		id: serial().primaryKey(),
		solicitudId: integer("solicitud_id")
			.notNull()
			.references(() => solicitudes.id, { onDelete: "cascade" }),
		area: text().notNull(),
		estado: estadoEnum().notNull().default("en-curso"),
		// Null en registros históricos que no dicen en qué etapa iban.
		etapa: etapaEnum(),
		actualizadoEn: timestamp("actualizado_en").defaultNow().notNull(),
	},
	(t) => [uniqueIndex("frentes_solicitud_area").on(t.solicitudId, t.area)],
);

export const pases = pgTable("pases", {
	id: serial().primaryKey(),
	frenteId: integer("frente_id")
		.notNull()
		.references(() => frentes.id, { onDelete: "cascade" }),
	// "Fase 2", "Parte Online", "Batch"...
	nombre: text(),
	fechaTentativa: date("fecha_tentativa"),
	fechaReal: date("fecha_real"),
	reprogramaciones: integer().notNull().default(0),
});

// Bitácora por frente: reemplaza los avisos que hoy van por correo.
export const novedades = pgTable("novedades", {
	id: serial().primaryKey(),
	frenteId: integer("frente_id")
		.notNull()
		.references(() => frentes.id, { onDelete: "cascade" }),
	fecha: date(),
	autor: text(),
	texto: text().notNull(),
	creadoEn: timestamp("creado_en").defaultNow().notNull(),
});
