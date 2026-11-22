// Fuente temporal: el CSV de demo, empaquetado en el worker.
// Cuando exista la tabla en Postgres, este módulo se reemplaza por consultas Drizzle.

import {
	type Estado,
	type Frente,
	idDeTicket,
	type Novedad,
	type Pase,
	type Ticket,
} from "#/lib/tickets";
import csv from "../../ticketera-demo.csv?raw";

// Parser CSV con separador ";" que respeta comillas y saltos de línea dentro de campos.
function parsearCsv(texto: string, separador = ";"): string[][] {
	const filas: string[][] = [];
	let fila: string[] = [];
	let campo = "";
	let entreComillas = false;
	const t = texto.replace(/^﻿/, "");

	for (let i = 0; i < t.length; i++) {
		const c = t[i];
		if (entreComillas) {
			if (c === '"') {
				if (t[i + 1] === '"') {
					campo += '"';
					i++;
				} else entreComillas = false;
			} else campo += c;
		} else if (c === '"' && campo === "") entreComillas = true;
		else if (c === separador) {
			fila.push(campo);
			campo = "";
		} else if (c === "\n" || c === "\r") {
			if (c === "\r" && t[i + 1] === "\n") i++;
			fila.push(campo);
			filas.push(fila);
			fila = [];
			campo = "";
		} else campo += c;
	}
	if (campo !== "" || fila.length) {
		fila.push(campo);
		filas.push(fila);
	}
	return filas;
}

// "7/11/2023" (d/m/aaaa) → "2023-11-07"
function fechaIso(valor: string): string | null {
	const m = valor.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
	if (!m) return null;
	return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

function estadoDe(valor: string): Estado {
	const v = valor.trim().toLowerCase();
	if (v === "atendido prd") return "atendido";
	if (v === "atendido no prd") return "no-prd";
	if (v === "desestimado") return "desestimado";
	return "en-curso";
}

// Estado resumido: basta un elemento en curso para que siga en curso.
export function estadoGlobal(estados: Estado[]): Estado {
	const orden: Estado[] = ["en-curso", "atendido", "no-prd", "desestimado"];
	return orden.find((e) => estados.includes(e)) ?? "en-curso";
}

type Fila = {
	area: string;
	estado: Estado;
	fechaPrd: string | null;
	comentario: string;
};

type Borrador = Omit<Ticket, "frentes" | "nota"> & { filas: Fila[] };

// El CSV trae una fila por área y repite el mismo comentario en todas.
// Aquí cada área pasa a ser un frente con sus propios pases y novedades.
function armarFrentes(
	filas: Fila[],
	ingreso: { fecha: string | null; usuario: string },
): { nota: string; frentes: Frente[] } {
	const comentarios = new Set(filas.map((f) => f.comentario));
	const comun = filas.length > 1 && comentarios.size === 1;
	const nota = comun ? [...comentarios][0] : "";

	const porArea = new Map<string, Fila[]>();
	for (const f of filas)
		porArea.set(f.area, [...(porArea.get(f.area) ?? []), f]);

	const frentes = [...porArea].map(([area, delArea]): Frente => {
		const estado = estadoGlobal(delArea.map((f) => f.estado));
		const pases: Pase[] = delArea
			.map((f) => ({
				f,
				fase: f.comentario.match(/^\s*(fase\s*\d+)/i)?.[1] ?? null,
			}))
			// Un pase existe si tiene fecha o si la fila nombra su fase.
			.filter(({ f, fase }) => f.fechaPrd || fase)
			.map(({ f, fase }) => ({
				nombre: fase,
				fechaTentativa: f.estado === "atendido" ? null : f.fechaPrd,
				fechaReal: f.estado === "atendido" ? f.fechaPrd : null,
				reprogramaciones: 0,
			}))
			.sort((a, b) =>
				(a.fechaReal ?? a.fechaTentativa ?? "").localeCompare(
					b.fechaReal ?? b.fechaTentativa ?? "",
				),
			);
		// Bitácora reconstruida: el ingreso y cada pase instalado tienen fecha
		// en el CSV; los comentarios sueltos no, y quedan como registro anterior.
		const novedades: Novedad[] = [
			...(ingreso.fecha
				? [
						{
							fecha: ingreso.fecha,
							autor: ingreso.usuario || null,
							texto: "Solicitud registrada.",
						},
					]
				: []),
			...(comun
				? []
				: [...new Set(delArea.map((f) => f.comentario).filter(Boolean))].map(
						(texto) => ({ fecha: null, autor: null, texto }),
					)),
			...pases
				.filter((p) => p.fechaReal)
				.map((p) => ({
					fecha: p.fechaReal,
					autor: null,
					texto: `Pase a producción instalado${p.nombre ? ` (${p.nombre})` : ""}.`,
				})),
		];
		return {
			area,
			estado,
			// El histórico solo permite saber la etapa de lo que ya pasó a producción.
			etapa: estado === "atendido" ? "produccion" : null,
			pases,
			novedades,
		};
	});

	return { nota, frentes };
}

type Datos = { tickets: Ticket[]; areas: string[]; indice: string[] };
let cache: Datos | null = null;

export function obtenerTickets(): Datos {
	if (cache) return cache;

	const [, ...filas] = parsearCsv(csv);
	const grupos = new Map<string, Borrador>();

	for (const f of filas) {
		if (f.length < 6 || !f[4]?.trim()) continue;
		const [
			codigo,
			ingreso,
			dirigido,
			proyecto,
			nombre,
			usuario,
			prd,
			estado,
			comentario,
		] = f.map((x) => (x ?? "").trim());
		const id = idDeTicket(codigo, nombre);
		// "BI/Desarrollo" significa que la fila aplica a ambas áreas.
		const areasFila = (dirigido || "Sin área").split("/").map((a) => a.trim());
		const nuevas: Fila[] = areasFila.map((area) => ({
			area,
			estado: estadoDe(estado ?? ""),
			fechaPrd: fechaIso(prd ?? ""),
			comentario: comentario ?? "",
		}));
		const existente = grupos.get(id);
		if (existente) existente.filas.push(...nuevas);
		else
			grupos.set(id, {
				id,
				codigo,
				fechaIngreso: fechaIso(ingreso),
				proyecto: proyecto && proyecto !== "-" ? proyecto : null,
				nombre,
				usuario,
				estado: "en-curso",
				filas: nuevas,
			});
	}

	const tickets: Ticket[] = [...grupos.values()].map(({ filas, ...t }) => {
		const { nota, frentes } = armarFrentes(filas, {
			fecha: t.fechaIngreso,
			usuario: t.usuario,
		});
		return {
			...t,
			nota,
			frentes,
			estado: estadoGlobal(frentes.map((fr) => fr.estado)),
		};
	});
	tickets.sort(
		(a, b) =>
			(b.fechaIngreso ?? "").localeCompare(a.fechaIngreso ?? "") ||
			b.codigo.localeCompare(a.codigo, "es", { numeric: true }),
	);

	const frecuencia = new Map<string, number>();
	for (const t of tickets)
		for (const fr of t.frentes)
			frecuencia.set(fr.area, (frecuencia.get(fr.area) ?? 0) + 1);
	const areas = [...frecuencia.entries()]
		.sort((a, b) => b[1] - a[1])
		.map(([area]) => area);

	cache = { tickets, areas, indice: tickets.map(indexar) };
	return cache;
}

function indexar(t: Ticket) {
	return [
		t.codigo,
		t.nombre,
		t.usuario,
		t.proyecto ?? "",
		t.nota,
		...t.frentes.flatMap((fr) => [
			...fr.novedades.map((n) => n.texto),
			...fr.pases.map((p) => p.nombre ?? ""),
		]),
	]
		.join(" ")
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();
}

export function existeTicket(id: string) {
	return obtenerTickets().tickets.some((t) => t.id === id);
}

// Inserta en memoria respetando el orden (más reciente primero).
// Vive mientras dure el isolate del worker; se reemplaza por un INSERT con Drizzle.
export function agregarTicket(ticket: Ticket) {
	const datos = obtenerTickets();
	let i = datos.tickets.findIndex(
		(t) => (t.fechaIngreso ?? "") <= (ticket.fechaIngreso ?? ""),
	);
	if (i === -1) i = datos.tickets.length;
	datos.tickets.splice(i, 0, ticket);
	datos.indice.splice(i, 0, indexar(ticket));
}

export function buscarTicket(id: string) {
	return obtenerTickets().tickets.find((t) => t.id === id) ?? null;
}

// Tras modificar un ticket en memoria, recalcula su estado y su índice de búsqueda.
export function refrescarTicket(ticket: Ticket) {
	const datos = obtenerTickets();
	ticket.estado = estadoGlobal(ticket.frentes.map((fr) => fr.estado));
	const i = datos.tickets.indexOf(ticket);
	if (i !== -1) datos.indice[i] = indexar(ticket);
}
