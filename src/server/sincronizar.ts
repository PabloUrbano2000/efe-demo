// "Cargar Archivo" como sincronización manual: el navegador lee el Excel,
// compararExcel muestra qué cambiaría (registros y tareas nuevos y campos que se
// actualizan) y cargarExcel lo aplica. Nunca se elimina nada: lo que está en la
// base y no en el archivo se informa y se mantiene.
// Las dos reciben el archivo completo y vuelven a comparar contra la base, así
// que lo que se aplica es siempre lo que hay en la base en ese momento.

import { createServerFn } from "@tanstack/react-start";
import { desc, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database, Transaccion } from "#/db";
import {
	cargas,
	glosario,
	LISTAS,
	listas,
	registros,
	tareas,
} from "#/db/schema";
import { isoDMY, lbl, TS_LBL } from "#/lib/balas";
import type { Carga } from "#/server/balas";
import { conSesion } from "./acceso";

const txt = z.string().nullable();
const fecha = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.nullable();
const flag = z.boolean().nullable();

const archivoSchema = z.object({
	archivo: z.string().min(1).max(255),
	registros: z
		.array(
			z.object({
				idSolicitudEquipo: z.string().min(1),
				solicitud: z.string().min(1),
				fechaUltimoIngreso: fecha,
				equipo: txt,
				proyecto: txt,
				nombreSolicitud: txt,
				resumenSolicitud: txt,
				area: txt,
				negocio: txt,
				usuario: txt,
				estado: txt,
				fechaTentativaProduccion: fecha,
				fechaInicioDesarrollo: fecha,
				fechaFinDesarrollo: fecha,
				fechaFinQa: fecha,
				fechaFinUat: fecha,
				fechaProduccion: fecha,
				flagRequiereComunicacion: flag,
				responsableComunicacion: txt,
				flagComite: flag,
				comentario: txt,
				flagEliminado: flag,
			}),
		)
		.min(
			1,
			"La hoja Reqs_instalados_V1 no tiene filas con número de solicitud.",
		),
	tareas: z.array(
		z.object({
			idTarea: z.string().min(1),
			tarea: txt,
			idSolicitudEquipo: txt,
			solicitud: txt,
			nombreSolicitud: txt,
			equipo: txt,
			estadoTarea: txt,
			fechaFinTarea: fecha,
			responsable: txt,
			comentarios: txt,
			flagEliminado: flag,
		}),
	),
	listas: z.array(
		z.object({
			lista: z.enum(LISTAS),
			valor: z.string().min(1),
			orden: z.number().int(),
		}),
	),
	// Hoja Glosario; si el archivo no la trae, el glosario cargado no se toca.
	conGlosario: z.boolean(),
	glosario: z.array(
		z.object({
			estado: z.string().min(1),
			descripcion: txt,
			orden: z.number().int(),
		}),
	),
});
type Archivo = z.infer<typeof archivoSchema>;
type GlosarioArchivo = Archivo["glosario"][number];
type RegistroArchivo = Archivo["registros"][number];
type TareaArchivo = Archivo["tareas"][number];

// Campos que se comparan, con el nombre que muestra la web.
const CAMPOS_REG = {
	solicitud: lbl("id_solicitud"),
	fechaUltimoIngreso: lbl("fecha_ultimo_ingreso"),
	equipo: lbl("dirigido"),
	proyecto: lbl("proyecto"),
	nombreSolicitud: lbl("nombre_solicitud"),
	resumenSolicitud: lbl("resumen_solicitud"),
	area: lbl("area"),
	negocio: lbl("negocio"),
	usuario: lbl("usuario"),
	estado: lbl("estado"),
	fechaTentativaProduccion: lbl("fecha_tentativa_producción"),
	fechaInicioDesarrollo: lbl("fecha_inicio_desarrollo"),
	fechaFinDesarrollo: lbl("fecha_fin_desarrollo"),
	fechaFinQa: lbl("fecha_fin_qa"),
	fechaFinUat: lbl("fecha_fin_uat"),
	fechaProduccion: lbl("fecha_produccion"),
	flagRequiereComunicacion: lbl("flag_requiere_comunicacion"),
	responsableComunicacion: lbl("responsable_comunicacion"),
	flagComite: lbl("flag_comite"),
	comentario: lbl("Comentario"),
	flagEliminado: lbl("flag_eliminado"),
} satisfies Partial<Record<keyof RegistroArchivo, string>>;

const CAMPOS_TAR = {
	tarea: TS_LBL.tarea,
	idSolicitudEquipo: TS_LBL.id_solicitud_equipo,
	solicitud: TS_LBL.solicitud,
	nombreSolicitud: TS_LBL.nombre_solicitud,
	equipo: TS_LBL.equipo,
	estadoTarea: TS_LBL.estado_tarea_solicitud,
	fechaFinTarea: TS_LBL.fecha_fin_tarea,
	responsable: TS_LBL.Responsable,
	comentarios: TS_LBL.Comentarios,
	flagEliminado: TS_LBL.flag_eliminado,
} satisfies Partial<Record<keyof TareaArchivo, string>>;

export type CambioCampo = { campo: string; antes: string; despues: string };
export type FilaCambio = {
	id: string;
	// Para reconocer la fila: solicitud · equipo · nombre (o la tarea).
	detalle: string;
	campos: CambioCampo[];
	// La fila tiene flag_eliminado en Sí (en el archivo, o en la base si solo está ahí).
	eliminado?: boolean;
};
export type DifTabla = {
	nuevos: FilaCambio[];
	cambiados: FilaCambio[];
	// Cambio de estado por flag_eliminado: de vacío/No a Sí, y al revés.
	eliminados: FilaCambio[];
	reactivados: FilaCambio[];
	// Están en la base y no en el archivo: se mantienen (solo se informan).
	faltan: FilaCambio[];
	iguales: number;
	// Cuántas filas cambian cada campo, de más a menos.
	porCampo: { campo: string; n: number }[];
};
export type Comparacion = {
	archivo: string;
	// Última carga al comparar: si cambia antes de aplicar, se pide revisar otra vez.
	version: number;
	vacia: boolean;
	registros: DifTabla;
	tareas: DifTabla;
	listas: { nuevos: string[]; faltan: string[] };
	// null si el archivo no trae la hoja Glosario.
	glosario: DifTabla | null;
	hayCambios: boolean;
};

const mostrar = (v: unknown) =>
	v === null || v === undefined || v === ""
		? "(vacío)"
		: typeof v === "boolean"
			? v
				? "Sí"
				: "No"
			: /^\d{4}-\d{2}-\d{2}$/.test(String(v))
				? isoDMY(String(v))
				: String(v);

const unir = (...xs: (string | null | undefined)[]) =>
	xs.filter((x) => x && !/^-+$/.test(x.trim())).join(" · ");

function comparar<
	F extends Record<string, unknown> & { flagEliminado?: boolean | null },
>(
	archivo: F[],
	base: F[],
	id: (f: F) => string,
	campos: Partial<Record<keyof F, string>>,
	detalle: (f: F) => string,
): DifTabla {
	const enBase = new Map(base.map((f) => [id(f), f]));
	const enArchivo = new Set(archivo.map(id));
	const dif: DifTabla = {
		nuevos: [],
		cambiados: [],
		eliminados: [],
		reactivados: [],
		faltan: [],
		iguales: 0,
		porCampo: [],
	};
	const cuenta = new Map<string, number>();
	for (const f of archivo) {
		const b = enBase.get(id(f));
		if (!b) {
			dif.nuevos.push({
				id: id(f),
				detalle: detalle(f),
				campos: [],
				eliminado: f.flagEliminado === true,
			});
			continue;
		}
		const cambios: CambioCampo[] = [];
		for (const [k, nombre] of Object.entries(campos) as [keyof F, string][]) {
			const antes = b[k] ?? null;
			const despues = f[k] ?? null;
			if (antes === despues) continue;
			cambios.push({
				campo: nombre,
				antes: mostrar(antes),
				despues: mostrar(despues),
			});
			cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1);
		}
		if (!cambios.length) {
			dif.iguales++;
			continue;
		}
		const fila = { id: id(f), detalle: detalle(f), campos: cambios };
		const antes = b.flagEliminado === true;
		const ahora = f.flagEliminado === true;
		if (!antes && ahora) dif.eliminados.push({ ...fila, eliminado: true });
		else if (antes && !ahora) dif.reactivados.push(fila);
		else dif.cambiados.push({ ...fila, eliminado: ahora || undefined });
	}
	for (const b of base)
		if (!enArchivo.has(id(b)))
			dif.faltan.push({
				id: id(b),
				detalle: detalle(b),
				campos: [],
				eliminado: b.flagEliminado === true,
			});
	dif.porCampo = [...cuenta]
		.map(([campo, n]) => ({ campo, n }))
		.sort((a, b) => b.n - a.n);
	const orden = (a: FilaCambio, b: FilaCambio) => b.id.localeCompare(a.id);
	dif.nuevos.sort(orden);
	dif.cambiados.sort(orden);
	dif.eliminados.sort(orden);
	dif.reactivados.sort(orden);
	dif.faltan.sort(orden);
	return dif;
}

async function compararCon(
	db: Database | Transaccion,
	data: Archivo,
): Promise<Comparacion> {
	const [regs, tars, lis, glo, [ultima]] = await Promise.all([
		db.select().from(registros),
		db.select().from(tareas),
		db.select().from(listas),
		db.select().from(glosario),
		db.select({ id: cargas.id }).from(cargas).orderBy(desc(cargas.id)).limit(1),
	]);
	const dr = comparar<RegistroArchivo>(
		data.registros,
		regs,
		(r) => r.idSolicitudEquipo,
		CAMPOS_REG,
		(r) => unir(r.solicitud, r.equipo ?? "Sin equipo", r.nombreSolicitud),
	);
	const dt = comparar<TareaArchivo>(
		data.tareas,
		tars,
		(t) => t.idTarea,
		CAMPOS_TAR,
		(t) => unir(t.solicitud ?? "Sin SOL", t.equipo, t.tarea),
	);
	const dg = data.conGlosario
		? comparar<GlosarioArchivo>(
				data.glosario,
				glo,
				(g) => g.estado,
				{ descripcion: "Descripción", orden: "Orden en la hoja" },
				(g) => g.descripcion ?? "Sin descripción",
			)
		: null;
	const clave = (l: { lista: string; valor: string }) =>
		`${l.lista}: ${l.valor}`;
	const lisBase = new Set(lis.map(clave));
	const lisArchivo = new Set(data.listas.map(clave));
	const ln = {
		nuevos: [...lisArchivo].filter((k) => !lisBase.has(k)),
		faltan: [...lisBase].filter((k) => !lisArchivo.has(k)),
	};
	return {
		archivo: data.archivo,
		version: ultima?.id ?? 0,
		vacia: regs.length === 0,
		registros: dr,
		tareas: dt,
		listas: ln,
		glosario: dg,
		hayCambios:
			[dr, dt, ...(dg ? [dg] : [])].some(
				(d) =>
					d.nuevos.length +
						d.cambiados.length +
						d.eliminados.length +
						d.reactivados.length >
					0,
			) || ln.nuevos.length > 0,
	};
}

// Muestra qué cambiaría el archivo, sin tocar la base.
export const compararExcel = createServerFn({ method: "POST" })
	.validator(archivoSchema)
	.handler(({ data }) => conSesion("admin", (db) => compararCon(db, data)));

export type Aplicado = Carga & {
	nuevos: number;
	actualizados: number;
	eliminados: number;
	reactivados: number;
	tareasNuevas: number;
	tareasActualizadas: number;
	tareasEliminadas: number;
	tareasReactivadas: number;
	glosarioNuevos: number;
	glosarioActualizados: number;
};

async function enLotes<T>(filas: T[], fn: (lote: T[]) => Promise<unknown>) {
	for (let i = 0; i < filas.length; i += 500) await fn(filas.slice(i, i + 500));
}

// Aplica el archivo: agrega lo nuevo y actualiza lo que cambió. No elimina nada.
export const cargarExcel = createServerFn({ method: "POST" })
	.validator(
		archivoSchema.extend({
			version: z.number().int(),
		}),
	)
	.handler(
		async ({ data }): Promise<Aplicado> =>
			conSesion("admin", (db) =>
				db.transaction(async (tx) => {
					// Una carga a la vez.
					await tx.execute(sql`select pg_advisory_xact_lock(7210001)`);
					const c = await compararCon(tx, data);
					if (c.version !== data.version)
						throw new Error(
							"Otra persona cargó un archivo mientras revisabas los cambios. Vuelve a cargar el tuyo para ver los cambios actualizados.",
						);
					const ids = (
						d: DifTabla,
						cual: "nuevos" | "cambiados" | "eliminados" | "reactivados",
					) => new Set(d[cual].map((f) => f.id));

					// Registros nuevos o con cambios: se escriben con todos sus campos.
					const rEscribir = new Set([
						...ids(c.registros, "nuevos"),
						...ids(c.registros, "cambiados"),
						...ids(c.registros, "eliminados"),
						...ids(c.registros, "reactivados"),
					]);
					await enLotes(
						data.registros.filter((r) => rEscribir.has(r.idSolicitudEquipo)),
						(l) =>
							tx
								.insert(registros)
								.values(l)
								.onConflictDoUpdate({
									target: registros.idSolicitudEquipo,
									set: {
										...excluidos(Object.keys(CAMPOS_REG), "registros"),
										actualizadoEn: sql`now()`,
									},
								}),
					);
					const tEscribir = new Set([
						...ids(c.tareas, "nuevos"),
						...ids(c.tareas, "cambiados"),
						...ids(c.tareas, "eliminados"),
						...ids(c.tareas, "reactivados"),
					]);
					await enLotes(
						data.tareas.filter((t) => tEscribir.has(t.idTarea)),
						(l) =>
							tx
								.insert(tareas)
								.values(l)
								.onConflictDoUpdate({
									target: tareas.idTarea,
									set: {
										...excluidos(Object.keys(CAMPOS_TAR), "tareas"),
										actualizadoEn: sql`now()`,
									},
								}),
					);
					// Glosario: estados nuevos o con descripción u orden distintos.
					if (c.glosario) {
						const gEscribir = new Set([
							...ids(c.glosario, "nuevos"),
							...ids(c.glosario, "cambiados"),
						]);
						const filas = data.glosario.filter((g) => gEscribir.has(g.estado));
						if (filas.length)
							await tx
								.insert(glosario)
								.values(filas)
								.onConflictDoUpdate({
									target: glosario.estado,
									set: {
										descripcion: sql`excluded.descripcion`,
										orden: sql`excluded.orden`,
										actualizadoEn: sql`now()`,
									},
								});
					}
					await enLotes(data.listas, (l) =>
						tx
							.insert(listas)
							.values(l)
							.onConflictDoUpdate({
								target: [listas.lista, listas.valor],
								set: { orden: sql`excluded.orden`, activo: true },
							}),
					);

					const [carga] = await tx
						.insert(cargas)
						.values({
							archivo: data.archivo,
							registros: data.registros.length,
							tareas: data.tareas.length,
						})
						.returning();
					return {
						archivo: carga.archivo,
						cargadoEn: carga.cargadoEn.toISOString(),
						registros: carga.registros,
						tareas: carga.tareas,
						nuevos: c.registros.nuevos.length,
						actualizados: c.registros.cambiados.length,
						eliminados: c.registros.eliminados.length,
						reactivados: c.registros.reactivados.length,
						tareasNuevas: c.tareas.nuevos.length,
						tareasActualizadas: c.tareas.cambiados.length,
						tareasEliminadas: c.tareas.eliminados.length,
						tareasReactivadas: c.tareas.reactivados.length,
						glosarioNuevos: c.glosario?.nuevos.length ?? 0,
						glosarioActualizados: c.glosario?.cambiados.length ?? 0,
					};
				}),
			),
	);

// "excluded.<columna>" para cada campo, con el nombre de columna de la tabla.
function excluidos(campos: string[], tabla: "registros" | "tareas") {
	const t = tabla === "registros" ? registros : tareas;
	return Object.fromEntries(
		campos.map((k) => {
			const col = t[k as keyof typeof t] as { name: string };
			return [k, sql.raw(`excluded."${col.name}"`)];
		}),
	);
}
