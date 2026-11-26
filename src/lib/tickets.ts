// Tipos y utilidades de la ticketera compartidos entre servidor y cliente.

import { z } from "zod";

export const ESTADOS = [
	"en-curso",
	"atendido",
	"no-prd",
	"desestimado",
] as const;

export type Estado = (typeof ESTADOS)[number];

export const ETIQUETA_ESTADO: Record<Estado, string> = {
	"en-curso": "En curso",
	atendido: "Atendido PRD",
	"no-prd": "Atendido no PRD",
	desestimado: "Desestimado",
};

// Etapas comunes a todas las áreas. Mientras un frente está en curso,
// la etapa dice dónde va; al cerrarse, el estado dice cómo terminó.
export const ETAPAS = [
	"en-cola",
	"desarrollo",
	"pruebas",
	"terminado",
	"produccion",
] as const;

export type Etapa = (typeof ETAPAS)[number];

export const ETIQUETA_ETAPA: Record<Etapa, string> = {
	"en-cola": "En cola",
	desarrollo: "En desarrollo",
	pruebas: "Pruebas de usuario",
	terminado: "Terminado",
	produccion: "En producción",
};

// Una novedad de la bitácora: lo que hoy se avisa por correo.
export type Novedad = {
	// Orden de registro (id en la base); desempata novedades del mismo día.
	id?: number;
	fecha: string | null;
	autor: string | null;
	texto: string;
};

export type NotaFrente = {
	texto: string;
	autor: string | null;
	fecha: string | null;
};

// Lo que hace un área dentro de una solicitud. Cada área avanza por su cuenta.
export type Frente = {
	area: string;
	estado: Estado;
	// null: el registro histórico no dice en qué etapa va.
	etapa: Etapa | null;
	// Comentario del área (texto plano): uno solo, se reemplaza al actualizarlo.
	nota: NotaFrente | null;
	novedades: Novedad[];
};

export type Ticket = {
	id: string;
	codigo: string;
	fechaIngreso: string | null;
	proyecto: string | null;
	nombre: string;
	usuario: string;
	// Resumen para la lista: basta un frente en curso para que siga en curso.
	estado: Estado;
	// Nota que aplica a toda la solicitud, no a un área en particular.
	nota: string;
	frentes: Frente[];
};

// Estado resumido: basta un frente en curso para que siga en curso.
export function estadoGlobal(estados: Estado[]): Estado {
	const orden: Estado[] = ["en-curso", "atendido", "no-prd", "desestimado"];
	return orden.find((e) => estados.includes(e)) ?? "en-curso";
}

const formatoFecha = new Intl.DateTimeFormat("es-PE", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});

// Convierte una fecha ISO (yyyy-mm-dd) en "17 nov. 2026".
export function formatearFecha(iso: string | null): string {
	if (!iso) return "Sin fecha";
	return formatoFecha.format(new Date(`${iso}T00:00:00Z`));
}

// Fecha de hoy en Lima como yyyy-mm-dd (en-CA usa ese formato).
export function hoyEnLima() {
	return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima" }).format(
		new Date(),
	);
}

// Id corto y estable para la URL: el código no basta (hay códigos repetidos,
// como "ODM"), así que se le suma un hash del nombre.
export function idDeTicket(codigo: string, nombre: string) {
	let h = 0x811c9dc5;
	for (const c of nombre) {
		h ^= c.codePointAt(0) ?? 0;
		h = Math.imul(h, 0x01000193);
	}
	return `${codigo}-${(h >>> 0).toString(36).slice(0, 5)}`;
}

// Áreas a las que se dirige un requerimiento (las del CSV, en orden de uso).
export const AREAS = ["BI", "Desarrollo", "Procesos", "BT"] as const;
// "Demanda" es la atención regular (sin proyecto); el resto, los proyectos vigentes.
export const PROYECTOS = [
	"Demanda",
	"Mesa Agil",
	"Py. Aliados",
	"Py. Gob Modelos",
	"Py. Innovacion",
	"Py. Jelou",
	"Py. ODM Cloud",
	"Py. Vehicular",
	"Py. Tarjeta de Credito",
	"Py. Cubo",
] as const;

// Filtro de proyecto en la URL: "todos", "ninguno" (sin proyecto) o el nombre.
export const SIN_PROYECTO = "ninguno";

export function coincideProyecto(
	t: Pick<Ticket, "proyecto">,
	proyecto: string,
) {
	if (proyecto === "todos") return true;
	if (proyecto === SIN_PROYECTO) return !t.proyecto;
	return t.proyecto === proyecto;
}

// Los proyectos vigentes y, al final, cualquier otro que venga en los datos.
export function listaProyectos(tickets: Pick<Ticket, "proyecto">[]) {
	const extra = new Set<string>();
	for (const t of tickets)
		if (t.proyecto && !PROYECTOS.includes(t.proyecto as never))
			extra.add(t.proyecto);
	return [...PROYECTOS, ...[...extra].sort()];
}

// Clave para comparar solicitantes sin importar mayúsculas, tildes ni espacios
// de más. La usan el formulario y el servidor.
export function claveSolicitante(nombre: string) {
	return nombre
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();
}

// Datos para crear un requerimiento; lo validan el formulario y el servidor.
export const nuevoTicketSchema = z.object({
	codigo: z
		.string()
		.trim()
		.min(1, "Escribe el código del ticket.")
		.max(20, "El código admite hasta 20 caracteres."),
	fechaIngreso: z.iso.date("Elige la fecha de ingreso."),
	nombre: z
		.string()
		.trim()
		.min(8, "Describe el requerimiento en al menos 8 caracteres.")
		.max(300, "El nombre admite hasta 300 caracteres."),
	usuario: z.string().trim().min(2, "Escribe quién lo solicita."),
	proyecto: z.enum(["", ...PROYECTOS]),
	// Opcional: una solicitud puede registrarse sin área y sumarla después.
	areas: z.array(z.enum(AREAS)),
	nota: z.string().trim().max(2000, "La nota es muy larga."),
});

export type NuevoTicket = z.infer<typeof nuevoTicketSchema>;

// Edición desde la ficha: todo menos el código. Las áreas admiten las que la
// solicitud ya tiene aunque no estén en AREAS (el histórico trae "BANTOTAL"),
// y puede no tener ninguna (las cargadas por CSV pueden llegar sin área).
export const edicionTicketSchema = nuevoTicketSchema
	.omit({ codigo: true, areas: true })
	.extend({
		id: z.string().min(1),
		areas: z.array(z.string().min(1)),
		autor: z.string().trim().min(2, "Escribe tu nombre para firmar el cambio."),
	});

export type EdicionTicket = z.infer<typeof edicionTicketSchema>;

// Lo que se puede hacer sobre el frente de un área. Cada acción deja su
// novedad en la bitácora, con autor y fecha.
const textoOpcional = z.string().trim().max(2000, "El texto es muy largo.");

export const DESTINOS = [...ETAPAS, "no-prd", "desestimado"] as const;
export type Destino = (typeof DESTINOS)[number];

export const accionFrenteSchema = z.object({
	id: z.string().min(1),
	area: z.string().min(1),
	autor: z.string().trim().min(2, "Escribe tu nombre para firmar el cambio."),
	accion: z.discriminatedUnion("tipo", [
		z.object({
			tipo: z.literal("etapa"),
			destino: z.enum(DESTINOS),
			comentario: textoOpcional,
		}),
		z.object({
			// Reemplaza el comentario del área; vacío lo borra.
			tipo: z.literal("nota"),
			texto: z.string().trim().max(2000, "El comentario es muy largo."),
		}),
	]),
});

export type AccionFrente = z.infer<typeof accionFrenteSchema>;

// Dónde está hoy un frente, en los mismos términos que los destinos.
export function destinoActual(frente: Frente): Destino | null {
	if (frente.estado === "atendido") return "produccion";
	if (frente.estado === "no-prd" || frente.estado === "desestimado")
		return frente.estado;
	return frente.etapa;
}

// Fecha en que el área pasó a producción, según su registro de cambios (la
// carga del Excel o el cambio de etapa). null si no está en producción o el
// histórico no trae la fecha.
export function fechaProduccion(frente: Frente): string | null {
	if (frente.estado !== "atendido") return null;
	const pases = frente.novedades.filter(
		(n) =>
			n.fecha && /producci[oó]n/i.test(n.texto) && !/sin pase/i.test(n.texto),
	);
	return (
		pases
			.map((n) => n.fecha as string)
			.sort()
			.at(-1) ?? null
	);
}
