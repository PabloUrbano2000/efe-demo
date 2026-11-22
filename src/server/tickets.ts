import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
	accionFrenteSchema,
	type Destino,
	destinoActual,
	type Estado,
	ETIQUETA_ETAPA,
	formatearFecha,
	hoyEnLima,
	idDeTicket,
	nuevoTicketSchema,
	type Ticket,
} from "#/lib/tickets";
import {
	agregarTicket,
	buscarTicket,
	existeTicket,
	obtenerTickets,
	refrescarTicket,
} from "./tickets-data";

export const filtrosSchema = z.object({
	// El router lee "?q=31773" como número; se acepta y se pasa a texto.
	q: z.union([z.string(), z.number()]).transform(String).default("").catch(""),
	estado: z
		.enum(["todos", "en-curso", "atendido", "no-prd", "desestimado"])
		.default("todos")
		.catch("todos"),
	area: z.string().default("todas").catch("todas"),
	n: z.number().int().min(1).max(500).default(40).catch(40),
});

export type Filtros = z.infer<typeof filtrosSchema>;

export type ResultadoBusqueda = {
	total: number;
	tickets: Ticket[];
	conteo: Record<Estado | "todos", number>;
	areas: string[];
};

function normalizar(texto: string) {
	return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export const buscarTickets = createServerFn({ method: "GET" })
	.validator(filtrosSchema)
	.handler(async ({ data }): Promise<ResultadoBusqueda> => {
		const { tickets, areas, indice } = obtenerTickets();
		const terminos = normalizar(data.q).split(/\s+/).filter(Boolean);

		// Texto y área primero: el conteo por estado se calcula sobre este subconjunto.
		const base = tickets.filter((t, i) => {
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

		return {
			total: filtrados.length,
			tickets: filtrados.slice(0, data.n),
			conteo,
			areas,
		};
	});

// Probabilidad de que el servidor simulado falle, para ensayar el manejo de errores.
const PROB_FALLO = 0.3;
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function fallaSimulada() {
	if (Math.random() < PROB_FALLO)
		throw new Error(
			"El servidor no respondió a tiempo y no se guardó el cambio. Inténtalo de nuevo.",
		);
}

export const crearTicket = createServerFn({ method: "POST" })
	.validator(nuevoTicketSchema)
	.handler(async ({ data }): Promise<Ticket> => {
		await esperar(700 + Math.random() * 600);

		const id = idDeTicket(data.codigo, data.nombre);
		if (existeTicket(id))
			throw new Error(
				`Ya existe un requerimiento ${data.codigo} con ese nombre. Cambia el código o el nombre.`,
			);
		fallaSimulada();

		const hoy = hoyEnLima();
		const ticket: Ticket = {
			id,
			codigo: data.codigo,
			fechaIngreso: data.fechaIngreso,
			proyecto: data.proyecto || null,
			nombre: data.nombre,
			usuario: data.usuario,
			estado: "en-curso",
			nota: data.nota,
			// Cada área elegida abre su propio frente, en cola y sin pases todavía.
			frentes: data.areas.map((area) => ({
				area,
				estado: "en-curso",
				etapa: "en-cola",
				pases: [],
				novedades: [
					{ fecha: hoy, autor: data.usuario, texto: "Solicitud registrada." },
				],
			})),
		};
		agregarTicket(ticket);
		return ticket;
	});

export const obtenerTicket = createServerFn({ method: "GET" })
	.validator(z.object({ id: z.string() }))
	.handler(async ({ data }): Promise<Ticket | null> => buscarTicket(data.id));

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
	.handler(async ({ data }): Promise<ResultadoAccion> => {
		await esperar(500 + Math.random() * 500);

		const ticket = buscarTicket(data.id);
		const frente = ticket?.frentes.find((fr) => fr.area === data.area);
		if (!ticket || !frente)
			throw new Error(
				"Esta solicitud ya no existe o cambió de áreas. Recarga la página.",
			);
		fallaSimulada();

		const { accion } = data;
		let texto: string;
		let mensaje: string;

		if (accion.tipo === "etapa") {
			const desde = destinoActual(frente);
			if (accion.destino === desde)
				throw new Error("El frente ya está en esa etapa.");
			if (accion.destino === "no-prd" || accion.destino === "desestimado") {
				frente.estado = accion.destino;
			} else {
				frente.etapa = accion.destino;
				frente.estado =
					accion.destino === "produccion" ? "atendido" : "en-curso";
			}
			texto = conMotivo(textoDestino(accion.destino, desde), accion.comentario);
			mensaje = `${frente.area}: ${textoDestino(accion.destino, desde)}`;
		} else if (accion.tipo === "pase-nuevo") {
			frente.pases.push({
				nombre: accion.nombre || null,
				fechaTentativa: accion.fecha,
				fechaReal: null,
				reprogramaciones: 0,
			});
			const nombre = accion.nombre ? ` (${accion.nombre})` : "";
			texto = `Pase a producción${nombre} programado para el ${formatearFecha(accion.fecha)}.`;
			mensaje = `Pase programado en ${frente.area}`;
		} else if (
			accion.tipo === "pase-reprogramar" ||
			accion.tipo === "pase-instalado"
		) {
			const pase = frente.pases[accion.indice];
			if (!pase) throw new Error("Ese pase ya no existe. Recarga la página.");
			if (pase.fechaReal)
				throw new Error("Ese pase ya está instalado; no se puede cambiar.");
			const nombre = pase.nombre ?? "El pase";
			if (accion.tipo === "pase-reprogramar") {
				const antes = pase.fechaTentativa;
				pase.fechaTentativa = accion.fecha;
				pase.reprogramaciones++;
				texto = conMotivo(
					antes
						? `${nombre} se reprogramó del ${formatearFecha(antes)} al ${formatearFecha(accion.fecha)}.`
						: `${nombre} se programó para el ${formatearFecha(accion.fecha)}.`,
					accion.motivo,
				);
				mensaje = `Pase reprogramado en ${frente.area}`;
			} else {
				pase.fechaReal = accion.fecha;
				texto = `${nombre} se instaló el ${formatearFecha(accion.fecha)}.`;
				mensaje = `Pase instalado en ${frente.area}`;
			}
		} else {
			texto = accion.texto;
			mensaje = `Novedad anotada en ${frente.area}`;
		}

		frente.novedades.push({ fecha: hoyEnLima(), autor: data.autor, texto });
		refrescarTicket(ticket);
		return { ticket, mensaje };
	});
