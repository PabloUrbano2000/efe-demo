import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { conDb } from "#/db";
import {
	AREAS,
	coincideProyecto,
	type Etapa,
	type Frente,
	hoyEnLima,
	listaProyectos,
	type Ticket,
} from "#/lib/tickets";
import { obtenerTickets } from "./tickets-data";

const mesSchema = z
	.string()
	.regex(/^\d{4}-(0[1-9]|1[0-2])$/)
	.optional()
	.catch(undefined);

// Todo es opcional en la URL: sin período se resumen los últimos 12 meses.
export const resumenSchema = z.object({
	desde: mesSchema,
	hasta: mesSchema,
	area: z.string().default("todas").catch("todas"),
	proyecto: z.string().default("todos").catch("todos"),
});

export type FiltrosResumen = z.infer<typeof resumenSchema>;

// Columnas del cuadro por área: las etapas en curso y las tres formas de cierre.
export const CATEGORIAS = [
	"en-cola",
	"desarrollo",
	"pruebas",
	"terminado",
	"sin-etapa",
	"produccion",
	"no-prd",
	"desestimado",
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export type FilaArea = {
	area: string;
	conteo: Record<Categoria, number>;
	enCurso: number;
	total: number;
};

export type FilaMes = {
	mes: string;
	ingresadas: number;
	siguenEnCurso: number;
};

export type FilaAntigua = {
	ticketId: string;
	codigo: string;
	nombre: string;
	area: string;
	etapa: Etapa | null;
	fechaIngreso: string;
	dias: number;
};

export type Resumen = {
	desde: string;
	hasta: string;
	area: string;
	areas: string[];
	proyecto: string;
	proyectos: string[];
	hoy: string;
	// Mes más antiguo con datos, para ofrecer el rango de meses.
	primerMes: string;
	solicitudes: number;
	porArea: FilaArea[];
	totales: FilaArea;
	porMes: FilaMes[];
	antiguas: FilaAntigua[];
	totalEnCurso: number;
};

function categoria(fr: Frente): Categoria {
	if (fr.estado === "atendido") return "produccion";
	if (fr.estado === "no-prd" || fr.estado === "desestimado") return fr.estado;
	return fr.etapa === "produccion" ? "produccion" : (fr.etapa ?? "sin-etapa");
}

function filaVacia(area: string): FilaArea {
	const conteo = Object.fromEntries(CATEGORIAS.map((c) => [c, 0])) as Record<
		Categoria,
		number
	>;
	return { area, conteo, enCurso: 0, total: 0 };
}

function sumar(fila: FilaArea, fr: Frente) {
	const c = categoria(fr);
	fila.conteo[c]++;
	fila.total++;
	if (fr.estado === "en-curso" && c !== "produccion") fila.enCurso++;
}

function mesesEntre(desde: string, hasta: string): string[] {
	const meses: string[] = [];
	let [a, m] = desde.split("-").map(Number);
	const [aFin, mFin] = hasta.split("-").map(Number);
	while (a < aFin || (a === aFin && m <= mFin)) {
		meses.push(`${a}-${String(m).padStart(2, "0")}`);
		m++;
		if (m > 12) {
			m = 1;
			a++;
		}
	}
	return meses;
}

function mesesAntes(mes: string, n: number) {
	const [a, m] = mes.split("-").map(Number);
	const total = a * 12 + (m - 1) - n;
	return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

function dias(desde: string, hasta: string) {
	return Math.round(
		(Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) /
			86_400_000,
	);
}

// Resuelve el período (por defecto, los últimos 12 meses) y los filtros de
// área y proyecto.
async function alcance(data: FiltrosResumen) {
	const { tickets: todos, areas } = await conDb(obtenerTickets);
	const tickets = todos.filter((t) => coincideProyecto(t, data.proyecto));
	const hoy = hoyEnLima();
	const mesActual = hoy.slice(0, 7);
	let hasta = data.hasta ?? mesActual;
	let desde = data.desde ?? mesesAntes(hasta, 11);
	if (desde > hasta) [desde, hasta] = [hasta, desde];

	const conArea = data.area !== "todas";
	const frentesDe = (t: Ticket) =>
		conArea ? t.frentes.filter((fr) => fr.area === data.area) : t.frentes;

	// Solicitudes que ingresaron en el período y tocan el área elegida (con
	// todas las áreas cuentan también las que aún no tienen ninguna).
	const enPeriodo = tickets.filter((t) => {
		const mes = t.fechaIngreso?.slice(0, 7);
		return (
			mes &&
			mes >= desde &&
			mes <= hasta &&
			(!conArea || frentesDe(t).length > 0)
		);
	});

	return {
		todos,
		tickets,
		areas,
		hoy,
		mesActual,
		desde,
		hasta,
		frentesDe,
		enPeriodo,
	};
}

export const resumenTickets = createServerFn({ method: "GET" })
	.validator(resumenSchema)
	.handler(async ({ data }): Promise<Resumen> => {
		const {
			todos,
			tickets,
			areas,
			hoy,
			mesActual,
			desde,
			hasta,
			frentesDe,
			enPeriodo,
		} = await alcance(data);

		const filas = new Map<string, FilaArea>();
		const totales = filaVacia("Total");
		for (const t of enPeriodo)
			for (const fr of frentesDe(t)) {
				const fila = filas.get(fr.area) ?? filaVacia(fr.area);
				filas.set(fr.area, fila);
				sumar(fila, fr);
				sumar(totales, fr);
			}
		const orden = [
			...AREAS,
			...areas.filter((a) => !AREAS.includes(a as never)),
		];
		const porArea = orden.flatMap((a) => filas.get(a) ?? []);

		const porMes: FilaMes[] = mesesEntre(desde, hasta).map((mes) => ({
			mes,
			ingresadas: 0,
			siguenEnCurso: 0,
		}));
		const indiceMes = new Map(porMes.map((f) => [f.mes, f]));
		for (const t of enPeriodo) {
			const fila = indiceMes.get(t.fechaIngreso?.slice(0, 7) ?? "");
			if (!fila) continue;
			fila.ingresadas++;
			if (frentesDe(t).some((fr) => fr.estado === "en-curso"))
				fila.siguenEnCurso++;
		}

		// Las más antiguas en curso: sobre todas las solicitudes, no solo las del período.
		const antiguas: FilaAntigua[] = [];
		for (const t of tickets)
			for (const fr of frentesDe(t)) {
				if (fr.estado === "en-curso" && t.fechaIngreso)
					antiguas.push({
						ticketId: t.id,
						codigo: t.codigo,
						nombre: t.nombre,
						area: fr.area,
						etapa: fr.etapa,
						fechaIngreso: t.fechaIngreso,
						dias: dias(t.fechaIngreso, hoy),
					});
			}

		antiguas.sort((a, b) => b.dias - a.dias);

		return {
			desde,
			hasta,
			area: data.area,
			areas,
			proyecto: data.proyecto,
			proyectos: listaProyectos(todos),
			hoy,
			primerMes: todos.reduce(
				(min, t) =>
					t.fechaIngreso && t.fechaIngreso.slice(0, 7) < min
						? t.fechaIngreso.slice(0, 7)
						: min,
				mesActual,
			),
			solicitudes: enPeriodo.length,
			porArea,
			totales,
			porMes,
			antiguas: antiguas.slice(0, 10),
			totalEnCurso: antiguas.length,
		};
	});

export type FilaDetalle = {
	codigo: string;
	nombre: string;
	usuario: string;
	proyecto: string | null;
	fechaIngreso: string | null;
	area: string;
	estado: Frente["estado"];
	etapa: Etapa | null;
	diasEnCurso: number | null;
	notaArea: string;
	ultimaNovedadFecha: string | null;
	ultimaNovedad: string;
};

export type Detalle = { frentes: FilaDetalle[] };

// Detalle completo del período para exportar: una fila por solicitud y área.
export const detalleResumen = createServerFn({ method: "GET" })
	.validator(resumenSchema)
	.handler(async ({ data }): Promise<Detalle> => {
		const { hoy, frentesDe, enPeriodo } = await alcance(data);

		const frentes = enPeriodo.flatMap((t) =>
			frentesDe(t).map((fr): FilaDetalle => {
				const ultima = fr.novedades.at(-1);
				return {
					codigo: t.codigo,
					nombre: t.nombre,
					usuario: t.usuario,
					proyecto: t.proyecto,
					fechaIngreso: t.fechaIngreso,
					area: fr.area,
					estado: fr.estado,
					etapa: fr.estado === "en-curso" ? fr.etapa : null,
					diasEnCurso:
						fr.estado === "en-curso" && t.fechaIngreso
							? dias(t.fechaIngreso, hoy)
							: null,
					notaArea: fr.nota?.texto ?? "",
					ultimaNovedadFecha: ultima?.fecha ?? null,
					ultimaNovedad: ultima?.texto ?? (t.nota || ""),
				};
			}),
		);

		return { frentes };
	});
