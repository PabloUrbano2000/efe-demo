// Lectura de solicitudes desde Postgres, armadas como `Ticket` (con sus
// frentes y bitácora) para que las vistas trabajen igual que antes.

import { asc, eq, inArray } from "drizzle-orm";
import type { Database } from "#/db";
import { frentes, novedades, solicitantes, solicitudes } from "#/db/schema";
import { estadoGlobal, type Frente, type Ticket } from "#/lib/tickets";

async function cargar(db: Database, solicitudId?: number): Promise<Ticket[]> {
	const filas = await db
		.select({
			id: solicitudes.id,
			clave: solicitudes.clave,
			codigo: solicitudes.codigo,
			nombre: solicitudes.nombre,
			fechaIngreso: solicitudes.fechaIngreso,
			proyecto: solicitudes.proyecto,
			nota: solicitudes.nota,
			usuario: solicitantes.nombre,
		})
		.from(solicitudes)
		.innerJoin(solicitantes, eq(solicitudes.solicitanteId, solicitantes.id))
		.where(solicitudId ? eq(solicitudes.id, solicitudId) : undefined);
	if (filas.length === 0) return [];

	const filasFrentes = await db
		.select()
		.from(frentes)
		.where(solicitudId ? eq(frentes.solicitudId, solicitudId) : undefined)
		.orderBy(asc(frentes.id));
	const idsFrentes = solicitudId ? filasFrentes.map((f) => f.id) : null;
	const filasNovedades = await db
		.select()
		.from(novedades)
		.where(idsFrentes ? inArray(novedades.frenteId, idsFrentes) : undefined)
		.orderBy(asc(novedades.id));

	const porFrente = new Map<number, Frente>();
	const frentesDe = new Map<number, Frente[]>();
	for (const f of filasFrentes) {
		const frente: Frente = {
			area: f.area,
			estado: f.estado,
			etapa: f.etapa,
			nota: f.nota
				? { texto: f.nota, autor: f.notaAutor, fecha: f.notaFecha }
				: null,
			novedades: [],
		};
		porFrente.set(f.id, frente);
		frentesDe.set(f.solicitudId, [
			...(frentesDe.get(f.solicitudId) ?? []),
			frente,
		]);
	}
	for (const n of filasNovedades)
		porFrente.get(n.frenteId)?.novedades.push({
			id: n.id,
			fecha: n.fecha,
			autor: n.autor,
			texto: n.texto,
		});

	const tickets = filas.map(({ id, clave, ...s }): Ticket => {
		const delTicket = frentesDe.get(id) ?? [];
		return {
			...s,
			id: clave,
			frentes: delTicket,
			estado: estadoGlobal(delTicket.map((fr) => fr.estado)),
		};
	});
	// Más reciente primero; sin fecha al final.
	return tickets.sort(
		(a, b) =>
			(b.fechaIngreso ?? "").localeCompare(a.fechaIngreso ?? "") ||
			b.codigo.localeCompare(a.codigo, "es", { numeric: true }),
	);
}

export type Datos = { tickets: Ticket[]; areas: string[]; indice: string[] };

export async function obtenerTickets(db: Database): Promise<Datos> {
	const tickets = await cargar(db);

	// Áreas ordenadas por uso.
	const frecuencia = new Map<string, number>();
	for (const t of tickets)
		for (const fr of t.frentes)
			frecuencia.set(fr.area, (frecuencia.get(fr.area) ?? 0) + 1);
	const areas = [...frecuencia.entries()]
		.sort((a, b) => b[1] - a[1])
		.map(([area]) => area);

	return { tickets, areas, indice: tickets.map(indexar) };
}

// Id interno de una solicitud a partir de la clave de la URL.
export async function idDeSolicitud(db: Database, clave: string) {
	const [fila] = await db
		.select({ id: solicitudes.id })
		.from(solicitudes)
		.where(eq(solicitudes.clave, clave));
	return fila?.id ?? null;
}

export async function buscarTicket(db: Database, clave: string) {
	const id = await idDeSolicitud(db, clave);
	if (!id) return null;
	const [ticket] = await cargar(db, id);
	return ticket ?? null;
}

function indexar(t: Ticket) {
	return [
		t.codigo,
		t.nombre,
		t.usuario,
		t.proyecto ?? "",
		t.nota,
		...t.frentes.flatMap((fr) => [
			fr.nota?.texto ?? "",
			...fr.novedades.map((n) => n.texto),
		]),
	]
		.join(" ")
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.toLowerCase();
}
