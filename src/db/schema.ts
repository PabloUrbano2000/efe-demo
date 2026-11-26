import {
	boolean,
	date,
	index,
	integer,
	pgEnum,
	pgTable,
	serial,
	text,
	timestamp,
	uniqueIndex,
} from "drizzle-orm/pg-core";

// --- Ticketera ---------------------------------------------------------------
// Una solicitud se reparte en frentes, uno por área. Cada frente avanza por las
// mismas etapas y tiene su propia bitácora.

const creadoEn = () =>
	timestamp("creado_en", { withTimezone: true }).defaultNow().notNull();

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
	"terminado",
	"produccion",
]);

// Catálogo de quienes piden requerimientos: personas y también áreas o
// canales ("Comercial", "Riesgos", "Incidencia"). Se desactiva en vez de borrar
// para no perder el histórico.
export const solicitantes = pgTable("solicitantes", {
	id: serial().primaryKey(),
	nombre: text().notNull().unique(),
	activo: boolean().notNull().default(true),
	creadoEn: creadoEn(),
});

export const solicitudes = pgTable(
	"solicitudes",
	{
		id: serial().primaryKey(),
		// Identificador estable de las URLs (/solicitud/31773-ab12c), derivado de
		// código + nombre con `idDeTicket` al crear. No cambia si se edita el nombre.
		clave: text().notNull().unique(),
		codigo: text().notNull(),
		nombre: text().notNull(),
		fechaIngreso: date("fecha_ingreso"),
		proyecto: text(),
		solicitanteId: integer("solicitante_id")
			.notNull()
			.references(() => solicitantes.id),
		// Contexto que aplica a todas las áreas.
		nota: text().notNull().default(""),
		creadoEn: creadoEn(),
	},
	(t) => [
		uniqueIndex("solicitudes_codigo_nombre").on(t.codigo, t.nombre),
		index("solicitudes_fecha_ingreso").on(t.fechaIngreso),
	],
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
		// Comentario del área (texto plano): uno solo, que se reemplaza al
		// actualizarlo (cada cambio queda además en la bitácora).
		nota: text().notNull().default(""),
		notaAutor: text("nota_autor"),
		notaFecha: date("nota_fecha"),
		actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
			.defaultNow()
			.notNull(),
	},
	(t) => [uniqueIndex("frentes_solicitud_area").on(t.solicitudId, t.area)],
);

// Bitácora por frente: reemplaza los avisos que hoy van por correo.
export const novedades = pgTable(
	"novedades",
	{
		id: serial().primaryKey(),
		frenteId: integer("frente_id")
			.notNull()
			.references(() => frentes.id, { onDelete: "cascade" }),
		// Null en comentarios históricos que no traen fecha.
		fecha: date(),
		autor: text(),
		texto: text().notNull(),
		creadoEn: creadoEn(),
	},
	(t) => [index("novedades_frente").on(t.frenteId)],
);
