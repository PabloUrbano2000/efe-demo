import { createServerFn } from "@tanstack/react-start";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { conDb, type Database } from "#/db";
import { frentes, novedades, solicitudes } from "#/db/schema";
import {
	AREAS,
	accionFrenteSchema,
	coincideProyecto,
	type Destino,
	destinoActual,
	type Estado,
	ETIQUETA_ETAPA,
	edicionTicketSchema,
	formatearFecha,
	hoyEnLima,
	idDeTicket,
	listaProyectos,
	nuevoTicketSchema,
	type Ticket,
} from "#/lib/tickets";
import { buscarSolicitante } from "./catalogos";
import { buscarTicket, idDeSolicitud, obtenerTickets } from "./tickets-data";

// Opciones del selector de cuántos registros ver por página.
export const POR_PAGINA = [50, 100, 200] as const;

export const filtrosSchema = z.object({
	// El router lee "?q=31773" como número; se acepta y se pasa a texto.
	q: z.union([z.string(), z.number()]).transform(String).default("").catch(""),
	estado: z
		.enum(["todos", "en-curso", "atendido", "no-prd", "desestimado"])
		.default("todos")
		.catch("todos"),
	area: z.string().default("todas").catch("todas"),
	proyecto: z.string().default("todos").catch("todos"),
	// Registros por página y página actual.
	ver: z
		.number()
		.int()
		.refine((v) => (POR_PAGINA as readonly number[]).includes(v))
		.default(50)
		.catch(50),
	pagina: z.number().int().min(1).default(1).catch(1),
});

export type Filtros = z.infer<typeof filtrosSchema>;

export type ResultadoBusqueda = {
	total: number;
	// Página efectiva: si la pedida ya no existe (p. ej. tras filtrar), la última.
	pagina: number;
	tickets: Ticket[];
	conteo: Record<Estado | "todos", number>;
	areas: string[];
	proyectos: string[];
};

function normalizar(texto: string) {
	return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export const buscarTickets = createServerFn({ method: "GET" })
	.validator(filtrosSchema)
	.handler(async ({ data }): Promise<ResultadoBusqueda> => {
		const { tickets, areas, indice } = await conDb(obtenerTickets);
		const terminos = normalizar(data.q).split(/\s+/).filter(Boolean);

		// Texto, área y proyecto primero: el conteo por estado se calcula sobre este subconjunto.
		const base = tickets.filter((t, i) => {
			if (!coincideProyecto(t, data.proyecto)) return false;
			if (
				data.area !== "todas" &&
				!t.frentes.some((fr) => fr.area === data.area)
			)
				return false;
			return terminos.every((termino) => indice[i].includes(termino));
		});

		const conteo: ResultadoBusqueda["conteo"] = {
			todos: base.length,
			"en-curso": 0,
			atendido: 0,
			"no-prd": 0,
			desestimado: 0,
		};
		for (const t of base) conteo[t.estado]++;

		const filtrados =
			data.estado === "todos"
				? base
				: base.filter((t) => t.estado === data.estado);

		const paginas = Math.max(1, Math.ceil(filtrados.length / data.ver));
		const pagina = Math.min(data.pagina, paginas);
		return {
			total: filtrados.length,
			pagina,
			tickets: filtrados.slice((pagina - 1) * data.ver, pagina * data.ver),
			conteo,
			areas,
			proyectos: listaProyectos(tickets),
		};
	});

export const crearTicket = createServerFn({ method: "POST" })
	.validator(nuevoTicketSchema)
	.handler(
		async ({ data }): Promise<Ticket> =>
			conDb(async (db) => {
				if (await repetida(db, data.codigo, data.nombre))
					throw new Error(
						`Ya existe un requerimiento ${data.codigo} con ese nombre. Cambia el código o el nombre.`,
					);
				const clave = await claveLibre(db, data.codigo, data.nombre);
				const solicitante = await buscarSolicitante(db, data.usuario);
				if (!solicitante)
					throw new Error(
						`“${data.usuario}” no está en la lista de solicitantes. Elige uno de la lista.`,
					);

				const hoy = hoyEnLima();
				await db.transaction(async (tx) => {
					const [solicitud] = await tx
						.insert(solicitudes)
						.values({
							clave,
							codigo: data.codigo,
							nombre: data.nombre,
							fechaIngreso: data.fechaIngreso,
							proyecto: data.proyecto || null,
							solicitanteId: solicitante.id,
							nota: data.nota,
						})
						.returning({ id: solicitudes.id });
					// Cada área elegida abre su propio frente, en cola.
					if (data.areas.length === 0) return;
					const nuevos = await tx
						.insert(frentes)
						.values(
							data.areas.map((area) => ({
								solicitudId: solicitud.id,
								area,
								estado: "en-curso" as const,
								etapa: "en-cola" as const,
							})),
						)
						.returning({ id: frentes.id });
					await tx.insert(novedades).values(
						nuevos.map((fr) => ({
							frenteId: fr.id,
							fecha: hoy,
							autor: solicitante.nombre,
							texto: "Solicitud registrada.",
						})),
					);
				});

				const ticket = await buscarTicket(db, clave);
				if (!ticket)
					throw new Error("No se pudo leer la solicitud recién creada.");
				return ticket;
			}),
	);

// ¿Hay otra solicitud con el mismo código y nombre? (índice único en la base).
async function repetida(
	db: Database,
	codigo: string,
	nombre: string,
	salvo?: number,
) {
	const [fila] = await db
		.select({ id: solicitudes.id })
		.from(solicitudes)
		.where(
			and(
				eq(solicitudes.codigo, codigo),
				eq(solicitudes.nombre, nombre),
				salvo ? ne(solicitudes.id, salvo) : undefined,
			),
		);
	return Boolean(fila);
}

// La clave de la URL se calcula al crear y no cambia aunque se edite el
// nombre. Por eso una solicitud nueva puede dar con la clave de otra que ya
// se renombró; en ese caso se le agrega un sufijo.
async function claveLibre(db: Database, codigo: string, nombre: string) {
	const base = idDeTicket(codigo, nombre);
	let clave = base;
	for (let n = 2; await idDeSolicitud(db, clave); n++) clave = `${base}-${n}`;
	return clave;
}

export const obtenerTicket = createServerFn({ method: "GET" })
	.validator(z.object({ id: z.string() }))
	.handler(
		async ({ data }): Promise<Ticket | null> =>
			conDb((db) => buscarTicket(db, data.id)),
	);

// Borra la solicitud. Los frentes y novedades caen con ella por las
// claves foráneas con ON DELETE CASCADE; el solicitante queda en el catálogo.
export const eliminarTicket = createServerFn({ method: "POST" })
	.validator(z.object({ id: z.string() }))
	.handler(
		async ({ data }): Promise<{ codigo: string }> =>
			conDb(async (db) => {
				const [borrada] = await db
					.delete(solicitudes)
					.where(eq(solicitudes.clave, data.id))
					.returning({ codigo: solicitudes.codigo });
				if (!borrada)
					throw new Error(
						"Esta solicitud ya no existe. Puede que otra persona la haya eliminado.",
					);
				return borrada;
			}),
	);

// Edita los datos de la solicitud (todo menos el código). Lo que cambió queda
// registrado en cada área, firmado. Las áreas solo se suman: una ya
// asignada no se puede quitar.
export const editarTicket = createServerFn({ method: "POST" })
	.validator(edicionTicketSchema)
	.handler(
		async ({ data }): Promise<ResultadoAccion> =>
			conDb(async (db) => {
				const actual = await buscarTicket(db, data.id);
				const solicitudId = await idDeSolicitud(db, data.id);
				if (!actual || !solicitudId)
					throw new Error(
						"Esta solicitud ya no existe. Puede que otra persona la haya eliminado.",
					);
				const solicitante = await buscarSolicitante(db, data.usuario);
				if (!solicitante)
					throw new Error(
						`“${data.usuario}” no está en la lista de solicitantes. Elige uno de la lista.`,
					);

				const previas = actual.frentes.map((fr) => fr.area);
				const sumadas = data.areas.filter((a) => !previas.includes(a));
				const quitada = previas.find((a) => !data.areas.includes(a));
				if (quitada)
					throw new Error(
						`El área ${quitada} ya está asignada y no se puede quitar.`,
					);
				const invalida = sumadas.find((a) => !AREAS.includes(a as never));
				if (invalida) throw new Error(`“${invalida}” no es un área válida.`);
				if (
					data.nombre !== actual.nombre &&
					(await repetida(db, actual.codigo, data.nombre, solicitudId))
				)
					throw new Error(
						`Ya existe otro requerimiento ${actual.codigo} con ese nombre.`,
					);

				const proyecto = data.proyecto || null;
				const cambios: string[] = [];
				if (data.nombre !== actual.nombre)
					cambios.push(`Nombre: de «${actual.nombre}» a «${data.nombre}».`);
				if (data.fechaIngreso !== actual.fechaIngreso)
					cambios.push(
						`Ingreso: del ${formatearFecha(actual.fechaIngreso)} al ${formatearFecha(data.fechaIngreso)}.`,
					);
				if (solicitante.nombre !== actual.usuario)
					cambios.push(
						`Solicitante: de ${actual.usuario} a ${solicitante.nombre}.`,
					);
				if (proyecto !== actual.proyecto)
					cambios.push(
						`Proyecto: de ${actual.proyecto ?? "sin proyecto"} a ${proyecto ?? "sin proyecto"}.`,
					);
				if (data.nota !== actual.nota)
					cambios.push("Se editó la nota general.");
				for (const a of sumadas) cambios.push(`Se sumó el área ${a}, en cola.`);
				if (cambios.length === 0)
					throw new Error("No hay cambios que guardar.");

				await db.transaction(async (tx) => {
					await tx
						.update(solicitudes)
						.set({
							nombre: data.nombre,
							fechaIngreso: data.fechaIngreso,
							proyecto,
							solicitanteId: solicitante.id,
							nota: data.nota,
						})
						.where(eq(solicitudes.id, solicitudId));
					if (sumadas.length > 0)
						await tx.insert(frentes).values(
							sumadas.map((area) => ({
								solicitudId,
								area,
								estado: "en-curso" as const,
								etapa: "en-cola" as const,
							})),
						);
					// La misma novedad en todas las áreas: la ficha la muestra una vez.
					const vigentes = await tx
						.select({ id: frentes.id })
						.from(frentes)
						.where(eq(frentes.solicitudId, solicitudId));
					await tx.insert(novedades).values(
						vigentes.map((fr) => ({
							frenteId: fr.id,
							fecha: hoyEnLima(),
							autor: data.autor,
							texto: [
								"Se editaron los datos de la solicitud.",
								...cambios,
							].join("\n"),
						})),
					);
					await tx
						.update(frentes)
						.set({ actualizadoEn: sql`now()` })
						.where(eq(frentes.solicitudId, solicitudId));
				});

				const ticket = await buscarTicket(db, data.id);
				if (!ticket)
					throw new Error("No se pudo leer la solicitud después del cambio.");
				return { ticket, mensaje: `Solicitud ${ticket.codigo} actualizada` };
			}),
	);

function textoDestino(destino: Destino, desde: Destino | null): string {
	if (destino === "no-prd") return "Se cerró sin pase a producción.";
	if (destino === "desestimado") return "Se desestimó.";
	const reabre = desde === "no-prd" || desde === "desestimado";
	// Entre comillas: varias etiquetas ya empiezan con "En" ("Se registró en En desarrollo").
	const verbo = !desde ? "Se registró en" : reabre ? "Se reabrió en" : "Pasó a";
	return `${verbo} «${ETIQUETA_ETAPA[destino]}».`;
}

function conMotivo(texto: string, motivo: string) {
	return motivo ? `${texto}\n${motivo}` : texto;
}

export type ResultadoAccion = { ticket: Ticket; mensaje: string };

// Aplica una acción sobre el frente de un área y la anota en su bitácora.
export const gestionarFrente = createServerFn({ method: "POST" })
	.validator(accionFrenteSchema)
	.handler(
		async ({ data }): Promise<ResultadoAccion> =>
			conDb(async (db) => {
				const ticket = await buscarTicket(db, data.id);
				const frente = ticket?.frentes.find((fr) => fr.area === data.area);
				const solicitudId = await idDeSolicitud(db, data.id);
				const [filaFrente] = solicitudId
					? await db
							.select({ id: frentes.id })
							.from(frentes)
							.where(
								and(
									eq(frentes.solicitudId, solicitudId),
									eq(frentes.area, data.area),
								),
							)
					: [];
				if (!ticket || !frente || !filaFrente)
					throw new Error(
						"Esta solicitud ya no existe o cambió de áreas. Recarga la página.",
					);
				const frenteId = filaFrente.id;
				const { accion } = data;

				// Devuelve el mensaje para el aviso.
				const { mensaje } = await db.transaction(async (tx) => {
					let texto: string;
					let mensaje: string;
					if (accion.tipo === "etapa") {
						const desde = destinoActual(frente);
						if (accion.destino === desde)
							throw new Error("El frente ya está en esa etapa.");
						if (desde === "produccion")
							throw new Error(
								"Esta área ya pasó a producción y su etapa no se puede cambiar.",
							);
						const cambios =
							accion.destino === "no-prd" || accion.destino === "desestimado"
								? { estado: accion.destino }
								: {
										etapa: accion.destino,
										estado:
											accion.destino === "produccion"
												? ("atendido" as const)
												: ("en-curso" as const),
									};
						await tx
							.update(frentes)
							.set(cambios)
							.where(eq(frentes.id, frenteId));
						texto = conMotivo(
							textoDestino(accion.destino, desde),
							accion.comentario,
						);
						mensaje = `${frente.area}: ${textoDestino(accion.destino, desde)}`;
					} else {
						// Comentario del área: se reemplaza; la bitácora guarda el cambio.
						if (accion.texto === (frente.nota?.texto ?? ""))
							throw new Error("El comentario no cambió.");
						await tx
							.update(frentes)
							.set(
								accion.texto
									? {
											nota: accion.texto,
											notaAutor: data.autor,
											notaFecha: hoyEnLima(),
										}
									: { nota: "", notaAutor: null, notaFecha: null },
							)
							.where(eq(frentes.id, frenteId));
						texto = accion.texto
							? `Comentario actualizado:\n${accion.texto}`
							: "Se borró el comentario.";
						mensaje = accion.texto
							? `Comentario guardado en ${frente.area}`
							: `Comentario borrado en ${frente.area}`;
					}

					await tx.insert(novedades).values({
						frenteId,
						fecha: hoyEnLima(),
						autor: data.autor,
						texto,
					});
					await tx
						.update(frentes)
						.set({ actualizadoEn: sql`now()` })
						.where(eq(frentes.id, frenteId));
					return { mensaje };
				});

				const actualizado = await buscarTicket(db, data.id);
				if (!actualizado)
					throw new Error("No se pudo leer la solicitud después del cambio.");
				return { ticket: actualizado, mensaje };
			}),
	);
