// Reglas de la web original (efectibank-reporteria-excel-v2) portadas tal cual:
// columnas, etiquetas, filtros por columna (colf), orden y formatos. Se usan en
// el servidor para filtrar y en el cliente para mostrar. Los nombres de campo son
// los del original (id_solicitud, dirigido, Comentario…), así el estado de la URL
// es el mismo que guardaba esa web.

import { z } from "zod";

// --- Columnas ----------------------------------------------------------------

export const COLS = [
	"id_solicitud_equipo",
	"id_solicitud",
	"tareas",
	"fecha_ultimo_ingreso",
	"dirigido",
	"proyecto",
	"nombre_solicitud",
	"resumen_solicitud",
	"area",
	"negocio",
	"usuario",
	"estado",
	"fecha_tentativa_producción",
	"fecha_inicio_desarrollo",
	"fecha_fin_desarrollo",
	"fecha_fin_qa",
	"fecha_fin_uat",
	"fecha_produccion",
	"flag_requiere_comunicacion",
	"responsable_comunicacion",
	"flag_comite",
	"Comentario",
	"flag_eliminado",
] as const;
export type Col = (typeof COLS)[number];

export const LABELS: Record<Col, string> = {
	id_solicitud_equipo: "ID registro",
	id_solicitud: "Solicitud",
	tareas: "Tareas",
	fecha_ultimo_ingreso: "Fecha último ingreso",
	dirigido: "Equipo",
	proyecto: "Proyecto",
	nombre_solicitud: "Nombre de la solicitud",
	resumen_solicitud: "Resumen",
	area: "Área",
	negocio: "Negocio",
	usuario: "Usuario",
	estado: "Estado",
	fecha_tentativa_producción: "Fecha tentativa de producción",
	fecha_inicio_desarrollo: "Inicio desarrollo",
	fecha_fin_desarrollo: "Fin desarrollo",
	fecha_fin_qa: "Fin QA",
	fecha_fin_uat: "Fin UAT",
	fecha_produccion: "Fecha de producción",
	flag_requiere_comunicacion: "¿Requiere comunicación?",
	responsable_comunicacion: "Responsable de comunicación",
	flag_comite: "¿Va a comité?",
	Comentario: "Comentario",
	flag_eliminado: "Eliminado",
};
export const lbl = (c: string) => LABELS[c as Col] ?? c;

export const WIDE = new Set<string>([
	"nombre_solicitud",
	"resumen_solicitud",
	"Comentario",
]);

export const FECHAS_COLS = COLS.filter((c) => c.startsWith("fecha"));
const FECHAS_CORTO: Record<string, string> = {
	fecha_ultimo_ingreso: "Último ingreso",
	fecha_tentativa_producción: "Tentativa",
	fecha_inicio_desarrollo: "Inicio desarrollo",
	fecha_fin_desarrollo: "Fin desarrollo",
	fecha_fin_qa: "Fin QA",
	fecha_fin_uat: "Fin UAT",
	fecha_produccion: "Producción",
};
export const fCorto = (c: string) => FECHAS_CORTO[c] ?? lbl(c);

export const VISTAS: { t: string; c: Col[] | null }[] = [
	{
		t: "Gerencia",
		c: [
			"id_solicitud",
			"dirigido",
			"nombre_solicitud",
			"usuario",
			"estado",
			"fecha_tentativa_producción",
			"fecha_produccion",
			"flag_comite",
			"flag_requiere_comunicacion",
		],
	},
	{
		t: "Producción y comunicación",
		c: [
			"id_solicitud",
			"dirigido",
			"nombre_solicitud",
			"area",
			"negocio",
			"usuario",
			"estado",
			"fecha_tentativa_producción",
			"fecha_produccion",
			"flag_requiere_comunicacion",
			"responsable_comunicacion",
		],
	},
	{ t: "Todas las columnas", c: null },
];

// Columnas visibles: las del parámetro cols en el orden de COLS; sin parámetro, todas.
export function columnasVisibles(cols: string[] | undefined): Col[] {
	const set = new Set(cols?.length ? cols : COLS);
	const v = COLS.filter((k) => set.has(k));
	return v.length ? v : [...COLS];
}

export const EST_COLOR: Record<string, string> = {
	Producción: "#00a36c",
	"Pre-Producción": "#f2a600",
	"Sin estado": "#a9dcf5",
	Desestimado: "#b14ac9",
	"Atendido No Productivo": "#0071ce",
};

// Segmentaciones del panel de la derecha, en el orden del original.
export const SEGS = [
	["dirigido", "Equipo"],
	["negocio", "Negocio"],
	["proyecto", "Proyecto"],
	["estado", "Estado"],
	["tareas", "Tareas"],
	["usuario", "Usuario"],
] as const;
export const SEG_FLAGS = [
	["flag_requiere_comunicacion", "¿Requiere comunicación?"],
	["flag_comite", "¿Va a comité?"],
] as const;
export const SEG_FECHAS = [
	["fecha_produccion", "Fecha de producción", "Producción"],
	["fecha_tentativa_producción", "Fecha tentativa", "Tentativa"],
] as const;

// --- Filas -------------------------------------------------------------------

// Una fila de Reqs_instalados_V1 con los valores como texto, tal como se ven en
// la hoja (fechas dd/mm/aaaa, flags Si/No, "-" en las listas vacías). `fila` es
// la clave (id_solicitud_equipo) y `tareas` el resumen de sus tareas.
export type Fila = Record<Col, string> & { fila: string };

export type TareaVista = {
	id_tarea: string;
	tarea: string;
	id_solicitud_equipo: string;
	solicitud: string;
	nombre_solicitud: string;
	equipo: string;
	estado_tarea_solicitud: string;
	fecha_fin_tarea: string;
	Responsable: string;
	Comentarios: string;
	flag_eliminado: string;
	pend: boolean;
	aviso?: string;
	alerta?: boolean;
	iniciativa?: boolean;
};

export type InfoTareas = { n: number; pend: number; items: TareaVista[] };

// --- Filtros (parámetro colf) --------------------------------------------------

const condSchema = z.union([
	z.array(z.string()),
	z.object({
		op: z.string(),
		a: z.string().optional(),
		b: z.string().optional(),
	}),
]);
export type Cond = z.infer<typeof condSchema>;
export type Colf = Record<string, Cond>;

// Texto de la URL: el router lee los valores como JSON, así que un número
// escrito a mano (?q=35119, ?sol=35119) llega como número.
export const textoUrl = <T extends z.ZodType>(t: T) =>
	z.preprocess((v) => (typeof v === "number" ? String(v) : v), t);

export const filtrosSchema = z.object({
	q: textoUrl(z.string()).default("").catch(""),
	colf: z.record(z.string(), condSchema).default({}).catch({}),
	fechaop: z.enum(["o", "y"]).default("o").catch("o"),
	ord: z.string().default("").catch(""),
});
export type Filtros = z.infer<typeof filtrosSchema>;

export const esVacio = (v: unknown) => !v || /^-+$/.test(String(v).trim());
export const aIso = (v: string) => {
	const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(v || "").trim());
	return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};
export const isoDMY = (v: string) => {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || "");
	return m ? `${m[3]}/${m[2]}/${m[1]}` : v;
};
const aNum = (v: string) => {
	const t = String(v || "")
		.trim()
		.replace(",", ".");
	return /^-?\d+(\.\d+)?$/.test(t) ? +t : null;
};
const flagKey = (v: string) =>
	/^s[ií]$/i.test(v) ? "si" : /^no$/i.test(v) ? "no" : "vacio";

// Clave de un valor en una lista de valores (segmentación).
export const sKey = (col: string, raw: string) => {
	const v = (raw || "").trim();
	return col.startsWith("flag_") ? flagKey(v) : esVacio(v) ? "__vacio" : v;
};
export const sTxt = (col: string, k: string) =>
	k === "si" && col.startsWith("flag_")
		? "Sí"
		: k === "no" && col.startsWith("flag_")
			? "No"
			: k === "vacio" || k === "__vacio"
				? "Sin dato"
				: k;

export function cumple(col: string, cond: Cond, raw: string) {
	const v = (raw || "").trim();
	if (Array.isArray(cond)) return !cond.length || cond.includes(sKey(col, v));
	const { op, a = "", b = "" } = cond;
	if (op === "contains" || op === "ncontains") {
		const has = v.toLowerCase().includes(a.toLowerCase());
		return op === "contains" ? has : !has;
	}
	if (col.startsWith("fecha")) {
		const d = aIso(v);
		if (op === "has") return !esVacio(v);
		if (op === "none") return esVacio(v);
		if (!d) return false;
		if (op === "eq") return d === a;
		if (op === "from") return d >= a;
		if (op === "to") return d <= a;
		if (op === "between") return d >= a && d <= b;
		return true;
	}
	const n = aNum(v);
	if (op === "has") return n != null;
	if (op === "none") return n == null;
	if (n == null) return false;
	const A = Number(a);
	const B = Number(b);
	if (op === "eq") return n === A;
	if (op === "ne") return n !== A;
	if (op === "gt") return n > A;
	if (op === "ge") return n >= A;
	if (op === "lt") return n < A;
	if (op === "le") return n <= A;
	if (op === "between") return n >= Math.min(A, B) && n <= Math.max(A, B);
	return true;
}

export const condActiva = (cond: Cond | undefined) =>
	Array.isArray(cond) ? cond.length > 0 : !!cond && typeof cond === "object";

export function condCompleta(cond: Cond | undefined) {
	if (Array.isArray(cond)) return cond.length > 0;
	if (!cond || typeof cond !== "object") return false;
	const { op, a, b } = cond;
	if (op === "has" || op === "none") return true;
	if (op === "contains" || op === "ncontains")
		return String(a || "").trim() !== "";
	if (op === "between") return !!a && !!b;
	return !!a;
}

// Filas que cumplen la búsqueda y las condiciones, salvo las de la columna
// `salvo` (la segmentación cuenta sus valores sin su propio filtro). Las
// condiciones de fecha se combinan con O salvo que fechaop sea "y".
export function filtrar(
	filas: Fila[],
	f: Pick<Filtros, "q" | "colf" | "fechaop">,
	salvo?: string,
) {
	const q = f.q.toLowerCase().trim();
	const todas = Object.entries(f.colf).filter(
		([c, cond]) => condActiva(cond) && c !== salvo,
	);
	const fechas = todas.filter(([c]) => c.startsWith("fecha"));
	const otras = todas.filter(([c]) => !c.startsWith("fecha"));
	const y = f.fechaop === "y";
	return filas.filter((r) => {
		if (
			q &&
			![r.id_solicitud, r.nombre_solicitud, r.dirigido].some((v) =>
				(v || "").toLowerCase().includes(q),
			)
		)
			return false;
		if (!otras.every(([c, cond]) => cumple(c, cond, r[c as Col]))) return false;
		if (!fechas.length) return true;
		return y
			? fechas.every(([c, cond]) => cumple(c, cond, r[c as Col]))
			: fechas.some(([c, cond]) => cumple(c, cond, r[c as Col]));
	});
}

// Orden por columna: "campo" = A→Z, "-campo" = Z→A. Fechas dd/mm/aaaa por día,
// números como números, vacíos y "-" siempre al final.
export function ordenar<T extends Record<string, string>>(
	rows: T[],
	ord: string,
) {
	if (!ord) return rows;
	const desc = ord[0] === "-";
	const k = desc ? ord.slice(1) : ord;
	const col = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
	const clave = (v: string | undefined): [number, number | string] | null => {
		const t = String(v ?? "").trim();
		if (!t || /^-+$/.test(t)) return null;
		const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
		if (m) return [0, +(m[3] + m[2].padStart(2, "0") + m[1].padStart(2, "0"))];
		const n = t.replace(",", ".");
		if (/^-?\d+(\.\d+)?$/.test(n)) return [1, +n];
		return [2, t];
	};
	return rows
		.map((r, i) => ({ r, i, c: clave(r[k]) }))
		.sort((a, b) => {
			if (!a.c || !b.c) return !a.c && !b.c ? a.i - b.i : a.c ? -1 : 1;
			let d = a.c[0] - b.c[0];
			if (!d)
				d =
					a.c[0] === 2
						? col.compare(String(a.c[1]), String(b.c[1]))
						: Number(a.c[1]) - Number(b.c[1]);
			return (desc ? -d : d) || a.i - b.i;
		})
		.map((x) => x.r);
}

export const sigOrden = (actual: string, k: string) =>
	actual === k ? `-${k}` : actual === `-${k}` ? "" : k;

const NOMBRE_FLAG: Record<string, string> = {
	si: "Sí",
	no: "No",
	vacio: "Sin dato",
};
const OPS: Record<string, Record<string, string>> = {
	date: {
		in: "Elegir fechas",
		between: "Entre",
		from: "Desde",
		to: "Hasta",
		eq: "Es igual a",
		has: "Con fecha",
		none: "Sin fecha",
	},
	num: {
		in: "Elegir valores",
		eq: "Es igual a",
		ne: "No es igual a",
		gt: "Mayor que",
		ge: "Mayor o igual que",
		lt: "Menor que",
		le: "Menor o igual que",
		between: "Entre",
		has: "Con valor",
		none: "Sin valor",
	},
	text: {
		in: "Elegir valores",
		contains: "Contiene",
		ncontains: "No contiene",
	},
};
const tipoDe = (c: string) =>
	c.startsWith("fecha") ? "date" : c === "id_solicitud" ? "num" : "text";
const valorTxt = (c: string, v: string) =>
	v === "__vacio"
		? "Sin dato"
		: c.startsWith("flag_")
			? (NOMBRE_FLAG[v] ?? v)
			: v;

export function condTxt(c: string, cond: Cond) {
	if (Array.isArray(cond)) {
		const n = cond.map((v) => valorTxt(c, v));
		return n.length > 3
			? `${n.slice(0, 2).join(", ")} y ${n.length - 2} más`
			: n.join(", ");
	}
	const t = tipoDe(c);
	const { op, a = "", b = "" } = cond;
	const f = t === "date" ? isoDMY : (x: string) => x;
	const name = (OPS[t]?.[op] ?? op).toLowerCase();
	if (op === "has" || op === "none") return name;
	if (op === "between") return `entre ${f(a)} y ${f(b)}`;
	if (op === "contains" || op === "ncontains") return `${name} “${a}”`;
	return `${name} ${f(a)}`;
}

export function ordenTxt(ord: string, lblf: (k: string) => string = lbl) {
	if (!ord) return "";
	const d = ord[0] === "-";
	const k = d ? ord.slice(1) : ord;
	return `orden: ${lblf(k)} ${k.startsWith("fecha") ? (d ? "más reciente primero" : "más antigua primero") : d ? "Z → A" : "A → Z"}`;
}

// Filtros aplicados en palabras, para el conteo de la tabla.
export function filtroTexto(f: Filtros) {
	const parts: string[] = [];
	if (f.q) parts.push(`búsqueda "${f.q}"`);
	const completas = Object.entries(f.colf).filter(([, v]) => condCompleta(v));
	for (const [c, v] of completas) parts.push(`${lbl(c)}: ${condTxt(c, v)}`);
	if (completas.filter(([c]) => c.startsWith("fecha")).length > 1)
		parts.push(
			f.fechaop === "y" ? "fechas: cumple todas" : "fechas: cumple cualquiera",
		);
	if (f.ord) parts.push(ordenTxt(f.ord));
	return parts;
}

export const nFiltros = (f: Pick<Filtros, "q" | "colf">) =>
	Object.values(f.colf).filter(condCompleta).length + (f.q.trim() ? 1 : 0);

// Atajos de fechas del panel, calculados con la fecha de hoy.
export function atajos(hoy = new Date()): [string, string, string][] {
	const y = hoy.getFullYear();
	const m = hoy.getMonth();
	const f = (d: Date) =>
		`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
	const hace30 = new Date(hoy);
	hace30.setDate(hoy.getDate() - 29);
	return [
		["Este mes", f(new Date(y, m, 1)), f(new Date(y, m + 1, 0))],
		["Mes anterior", f(new Date(y, m - 1, 1)), f(new Date(y, m, 0))],
		["Últimos 30 días", f(hace30), f(hoy)],
		["Este año", `${y}-01-01`, `${y}-12-31`],
		["Año anterior", `${y - 1}-01-01`, `${y - 1}-12-31`],
	];
}

// --- Formatos (d3.format(",") y d3.format(".1%") del original) ----------------

const enteros = new Intl.NumberFormat("en-US");
export const fmt = (n: number) => enteros.format(n);
export const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

// --- Pestaña "Tareas Solicitudes" -----------------------------------------------
// Todas las filas de la hoja Tareas, tengan o no registro: una tarea sin
// id_solicitud_equipo es una iniciativa o un tema nuevo, y sin solicitud cuenta
// como "Tareas sin SOL". Tiene sus propios filtros; los de solicitudes no se
// aplican aquí.

export const TS_COLS = [
	"id_tarea",
	"tarea",
	"id_solicitud_equipo",
	"solicitud",
	"nombre_solicitud",
	"equipo",
	"estado_tarea_solicitud",
	"fecha_fin_tarea",
	"Responsable",
	"Comentarios",
	"flag_eliminado",
] as const;
export type TsCol = (typeof TS_COLS)[number];
export type FilaTarea = Record<TsCol, string> & { fila: string };

export const TS_LBL: Record<TsCol, string> = {
	id_tarea: "ID tarea",
	id_solicitud_equipo: "ID registro",
	solicitud: "Solicitud",
	nombre_solicitud: "Nombre de la solicitud",
	tarea: "Tarea",
	equipo: "Equipo",
	estado_tarea_solicitud: "Estado",
	fecha_fin_tarea: "Fecha fin",
	Responsable: "Responsable",
	Comentarios: "Comentarios",
	flag_eliminado: "Eliminado",
};
export const TS_W = new Set<string>([
	"nombre_solicitud",
	"tarea",
	"Comentarios",
]);

export const tsPend = (r: Pick<FilaTarea, "estado_tarea_solicitud">) =>
	!/conclu/i.test(r.estado_tarea_solicitud || "");
export const tsElim = (r: Pick<FilaTarea, "flag_eliminado">) =>
	/^s[ií]$/i.test(r.flag_eliminado || "");

export const TS_VISTAS = [
	["todas", "Todas", () => true],
	["con", "Con SOL", (r: FilaTarea) => !esVacio(r.solicitud)],
	["sin", "Tareas sin SOL", (r: FilaTarea) => esVacio(r.solicitud)],
	["pend", "Pendientes", (r: FilaTarea) => tsPend(r) && !tsElim(r)],
] as const;
export type TsVista = (typeof TS_VISTAS)[number][0];

export const TS_SEGS = [
	["equipo", "Equipo", "Sin equipo"],
	["estado_tarea_solicitud", "Estado", "Sin estado"],
	["Responsable", "Responsable", "Sin responsable"],
] as const;

const iso = z
	.string()
	.regex(/^(\d{4}-\d{2}-\d{2})?$/)
	.default("")
	.catch("");
export const tareasSchema = z.object({
	tv: z.enum(["todas", "con", "sin", "pend"]).default("todas").catch("todas"),
	tq: textoUrl(z.string().max(200)).default("").catch(""),
	tf: z.record(z.string(), z.array(z.string())).default({}).catch({}),
	tfa: iso,
	tfb: iso,
	tsin: z.boolean().default(false).catch(false),
	tord: z.string().max(100).default("").catch(""),
});
export type FiltrosTareas = z.infer<typeof tareasSchema>;
export const tareasPorDefecto: FiltrosTareas = {
	tv: "todas",
	tq: "",
	tf: {},
	tfa: "",
	tfb: "",
	tsin: false,
	tord: "",
};

export const tsKey = (r: FilaTarea, c: TsCol) =>
	esVacio(r[c]) ? "__vacio" : String(r[c]).trim();

// Filtra las tareas: vista, búsqueda en cualquier columna, segmentación y fecha
// fin. "salvo" deja fuera un filtro, para contar los valores de su caja.
export function filtrarTareas(
	rows: FilaTarea[],
	f: FiltrosTareas,
	salvo?: string,
) {
	const vista = TS_VISTAS.find((v) => v[0] === f.tv) ?? TS_VISTAS[0];
	const q = f.tq.trim().toLowerCase();
	return rows.filter((r) => {
		if (!vista[2](r)) return false;
		if (
			q &&
			!TS_COLS.some((k) =>
				String(r[k] || "")
					.toLowerCase()
					.includes(q),
			)
		)
			return false;
		for (const [c] of TS_SEGS) {
			const sel = f.tf[c] ?? [];
			if (c !== salvo && sel.length && !sel.includes(tsKey(r, c))) return false;
		}
		if (salvo === "fecha") return true;
		if (f.tsin) return esVacio(r.fecha_fin_tarea);
		if (!f.tfa && !f.tfb) return true;
		const d = aIso(r.fecha_fin_tarea);
		if (!d) return false;
		return (!f.tfa || d >= f.tfa) && (!f.tfb || d <= f.tfb);
	});
}

export const nFiltrosTareas = (f: FiltrosTareas) =>
	TS_SEGS.filter(([c]) => f.tf[c]?.length).length +
	(f.tsin || f.tfa || f.tfb ? 1 : 0);

// Filtros de la pestaña Tareas en texto (para el Excel), como bpTareasExport.
export function filtroTextoTareas(f: FiltrosTareas) {
	const out: string[] = [];
	const v = TS_VISTAS.find((x) => x[0] === f.tv);
	if (v && v[0] !== "todas") out.push(`Vista: ${v[1]}`);
	if (f.tq.trim()) out.push(`búsqueda "${f.tq.trim()}"`);
	for (const [c, n, vac] of TS_SEGS) {
		const sel = f.tf[c] ?? [];
		if (sel.length)
			out.push(
				`${n}: ${sel.map((k) => (k === "__vacio" ? vac : k)).join(", ")}`,
			);
	}
	if (f.tsin) out.push("Fecha fin: sin fecha");
	else if (f.tfa || f.tfb)
		out.push(
			`Fecha fin: ${f.tfa ? isoDMY(f.tfa) : "…"} a ${f.tfb ? isoDMY(f.tfb) : "…"}`,
		);
	if (f.tord) out.push(ordenTxt(f.tord, (k) => TS_LBL[k as TsCol] ?? k));
	return out;
}

// Datos de la solicitud que pueden repetirse en todos sus registros: si son
// iguales se muestran una vez arriba; si cambian, en cada equipo.
export const FICHA_COMUNES = [
	"nombre_solicitud",
	"usuario",
	"area",
	"negocio",
	"proyecto",
	"resumen_solicitud",
] as const satisfies readonly Col[];
