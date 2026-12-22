// Lee el Excel "balas de plata" (hojas Reqs_instalados_V1, Tareas y Listas) y
// lo deja en filas listas para las tablas registros, tareas y listas. Las hojas
// se buscan por nombre y las columnas por su cabecera, como en la web original.
// No toca la base: sirve igual en el navegador y en el script de carga.

import type { CellValue, Workbook, Worksheet } from "exceljs";
import type { Lista } from "#/db/schema";

export type RegistroExcel = {
	idSolicitudEquipo: string;
	solicitud: string;
	fechaUltimoIngreso: string | null;
	equipo: string | null;
	proyecto: string | null;
	nombreSolicitud: string | null;
	resumenSolicitud: string | null;
	area: string | null;
	negocio: string | null;
	usuario: string | null;
	estado: string | null;
	fechaTentativaProduccion: string | null;
	fechaInicioDesarrollo: string | null;
	fechaFinDesarrollo: string | null;
	fechaFinQa: string | null;
	fechaFinUat: string | null;
	fechaProduccion: string | null;
	flagRequiereComunicacion: boolean | null;
	responsableComunicacion: string | null;
	flagComite: boolean | null;
	comentario: string | null;
	flagEliminado: boolean | null;
};

export type TareaExcel = {
	idTarea: string;
	tarea: string | null;
	idSolicitudEquipo: string | null;
	solicitud: string | null;
	nombreSolicitud: string | null;
	equipo: string | null;
	estadoTarea: string | null;
	fechaFinTarea: string | null;
	responsable: string | null;
	comentarios: string | null;
	flagEliminado: boolean | null;
};

export type ValorLista = { lista: Lista; valor: string; orden: number };

// Una fila de la hoja Glosario: el estado (tal cual, "-" incluido) y qué significa.
export type EntradaGlosario = {
	estado: string;
	descripcion: string | null;
	orden: number;
};

// Algo del Excel que no entra tal cual: se informa y la fila sigue (o se omite).
export type Observacion = { hoja: string; fila: number; texto: string };

export type LibroBalas = {
	// false si el archivo no trae la hoja Tareas: se carga igual, sin tareas.
	conTareas: boolean;
	registros: RegistroExcel[];
	tareas: TareaExcel[];
	listas: ValorLista[];
	// false si el archivo no trae la hoja Glosario: el glosario cargado no se toca.
	conGlosario: boolean;
	glosario: EntradaGlosario[];
	observaciones: Observacion[];
};

// Cabecera del Excel → campo. La web original acepta también estas variantes.
const COLUMNAS_REGISTRO: Record<string, keyof RegistroExcel> = {
	id_solicitud_equipo: "idSolicitudEquipo",
	solicitud: "solicitud",
	fecha_ultimo_ingreso: "fechaUltimoIngreso",
	equipo: "equipo",
	proyecto: "proyecto",
	nombre_solicitud: "nombreSolicitud",
	resumen_solicitud: "resumenSolicitud",
	area: "area",
	negocio: "negocio",
	usuario: "usuario",
	estado: "estado",
	fecha_tentativa_producción: "fechaTentativaProduccion",
	fecha_tentativa_produccion: "fechaTentativaProduccion",
	fecha_inicio_desarrollo: "fechaInicioDesarrollo",
	fecha_fin_desarrollo: "fechaFinDesarrollo",
	fecha_fin_qa: "fechaFinQa",
	fecha_fin_uat: "fechaFinUat",
	fecha_produccion: "fechaProduccion",
	flag_requiere_comunicacion: "flagRequiereComunicacion",
	responsable_comunicacion: "responsableComunicacion",
	resposable_comunicacion: "responsableComunicacion",
	flag_comite: "flagComite",
	comentario: "comentario",
	flag_eliminado: "flagEliminado",
};

const COLUMNAS_TAREA: Record<string, keyof TareaExcel> = {
	id_tarea: "idTarea",
	tarea: "tarea",
	id_solicitud_equipo: "idSolicitudEquipo",
	solicitud: "solicitud",
	nombre_solicitud: "nombreSolicitud",
	equipo: "equipo",
	estado_tarea: "estadoTarea",
	estado_tarea_solicitud: "estadoTarea",
	fecha_fin_tarea: "fechaFinTarea",
	responsable: "responsable",
	comentarios: "comentarios",
	flag_eliminado: "flagEliminado",
};

// Cabecera de la hoja Listas → lista. Las columnas de flags (Si/No) no se
// guardan: en la base son boolean.
const COLUMNAS_LISTAS: Record<string, Lista> = {
	equipos: "equipos",
	proyecto: "proyectos",
	area: "areas",
	negocios: "negocios",
	usuarios: "usuarios",
	estados: "estados",
	"estados tarea": "estados_tarea",
};

// --- Valores de celda --------------------------------------------------------

function crudo(v: CellValue): unknown {
	if (v && typeof v === "object" && !(v instanceof Date)) {
		if ("result" in v) return crudo(v.result as CellValue);
		if ("richText" in v) return v.richText.map((t) => t.text).join("");
		if ("text" in v) return v.text;
		if ("error" in v) return null;
	}
	return v;
}

// Valor de una columna de datos tal como está en la hoja, sin espacios de más
// (incluye el espacio duro de Excel). Un "-" se conserva: en la hoja no es lo
// mismo que una celda vacía, y la web lo muestra tal cual.
function celda(v: CellValue): string | null {
	const c = crudo(v);
	if (c == null) return null;
	const t = (c instanceof Date ? fechaIso(c) : String(c))
		.replace(/\u00a0/g, " ")
		.trim();
	return t === "" ? null : t;
}

// Igual, pero "-" también cuenta como vacío: para claves, fechas y flags.
function texto(v: CellValue): string | null {
	const c = crudo(v);
	if (c == null) return null;
	const t = (c instanceof Date ? fechaIso(c) : String(c))
		.replace(/\u00a0/g, " ")
		.trim();
	return t === "" || /^-+$/.test(t) ? null : t;
}

function fechaIso(d: Date) {
	// ExcelJS entrega las fechas a medianoche UTC.
	return d.toISOString().slice(0, 10);
}

type Avisar = (texto: string) => void;

function fecha(v: CellValue, columna: string, avisar: Avisar): string | null {
	const c = crudo(v);
	if (c instanceof Date) return fechaIso(c);
	const t = texto(v);
	if (t == null) return null;
	const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
	if (dmy)
		return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
	if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
	avisar(`${columna}: "${t}" no es una fecha completa; queda vacía.`);
	return null;
}

function flag(v: CellValue, columna: string, avisar: Avisar): boolean | null {
	const t = texto(v);
	if (t == null) return null;
	// Si/No como en la hoja Listas; también 1/0 (y VERDADERO/FALSO de Excel).
	if (/^(s[ií]|1|true|verdadero)$/i.test(t)) return true;
	if (/^(no|0|false|falso)$/i.test(t)) return false;
	avisar(`${columna}: "${t}" no es Si/No (ni 1/0); queda vacío.`);
	return null;
}

// --- Hojas ------------------------------------------------------------------

const buscarHoja = (libro: Workbook, nombre: string) =>
	libro.worksheets.find(
		(w) => w.name.trim().toLowerCase() === nombre.toLowerCase(),
	);

function hoja(libro: Workbook, nombre: string) {
	const ws = buscarHoja(libro, nombre);
	if (!ws)
		throw new Error(
			`El archivo no tiene la hoja ${nombre}. Hojas encontradas: ${libro.worksheets.map((w) => w.name).join(", ")}.`,
		);
	return ws;
}

// Busca en las primeras 15 filas la que tiene `clave` como cabecera.
function cabeceras(ws: Worksheet, clave: string) {
	for (let n = 1; n <= Math.min(ws.rowCount, 15); n++) {
		const fila = ws.getRow(n);
		const cols = new Map<string, number>();
		fila.eachCell((celda, col) => {
			const t = texto(celda.value);
			if (t) cols.set(t.toLowerCase(), col);
		});
		if (cols.has(clave)) return { fila: n, cols };
	}
	throw new Error(
		`No encontré la fila de cabeceras con la columna "${clave}" en la hoja ${ws.name}.`,
	);
}

function leerFilas<T>(
	ws: Worksheet,
	clave: string,
	columnas: Record<string, keyof T>,
	observaciones: Observacion[],
	convertir: (
		valores: Partial<Record<keyof T, CellValue>>,
		avisar: Avisar,
	) => T | null,
) {
	const { fila: inicio, cols } = cabeceras(ws, clave);
	const indice = new Map<keyof T, number>();
	for (const [cabecera, campo] of Object.entries(columnas) as [
		string,
		keyof T,
	][]) {
		const col = cols.get(cabecera);
		if (col && !indice.has(campo)) indice.set(campo, col);
	}
	const filas: T[] = [];
	for (let n = inicio + 1; n <= ws.rowCount; n++) {
		const fila = ws.getRow(n);
		if (!fila.hasValues) continue;
		const valores: Partial<Record<keyof T, CellValue>> = {};
		for (const [campo, col] of indice) valores[campo] = fila.getCell(col).value;
		const avisar = (t: string) =>
			observaciones.push({ hoja: ws.name, fila: n, texto: t });
		const r = convertir(valores, avisar);
		if (r) filas.push(r);
	}
	return filas;
}

function leerRegistros(libro: Workbook, observaciones: Observacion[]) {
	const ws = hoja(libro, "Reqs_instalados_V1");
	const vistos = new Set<string>();
	return leerFilas<RegistroExcel>(
		ws,
		"solicitud",
		COLUMNAS_REGISTRO,
		observaciones,
		(v, avisar) => {
			const solicitud = texto(v.solicitud);
			const id = texto(v.idSolicitudEquipo)?.toUpperCase() ?? null;
			// La web original también salta las filas sin número de solicitud.
			if (!solicitud) {
				if (id) avisar(`${id} no tiene número de solicitud; se omite.`);
				return null;
			}
			if (!id) {
				avisar(
					`La solicitud ${solicitud} no tiene id_solicitud_equipo; se omite.`,
				);
				return null;
			}
			if (vistos.has(id)) {
				avisar(`${id} está repetido; se omite esta fila.`);
				return null;
			}
			vistos.add(id);
			return {
				idSolicitudEquipo: id,
				solicitud,
				fechaUltimoIngreso: fecha(
					v.fechaUltimoIngreso,
					"fecha_ultimo_ingreso",
					avisar,
				),
				equipo: celda(v.equipo),
				proyecto: celda(v.proyecto),
				nombreSolicitud: celda(v.nombreSolicitud),
				resumenSolicitud: celda(v.resumenSolicitud),
				area: celda(v.area),
				negocio: celda(v.negocio),
				usuario: celda(v.usuario),
				estado: celda(v.estado),
				fechaTentativaProduccion: fecha(
					v.fechaTentativaProduccion,
					"fecha_tentativa_produccion",
					avisar,
				),
				fechaInicioDesarrollo: fecha(
					v.fechaInicioDesarrollo,
					"fecha_inicio_desarrollo",
					avisar,
				),
				fechaFinDesarrollo: fecha(
					v.fechaFinDesarrollo,
					"fecha_fin_desarrollo",
					avisar,
				),
				fechaFinQa: fecha(v.fechaFinQa, "fecha_fin_qa", avisar),
				fechaFinUat: fecha(v.fechaFinUat, "fecha_fin_uat", avisar),
				fechaProduccion: fecha(v.fechaProduccion, "fecha_produccion", avisar),
				flagRequiereComunicacion: flag(
					v.flagRequiereComunicacion,
					"flag_requiere_comunicacion",
					avisar,
				),
				responsableComunicacion: celda(v.responsableComunicacion),
				flagComite: flag(v.flagComite, "flag_comite", avisar),
				comentario: celda(v.comentario),
				flagEliminado: flag(v.flagEliminado, "flag_eliminado", avisar),
			};
		},
	);
}

function leerTareas(libro: Workbook, observaciones: Observacion[]) {
	const ws = hoja(libro, "Tareas");
	const vistos = new Set<string>();
	return leerFilas<TareaExcel>(
		ws,
		"id_tarea",
		COLUMNAS_TAREA,
		observaciones,
		(v, avisar) => {
			const id = texto(v.idTarea)?.toUpperCase() ?? null;
			if (!id) {
				avisar("Tarea sin id_tarea; se omite.");
				return null;
			}
			if (vistos.has(id)) {
				avisar(`${id} está repetida; se omite esta fila.`);
				return null;
			}
			vistos.add(id);
			return {
				idTarea: id,
				tarea: celda(v.tarea),
				idSolicitudEquipo: texto(v.idSolicitudEquipo)?.toUpperCase() ?? null,
				solicitud: celda(v.solicitud),
				nombreSolicitud: celda(v.nombreSolicitud),
				equipo: celda(v.equipo),
				estadoTarea: celda(v.estadoTarea),
				fechaFinTarea: fecha(v.fechaFinTarea, "fecha_fin_tarea", avisar),
				responsable: celda(v.responsable),
				comentarios: celda(v.comentarios),
				flagEliminado: flag(v.flagEliminado, "flag_eliminado", avisar),
			};
		},
	);
}

function leerListas(libro: Workbook) {
	const ws = hoja(libro, "Listas");
	const valores: ValorLista[] = [];
	ws.getRow(1).eachCell((celda, col) => {
		const lista = COLUMNAS_LISTAS[texto(celda.value)?.toLowerCase() ?? ""];
		if (!lista) return;
		const vistos = new Set<string>();
		for (let n = 2; n <= ws.rowCount; n++) {
			const valor = texto(ws.getRow(n).getCell(col).value);
			if (!valor || vistos.has(valor)) continue;
			vistos.add(valor);
			valores.push({ lista, valor, orden: vistos.size });
		}
	});
	return valores;
}

// Hoja Glosario: la fila con la cabecera "Estados" y, en la columna siguiente,
// la descripción. Se toman en el orden de la hoja (es el recorrido).
function leerGlosario(libro: Workbook, observaciones: Observacion[]) {
	const ws = hoja(libro, "Glosario");
	let cab: ReturnType<typeof cabeceras>;
	try {
		cab = cabeceras(ws, "estados");
	} catch {
		cab = cabeceras(ws, "estado");
	}
	const colEstado =
		cab.cols.get("estados") ?? (cab.cols.get("estado") as number);
	const entradas: EntradaGlosario[] = [];
	const vistos = new Set<string>();
	for (let n = cab.fila + 1; n <= ws.rowCount; n++) {
		const fila = ws.getRow(n);
		const estado = celda(fila.getCell(colEstado).value);
		if (!estado) continue;
		if (vistos.has(estado)) {
			observaciones.push({
				hoja: ws.name,
				fila: n,
				texto: `El estado "${estado}" está repetido; se toma la primera vez.`,
			});
			continue;
		}
		vistos.add(estado);
		entradas.push({
			estado,
			descripcion: texto(fila.getCell(colEstado + 1).value),
			orden: entradas.length + 1,
		});
	}
	return entradas;
}

// Abre el .xlsx con ExcelJS. Antes quita, en una copia en memoria, los filtros
// guardados en las tablas de Excel (<filterColumn>): ExcelJS no entiende los
// filtros por fecha (dateGroupItem) y se cae al leer. El archivo no cambia.
// ExcelJS y JSZip se cargan aquí para que no entren al bundle del cliente.
export async function abrirExcel(datos: ArrayBuffer | Uint8Array) {
	const [{ default: JSZip }, { default: ExcelJS }] = await Promise.all([
		import("jszip"),
		import("exceljs"),
	]);
	const zip = await JSZip.loadAsync(datos);
	const tablas = zip.file(/^xl\/tables\/[^/]+\.xml$/);
	for (const t of tablas) {
		const xml = await t.async("string");
		zip.file(
			t.name,
			xml
				.replace(/<filterColumn\b[^>]*\/>/g, "")
				.replace(/<filterColumn\b[\s\S]*?<\/filterColumn>/g, ""),
		);
	}
	const libro = new ExcelJS.Workbook();
	await libro.xlsx.load(await zip.generateAsync({ type: "arraybuffer" }));
	return libro;
}

export function leerLibroBalas(libro: Workbook): LibroBalas {
	const observaciones: Observacion[] = [];
	const registros = leerRegistros(libro, observaciones);
	const conTareas = !!buscarHoja(libro, "Tareas");
	const tareas = conTareas ? leerTareas(libro, observaciones) : [];
	const ids = new Set(registros.map((r) => r.idSolicitudEquipo));
	for (const t of tareas) {
		if (t.idSolicitudEquipo && !ids.has(t.idSolicitudEquipo)) {
			observaciones.push({
				hoja: "Tareas",
				fila: 0,
				texto: `${t.idTarea}: el registro ${t.idSolicitudEquipo} no existe; la tarea queda sin registro.`,
			});
			t.idSolicitudEquipo = null;
		}
	}
	const listas = buscarHoja(libro, "Listas") ? leerListas(libro) : [];
	const conGlosario = !!buscarHoja(libro, "Glosario");
	const glosario = conGlosario ? leerGlosario(libro, observaciones) : [];
	return {
		conTareas,
		registros,
		tareas,
		listas,
		conGlosario,
		glosario,
		observaciones,
	};
}
