// Datos de las vistas de actividad y depuración.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { conDb } from "#/db";
import { hoyEnLima, type Ticket } from "#/lib/tickets";
import { obtenerTickets } from "./tickets-data";

const fechaUrl = z
	.string()
	.regex(/^\d{4}-\d{2}-\d{2}$/)
	.optional()
	.catch(undefined);
const areaUrl = z.string().default("todas").catch("todas");

function sumarDias(iso: string, n: number) {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

function dias(desde: string, hasta: string) {
	return Math.round(
		(Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) /
			86_400_000,
	);
}

function frentesDe(t: Ticket, area: string) {
	return area === "todas"
		? t.frentes
		: t.frentes.filter((fr) => fr.area === area);
}

// --- Actividad ----------------------------------------------------------------

export const actividadSchema = z.object({
	desde: fechaUrl,
	hasta: fechaUrl,
	area: areaUrl,
});
export type FiltrosActividad = z.infer<typeof actividadSchema>;

export type Evento = {
	ticketId: string;
	codigo: string;
	nombre: string;
	// La misma novedad puede repetirse en varias áreas (p. ej. el registro).
	areas: string[];
	autor: string | null;
	texto: string;
};

export type Actividad = {
	desde: string;
	hasta: string;
	area: string;
	areas: string[];
	hoy: string;
	dias: { fecha: string; eventos: Evento[] }[];
	total: number;
	solicitudes: number;
	recortado: boolean;
};

const TOPE_EVENTOS = 400;

export const actividadTickets = createServerFn({ method: "GET" })
	.validator(actividadSchema)
	.handler(async ({ data }): Promise<Actividad> => {
		const { tickets, areas } = await conDb(obtenerTickets);
		const hoy = hoyEnLima();
		let hasta = data.hasta ?? hoy;
		let desde = data.desde ?? sumarDias(hasta, -6);
		if (desde > hasta) [desde, hasta] = [hasta, desde];

		const porClave = new Map<string, Evento & { fecha: string }>();
		for (const t of tickets)
			for (const fr of frentesDe(t, data.area))
				for (const n of fr.novedades) {
					if (!n.fecha || n.fecha < desde || n.fecha > hasta) continue;
					const clave = `${t.id}|${n.fecha}|${n.autor}|${n.texto}`;
					const previo = porClave.get(clave);
					if (previo) previo.areas.push(fr.area);
					else
						porClave.set(clave, {
							fecha: n.fecha,
							ticketId: t.id,
							codigo: t.codigo,
							nombre: t.nombre,
							areas: [fr.area],
							autor: n.autor,
							texto: n.texto,
						});
				}

		const todos = [...porClave.values()].sort((a, b) =>
			b.fecha.localeCompare(a.fecha),
		);
		const visibles = todos.slice(0, TOPE_EVENTOS);
		const dias: Actividad["dias"] = [];
		for (const { fecha, ...evento } of visibles) {
			const ultimo = dias.at(-1);
			if (ultimo?.fecha === fecha) ultimo.eventos.push(evento);
			else dias.push({ fecha, eventos: [evento] });
		}

		return {
			desde,
			hasta,
			area: data.area,
			areas,
			hoy,
			dias,
			total: todos.length,
			solicitudes: new Set(todos.map((e) => e.ticketId)).size,
			recortado: todos.length > visibles.length,
		};
	});

// --- Depuración ---------------------------------------------------------------

export const depuracionSchema = z.object({
	area: areaUrl,
	n: z.number().int().min(1).max(500).default(30).catch(30),
});
export type FiltrosDepuracion = z.infer<typeof depuracionSchema>;

export type FilaDepuracion = {
	ticketId: string;
	codigo: string;
	nombre: string;
	usuario: string;
	area: string;
	fechaIngreso: string | null;
	dias: number | null;
	// Lo último que dice el histórico, para decidir sin abrir la ficha.
	pista: string;
};

export type Depuracion = {
	area: string;
	total: number;
	porArea: { area: string; n: number }[];
	filas: FilaDepuracion[];
};

// Áreas en curso cuya etapa el histórico no registró, de la más antigua a la más reciente.
export const depuracionPendiente = createServerFn({ method: "GET" })
	.validator(depuracionSchema)
	.handler(async ({ data }): Promise<Depuracion> => {
		const { tickets } = await conDb(obtenerTickets);
		const hoy = hoyEnLima();
		const todas: FilaDepuracion[] = [];
		for (const t of tickets)
			for (const fr of t.frentes) {
				if (fr.estado !== "en-curso" || fr.etapa) continue;
				const comentario = fr.novedades.filter((n) => !n.fecha).at(-1)?.texto;
				todas.push({
					ticketId: t.id,
					codigo: t.codigo,
					nombre: t.nombre,
					usuario: t.usuario,
					area: fr.area,
					fechaIngreso: t.fechaIngreso,
					dias: t.fechaIngreso ? dias(t.fechaIngreso, hoy) : null,
					pista: comentario ?? t.nota,
				});
			}

		const conteo = new Map<string, number>();
		for (const f of todas) conteo.set(f.area, (conteo.get(f.area) ?? 0) + 1);
		const porArea = [...conteo]
			.map(([area, n]) => ({ area, n }))
			.sort((a, b) => b.n - a.n);

		const filtradas = todas
			.filter((f) => data.area === "todas" || f.area === data.area)
			.sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1));

		return {
			area: data.area,
			total: filtradas.length,
			porArea,
			filas: filtradas.slice(0, data.n),
		};
	});
