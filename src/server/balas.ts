// Datos de la reportería "balas de plata": lee registros y tareas de Postgres,
// los deja como texto igual que se ven en la hoja (fechas dd/mm/aaaa, Si/No, "-")
// y aplica las mismas reglas que la web original para cada pestaña.

import { createServerFn } from "@tanstack/react-start";
import { desc } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "#/db";
import { cargas, glosario, registros, tareas } from "#/db/schema";
import {
	type Col,
	type Colf,
	esVacio,
	FICHA_COMUNES,
	type Fila,
	type FilaTarea,
	type Filtros,
	filtrar,
	filtrarTareas,
	filtrosSchema,
	type InfoTareas,
	nFiltrosTareas,
	ordenar,
	SEG_FLAGS,
	SEGS,
	sKey,
	type TareaVista,
	TS_SEGS,
	TS_VISTAS,
	type TsVista,
	tareasSchema,
	tsElim,
	tsKey,
	tsPend,
} from "#/lib/balas";
import { conSesion } from "./acceso";

// --- De la base a texto de hoja ------------------------------------------------

const dmy = (iso: string | null) =>
	iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "";
const siNo = (b: boolean | null, vacio = "-") =>
	b == null ? vacio : b ? "Si" : "No";

type Registro = typeof registros.$inferSelect;
type Tarea = typeof tareas.$inferSelect;

function filaDe(r: Registro): Fila {
	return {
		fila: r.idSolicitudEquipo,
		id_solicitud_equipo: r.idSolicitudEquipo,
		id_solicitud: r.solicitud,
		tareas: "",
		fecha_ultimo_ingreso: dmy(r.fechaUltimoIngreso),
		dirigido: r.equipo ?? "",
		proyecto: r.proyecto ?? "",
		nombre_solicitud: r.nombreSolicitud ?? "",
		resumen_solicitud: r.resumenSolicitud ?? "",
		area: r.area ?? "",
		negocio: r.negocio ?? "",
		usuario: r.usuario ?? "",
		estado: r.estado ?? "",
		fecha_tentativa_producción: dmy(r.fechaTentativaProduccion),
		fecha_inicio_desarrollo: dmy(r.fechaInicioDesarrollo),
		fecha_fin_desarrollo: dmy(r.fechaFinDesarrollo),
		fecha_fin_qa: dmy(r.fechaFinQa),
		fecha_fin_uat: dmy(r.fechaFinUat),
		fecha_produccion: dmy(r.fechaProduccion),
		flag_requiere_comunicacion: siNo(r.flagRequiereComunicacion),
		responsable_comunicacion: r.responsableComunicacion ?? "",
		flag_comite: siNo(r.flagComite),
		Comentario: r.comentario ?? "",
		flag_eliminado: siNo(r.flagEliminado, ""),
	};
}

function tareaDe(t: Tarea): Omit<TareaVista, "pend"> {
	return {
		id_tarea: t.idTarea,
		tarea: t.tarea ?? "",
		id_solicitud_equipo: t.idSolicitudEquipo ?? "",
		solicitud: t.solicitud ?? "",
		nombre_solicitud: t.nombreSolicitud ?? "",
		equipo: t.equipo ?? "",
		estado_tarea_solicitud: t.estadoTarea ?? "",
		fecha_fin_tarea: dmy(t.fechaFinTarea),
		Responsable: t.responsable ?? "",
		Comentarios: t.comentarios ?? "",
		flag_eliminado: siNo(t.flagEliminado, ""),
	};
}

// --- Tareas por registro (cálculo "tareas_sol" del original) --------------------

export type TareasSol = {
	porFila: Map<string, InfoTareas & { alerta: boolean }>;
	sinSol: TareaVista[];
};

function enlazarTareas(lista: Tarea[], filas: Fila[]): TareasSol {
	const U = (v: string) => v.trim().toUpperCase();
	const vacio = (v: string) => !v || /^-+$/.test(v.trim());
	const filasSol = new Map<string, Fila[]>();
	const porId = new Map<string, Fila>();
	for (const r of filas) {
		const s = r.id_solicitud.trim();
		filasSol.set(s, [...(filasSol.get(s) ?? []), r]);
		porId.set(U(r.id_solicitud_equipo), r);
	}
	const porFila: TareasSol["porFila"] = new Map();
	const sinSol: TareaVista[] = [];
	const sumar = (fila: string, t: TareaVista) => {
		const g = porFila.get(fila) ?? { n: 0, pend: 0, items: [], alerta: false };
		g.n += 1;
		if (t.pend) g.pend += 1;
		if (t.alerta) g.alerta = true;
		g.items.push(t);
		porFila.set(fila, g);
	};
	for (const crudo of lista) {
		const t = tareaDe(crudo);
		if (/^s[ií]$/i.test(t.flag_eliminado)) continue;
		const sol = vacio(t.solicitud) ? "" : t.solicitud.trim();
		const eq = vacio(t.equipo) ? "" : t.equipo.trim();
		const item: TareaVista = {
			...t,
			equipo: eq,
			pend: !/conclu/i.test(t.estado_tarea_solicitud),
		};
		// 1. Enlace directo por id_solicitud_equipo
		if (!vacio(t.id_solicitud_equipo)) {
			const r = porId.get(U(t.id_solicitud_equipo));
			if (r) {
				if (!item.equipo) item.equipo = vacio(r.dirigido) ? "" : r.dirigido;
				if (!item.nombre_solicitud) item.nombre_solicitud = r.nombre_solicitud;
				if (sol && sol !== r.id_solicitud.trim()) {
					item.aviso = `Revisar: la tarea dice SOL ${sol}, pero su registro ${t.id_solicitud_equipo} es de la SOL ${r.id_solicitud}`;
					item.alerta = true;
				} else if (eq && U(eq) !== U(r.dirigido)) {
					item.aviso = `Revisar: la tarea dice ${eq}, pero su registro ${t.id_solicitud_equipo} es de ${vacio(r.dirigido) ? "sin equipo" : r.dirigido}`;
					item.alerta = true;
				}
				sumar(r.fila, item);
				continue;
			}
			item.aviso = `El registro ${t.id_solicitud_equipo} no existe en Reqs_instalados_V1`;
			item.alerta = true;
			if (!sol) {
				sinSol.push(item);
				continue;
			}
		}
		// 2. Sin id de registro: por solicitud + equipo
		if (!sol) {
			if (vacio(t.id_solicitud_equipo)) item.iniciativa = true;
			sinSol.push(item);
			continue;
		}
		const rs = filasSol.get(sol) ?? [];
		if (!rs.length) {
			item.aviso = item.aviso || "Su solicitud no está en Reqs_instalados_V1";
			sinSol.push(item);
			continue;
		}
		let r = eq ? rs.find((x) => U(x.dirigido) === U(eq)) : undefined;
		if (!r) {
			r = rs[0];
			if (!item.aviso && eq)
				item.aviso = `Equipo no coincide: la tarea dice ${eq}; la solicitud está en ${[...new Set(rs.map((x) => (vacio(x.dirigido) ? "sin equipo" : x.dirigido)))].join(", ")}`;
		}
		sumar(r.fila, item);
	}
	return { porFila, sinSol };
}

export type Carga = {
	archivo: string;
	cargadoEn: string;
	registros: number;
	tareas: number;
};

// Todas las filas de la hoja con su columna "tareas" y el enlace de tareas.
export async function datosHoja(db: Database) {
	const [regs, tars, [ultima]] = await Promise.all([
		db.select().from(registros).orderBy(desc(registros.idSolicitudEquipo)),
		db.select().from(tareas).orderBy(desc(tareas.idTarea)),
		db.select().from(cargas).orderBy(desc(cargas.id)).limit(1),
	]);
	const filas = regs.map(filaDe);
	const ts = enlazarTareas(tars, filas);
	for (const r of filas) {
		const g = ts.porFila.get(r.fila);
		r.tareas = !g
			? "Sin tareas"
			: g.pend
				? "Con pendientes"
				: "Todas concluidas";
	}
	const carga: Carga | null = ultima
		? {
				archivo: ultima.archivo,
				cargadoEn: ultima.cargadoEn.toISOString(),
				registros: ultima.registros,
				tareas: ultima.tareas,
			}
		: null;
	return { filas, ts, totalTareas: tars.length, carga };
}

// --- Panel de filtros (segmentación) -------------------------------------------

export type Segmento = {
	col: string;
	larga: boolean;
	items: { k: string; n: number }[];
};

function segmento(filas: Fila[], f: Filtros, col: string): Segmento {
	const cond = f.colf[col];
	const sel = Array.isArray(cond) ? cond : [];
	const todos = new Set(filas.map((r) => sKey(col, r[col as Col])));
	const vivos = new Map<string, number>();
	for (const r of filtrar(filas, f, col)) {
		const k = sKey(col, r[col as Col]);
		vivos.set(k, (vivos.get(k) ?? 0) + 1);
	}
	let orden = col.startsWith("flag_")
		? ["si", "no", "vacio"].filter((k) => todos.has(k))
		: [...todos]
				.filter((k) => k !== "__vacio")
				.sort((a, b) => a.localeCompare(b, "es"))
				.concat(todos.has("__vacio") ? ["__vacio"] : []);
	// Listas largas: lo elegido primero (y un buscador en el panel)
	const larga = orden.length > 12;
	if (larga)
		orden = orden
			.filter((k) => sel.includes(k))
			.concat(orden.filter((k) => !sel.includes(k)));
	return { col, larga, items: orden.map((k) => ({ k, n: vivos.get(k) ?? 0 })) };
}

export function panel(filas: Fila[], f: Filtros) {
	return [...SEGS, ...SEG_FLAGS].map(([col]) => segmento(filas, f, col));
}

// --- Detalle de solicitudes ----------------------------------------------------

export const LIMITE = 300;

export type FilaDetalle = Fila & {
	info: (InfoTareas & { alerta: boolean }) | null;
};

export type Marco = {
	carga: Carga | null;
	hoja: number;
	filtradas: number;
	segmentos: Segmento[];
};

export type Detalle = Marco & {
	unicas: number;
	prd: number;
	pre: number;
	sin: number;
	filas: FilaDetalle[];
	// Estado → descripción de la hoja Glosario, para el (i) junto al estado.
	glosario: Record<string, string>;
};

// Registros por estado y su porcentaje (cálculo "por_estado" del original): un
// estado vacío o "-" cuenta como "Sin estado".
const nombreEstado = (e: string) => (esVacio(e) ? "Sin estado" : e);
function porEstado(vista: Fila[]) {
	const m = new Map<string, number>();
	for (const r of vista) {
		const k = nombreEstado(r.estado);
		m.set(k, (m.get(k) ?? 0) + 1);
	}
	for (const k of ["Producción", "Pre-Producción", "Sin estado", "Desestimado"])
		if (!m.has(k)) m.set(k, 0);
	const total = vista.length;
	return [...m]
		.map(([estado, n]) => ({ estado, n, pct: total ? n / total : 0 }))
		.sort((a, b) => b.n - a.n);
}

export const obtenerDetalle = createServerFn({ method: "GET" })
	.validator(filtrosSchema)
	.handler(
		async ({ data: f }): Promise<Detalle> =>
			conSesion("lector", async (db) => {
				const [{ filas, ts, carga }, glo] = await Promise.all([
					datosHoja(db),
					db
						.select({
							estado: glosario.estado,
							descripcion: glosario.descripcion,
						})
						.from(glosario),
				]);
				const vista = ordenar(filtrar(filas, f), f.ord);
				const est = porEstado(vista);
				const n = (e: string) => est.find((x) => x.estado === e)?.n ?? 0;
				return {
					carga,
					hoja: filas.length,
					filtradas: vista.length,
					segmentos: panel(filas, f),
					unicas: new Set(vista.map((r) => r.id_solicitud)).size,
					prd: n("Producción"),
					pre: n("Pre-Producción"),
					sin: n("Sin estado"),
					filas: vista
						.slice(0, LIMITE)
						.map((r) => ({ ...r, info: ts.porFila.get(r.fila) ?? null })),
					glosario: Object.fromEntries(
						glo
							.filter((g) => !esVacio(g.descripcion ?? ""))
							.map((g) => [g.estado, g.descripcion as string]),
					),
				};
			}),
	);

// Todas las filas de la vista (no solo las 300 de la tabla), para Descargar Excel.
export const obtenerFilasExcel = createServerFn({ method: "GET" })
	.validator(filtrosSchema)
	.handler(
		async ({ data: f }): Promise<Fila[]> =>
			conSesion("lector", async (db) => {
				const { filas } = await datosHoja(db);
				return ordenar(filtrar(filas, f), f.ord);
			}),
	);

// --- Ficha de una solicitud (lo único que no está en la web original) ------------

export type Ficha = {
	sol: string;
	comunes: Partial<Record<(typeof FICHA_COMUNES)[number], string>>;
	registros: (Fila & { listaTareas: TareaVista[]; pend: number })[];
	// Tareas de esta solicitud que no quedaron en ningún registro.
	sueltas: TareaVista[];
};

export const obtenerFicha = createServerFn({ method: "GET" })
	.validator(z.string().trim().min(1).max(100))
	.handler(
		async ({ data: sol }): Promise<Ficha> =>
			conSesion("lector", async (db) => {
				const { filas, ts } = await datosHoja(db);
				const propias = filas
					.filter((r) => r.id_solicitud.trim() === sol)
					.reverse();
				const comunes: Ficha["comunes"] = {};
				for (const c of FICHA_COMUNES) {
					const vals = new Set(propias.map((r) => r[c]));
					if (vals.size === 1) comunes[c] = propias[0][c];
				}
				return {
					sol,
					comunes,
					registros: propias.map((r) => {
						const g = ts.porFila.get(r.fila);
						return { ...r, listaTareas: g?.items ?? [], pend: g?.pend ?? 0 };
					}),
					sueltas: ts.sinSol.filter(
						(t) => !esVacio(t.solicitud) && t.solicitud.trim() === sol,
					),
				};
			}),
	);

// --- Resumen ejecutivo -----------------------------------------------------------

export type Resumen = Marco & {
	unicas: number;
	porEstado: { estado: string; n: number; pct: number }[];
	porMes: { mes: string; n: number }[];
	porDirigido: { dirigido: string; estado: string; n: number }[];
	porProyecto: { proyecto: string; n: number }[];
	topUsuarios: { usuario: string; n: number }[];
};

// Pases a producción por mes: últimos 24 meses hasta el mes más reciente con
// datos; los meses sin pases van en 0.
function porMes(vista: Fila[]) {
	const m = new Map<string, number>();
	for (const r of vista) {
		const d = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(r.fecha_produccion);
		if (d) {
			const k = `${d[3]}-${d[2].padStart(2, "0")}`;
			m.set(k, (m.get(k) ?? 0) + 1);
		}
	}
	if (!m.size) return [];
	const ultimo = [...m.keys()].sort().at(-1) ?? "";
	let [y, mo] = ultimo.split("-").map(Number);
	const out: { mes: string; n: number }[] = [];
	for (let i = 0; i < 24; i++) {
		const k = `${y}-${String(mo).padStart(2, "0")}`;
		out.unshift({ mes: k, n: m.get(k) ?? 0 });
		mo -= 1;
		if (!mo) {
			mo = 12;
			y -= 1;
		}
	}
	return out;
}

function contar<K extends string>(vista: Fila[], col: Col, nombre: K) {
	const m = new Map<string, number>();
	for (const r of vista)
		if (!esVacio(r[col])) m.set(r[col], (m.get(r[col]) ?? 0) + 1);
	return [...m]
		.map(([v, n]) => ({ [nombre]: v, n }) as Record<K, string> & { n: number })
		.sort((a, b) => b.n - a.n);
}

export const obtenerResumen = createServerFn({ method: "GET" })
	.validator(filtrosSchema)
	.handler(
		async ({ data: f }): Promise<Resumen> =>
			conSesion("lector", async (db) => {
				const { filas, carga } = await datosHoja(db);
				const vista = filtrar(filas, f);
				const equipoEstado = new Map<string, number>();
				for (const r of vista) {
					const k = `${esVacio(r.dirigido) ? "Sin dato" : r.dirigido}|${nombreEstado(r.estado)}`;
					equipoEstado.set(k, (equipoEstado.get(k) ?? 0) + 1);
				}
				return {
					carga,
					hoja: filas.length,
					filtradas: vista.length,
					segmentos: panel(filas, f),
					unicas: new Set(vista.map((r) => r.id_solicitud)).size,
					porEstado: porEstado(vista),
					porMes: porMes(vista),
					porDirigido: [...equipoEstado].map(([k, n]) => {
						const [dirigido, estado] = k.split("|");
						return { dirigido, estado, n };
					}),
					porProyecto: contar(vista, "proyecto", "proyecto"),
					topUsuarios: contar(vista, "usuario", "usuario").slice(0, 10),
				};
			}),
	);

// --- Tareas Solicitudes ----------------------------------------------------------

export type Tareas = {
	carga: Carga | null;
	hoja: number;
	total: number;
	vistas: { k: TsVista; t: string; n: number }[];
	segmentos: Segmento[];
	filas: FilaTarea[];
	pend: number;
	sin: number;
	nFiltros: number;
	nSinFecha: number;
};

export const obtenerTareas = createServerFn({ method: "GET" })
	.validator(tareasSchema)
	.handler(
		async ({ data: f }): Promise<Tareas> =>
			conSesion("lector", async (db) => {
				const [regs, tars, [ultima]] = await Promise.all([
					db
						.select({
							id: registros.idSolicitudEquipo,
							solicitud: registros.solicitud,
							equipo: registros.equipo,
							nombre: registros.nombreSolicitud,
						})
						.from(registros),
					db.select().from(tareas).orderBy(desc(tareas.idTarea)),
					db.select().from(cargas).orderBy(desc(cargas.id)).limit(1),
				]);
				// Cada tarea con registro completa su solicitud, equipo y nombre con
				// los del registro cuando los dejó en blanco. Una tarea sin
				// id_solicitud_equipo (iniciativa o tema nuevo) queda tal cual.
				const porId = new Map(regs.map((r) => [r.id.trim().toUpperCase(), r]));
				const filas: FilaTarea[] = tars.map((t) => {
					const v = tareaDe(t);
					const r = esVacio(v.id_solicitud_equipo)
						? undefined
						: porId.get(v.id_solicitud_equipo.trim().toUpperCase());
					const fila = { ...v, fila: v.id_tarea };
					if (!r) return fila;
					return {
						...fila,
						solicitud: esVacio(v.solicitud) ? r.solicitud : v.solicitud,
						equipo: esVacio(v.equipo) ? (r.equipo ?? "") : v.equipo,
						nombre_solicitud: v.nombre_solicitud || r.nombre || "",
					};
				});
				const vista = ordenar(filtrarTareas(filas, f), f.tord);
				const segmentos = TS_SEGS.map(([c]): Segmento => {
					const sel = f.tf[c] ?? [];
					const todos = new Set(filas.map((r) => tsKey(r, c)));
					const vivos = new Map<string, number>();
					for (const r of filtrarTareas(filas, f, c)) {
						const k = tsKey(r, c);
						vivos.set(k, (vivos.get(k) ?? 0) + 1);
					}
					let orden = [...todos]
						.filter((k) => k !== "__vacio")
						.sort((a, b) => a.localeCompare(b, "es"))
						.concat(todos.has("__vacio") ? ["__vacio"] : []);
					const larga = orden.length > 12;
					if (larga)
						orden = [
							...orden.filter((k) => sel.includes(k)),
							...orden.filter((k) => !sel.includes(k)),
						];
					return {
						col: c,
						larga,
						items: orden.map((k) => ({ k, n: vivos.get(k) ?? 0 })),
					};
				});
				return {
					carga: ultima
						? {
								archivo: ultima.archivo,
								cargadoEn: ultima.cargadoEn.toISOString(),
								registros: ultima.registros,
								tareas: ultima.tareas,
							}
						: null,
					hoja: regs.length,
					total: filas.length,
					vistas: TS_VISTAS.map(([k, t, fn]) => ({
						k,
						t,
						n: filas.filter(fn).length,
					})),
					segmentos,
					filas: vista,
					pend: vista.filter((r) => tsPend(r) && !tsElim(r)).length,
					sin: vista.filter((r) => esVacio(r.solicitud)).length,
					nFiltros: nFiltrosTareas(f),
					nSinFecha: filtrarTareas(filas, f, "fecha").filter((r) =>
						esVacio(r.fecha_fin_tarea),
					).length,
				};
			}),
	);

// --- Glosario --------------------------------------------------------------------

// Un estado del glosario (calc "glosario_estados" del original).
export type EstadoGlosario = {
	// Posición en la hoja Glosario.
	orden: number;
	// Nombre a mostrar ("Sin estado" para "-" o vacío).
	estado: string;
	// Valor del filtro Estado de Detalle ("__vacio" = "-" o vacío).
	clave: string;
	descripcion: string;
	// 1..N entre los estados con descripción; null si no es paso del recorrido
	// (Sin estado o estados que no están en la hoja Glosario).
	paso: number | null;
	total: number;
	// Registros de Reqs_instalados_V1 con ese estado hoy.
	n: number;
	// Está en Reqs_instalados_V1 pero no en la hoja Glosario.
	fuera: boolean;
};
export type Glosario = Pick<Marco, "carga" | "hoja"> & {
	estados: EstadoGlosario[];
};

export const obtenerGlosario = createServerFn({ method: "GET" }).handler(
	async (): Promise<Glosario> =>
		conSesion("lector", async (db) => {
			const [{ filas, carga }, hoja] = await Promise.all([
				datosHoja(db),
				db.select().from(glosario).orderBy(glosario.orden),
			]);
			const n = new Map<string, number>();
			for (const r of filas) {
				const k = esVacio(r.estado) ? "__vacio" : r.estado.trim();
				n.set(k, (n.get(k) ?? 0) + 1);
			}
			const conPaso = hoja.filter(
				(g) => !esVacio(g.estado) && !esVacio(g.descripcion ?? ""),
			);
			const total = conPaso.length;
			const estados: EstadoGlosario[] = [];
			// "Sin estado": la fila "-" de la hoja si la tiene, si no se agrega.
			const vacia = hoja.find((g) => esVacio(g.estado));
			estados.push({
				orden: vacia?.orden ?? 0,
				estado: "Sin estado",
				clave: "__vacio",
				descripcion: vacia?.descripcion ?? "",
				paso: null,
				total,
				n: n.get("__vacio") ?? 0,
				fuera: false,
			});
			for (const g of hoja) {
				if (esVacio(g.estado)) continue;
				const i = conPaso.indexOf(g);
				estados.push({
					orden: g.orden,
					estado: g.estado,
					clave: g.estado,
					descripcion: g.descripcion ?? "",
					paso: i >= 0 ? i + 1 : null,
					total,
					n: n.get(g.estado) ?? 0,
					fuera: false,
				});
			}
			const enHoja = new Set(estados.map((e) => e.clave));
			for (const [clave, cuantos] of n)
				if (!enHoja.has(clave))
					estados.push({
						orden: hoja.length + estados.length,
						estado: clave,
						clave,
						descripcion: "",
						paso: null,
						total,
						n: cuantos,
						fuera: true,
					});
			return { carga, hoja: filas.length, estados };
		}),
);

export type { Colf };
