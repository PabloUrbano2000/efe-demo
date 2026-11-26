// Lee el CSV histórico (exportado del Excel de gerencia) y lo convierte en
// solicitudes con sus frentes y bitácora. Lo usa solo la carga inicial.

import { fechaIso, parsearCsv } from "#/lib/csv";
import {
	type Estado,
	estadoGlobal,
	type Frente,
	idDeTicket,
	type Novedad,
	type Ticket,
} from "#/lib/tickets";

function estadoDe(valor: string): Estado {
	const v = valor.trim().toLowerCase();
	if (v === "atendido prd") return "atendido";
	if (v === "atendido no prd") return "no-prd";
	if (v === "desestimado") return "desestimado";
	return "en-curso";
}

type Fila = {
	area: string;
	estado: Estado;
	fechaPrd: string | null;
	comentario: string;
};

type Borrador = Omit<Ticket, "frentes" | "nota"> & { filas: Fila[] };

// El CSV trae una fila por área y repite el mismo comentario en todas.
// Aquí cada área pasa a ser un frente con su propia bitácora.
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
		// Las fechas de pase a producción ya ocurridas quedan en la bitácora; las
		// tentativas de lo que sigue en curso no se conservan.
		const instalados = delArea
			.filter((f) => f.estado === "atendido" && f.fechaPrd)
			.map((f) => ({
				fecha: f.fechaPrd as string,
				fase: f.comentario.match(/^\s*(fase\s*\d+)/i)?.[1] ?? null,
			}))
			.sort((a, b) => a.fecha.localeCompare(b.fecha));
		// Bitácora reconstruida: el ingreso y cada pase a producción tienen fecha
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
			...instalados.map((p) => ({
				fecha: p.fecha,
				autor: null,
				texto: `Pasó a producción${p.fase ? ` (${p.fase})` : ""}.`,
			})),
		];
		return {
			area,
			estado,
			// El histórico solo permite saber la etapa de lo que ya pasó a producción.
			etapa: estado === "atendido" ? "produccion" : null,
			novedades,
		};
	});

	return { nota, frentes };
}

export function ticketsDesdeCsv(csv: string): Ticket[] {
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
	return tickets;
}
