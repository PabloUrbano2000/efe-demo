// Carga de solicitudes desde un CSV con el formato del Excel de seguimiento
// más la columna "Etapa". Primero se revisa (sin escribir nada) y, si no hay
// errores, se registra todo junto. Solo crea: lo que ya existe se omite.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { conDb, type Database } from "#/db";
import { frentes, novedades, solicitudes } from "#/db/schema";
import {
	COLUMNAS,
	type FrenteCarga,
	MAX_CARACTERES,
	type ResultadoCarga,
	type SolicitudCarga,
} from "#/lib/carga";
import {
	detectarSeparador,
	fechaIso,
	normalizarTexto,
	parsearCsv,
} from "#/lib/csv";
import {
	AREAS,
	claveSolicitante,
	type Estado,
	ETAPAS,
	ETIQUETA_ESTADO,
	ETIQUETA_ETAPA,
	type Etapa,
	hoyEnLima,
	idDeTicket,
	type Novedad,
	PROYECTOS,
} from "#/lib/tickets";
import { obtenerSolicitantes } from "./catalogos";

const cargaSchema = z.object({
	texto: z
		.string()
		.min(1, "El archivo está vacío.")
		.max(MAX_CARACTERES, "El archivo es demasiado grande."),
	// Solo hace falta al registrar; la revisión no escribe nada.
	autor: z.string().trim(),
	registrar: z.boolean(),
});

type Columna = (typeof COLUMNAS)[number]["nombre"];

const ESTADOS: Record<string, Estado> = {
	"": "en-curso",
	"en curso": "en-curso",
	"atendido prd": "atendido",
	"atendido no prd": "no-prd",
	desestimado: "desestimado",
};

// Acepta la etiqueta ("Pruebas de usuario") o la clave ("pruebas").
const ETAPA_POR_TEXTO = new Map<string, Etapa>(
	ETAPAS.flatMap((e) => [
		[normalizarTexto(ETIQUETA_ETAPA[e]), e],
		[normalizarTexto(e), e],
	]),
);
// Sinónimos frecuentes.
ETAPA_POR_TEXTO.set("desarrollo", "desarrollo");
ETAPA_POR_TEXTO.set("produccion", "produccion");
ETAPA_POR_TEXTO.set("en pruebas", "pruebas");

const porNormalizado = <T extends string>(lista: readonly T[]) =>
	new Map(lista.map((v) => [normalizarTexto(v), v]));
const AREA_POR_TEXTO = porNormalizado(AREAS);
const PROYECTO_POR_TEXTO = porNormalizado(PROYECTOS);

type Grupo = SolicitudCarga & {
	solicitanteId: number;
	comentarios: { area: string | null; texto: string }[];
	fechasPrd: Map<string, string>;
};

async function analizar(
	db: Database,
	texto: string,
): Promise<{ resultado: ResultadoCarga; grupos: Grupo[] }> {
	const errores: ResultadoCarga["errores"] = [];
	const vacio = (): { resultado: ResultadoCarga; grupos: Grupo[] } => ({
		resultado: {
			filas: 0,
			nuevas: [],
			existentes: [],
			errores,
			registradas: null,
		},
		grupos: [],
	});

	const [cabecera, ...registros] = parsearCsv(texto, detectarSeparador(texto));
	if (!cabecera) {
		errores.push({ fila: 1, mensaje: "El archivo está vacío." });
		return vacio();
	}

	// Columnas por nombre, sin importar orden, mayúsculas ni tildes.
	const indice = new Map<Columna, number>();
	cabecera.forEach((nombre, i) => {
		const columna = COLUMNAS.find(
			(c) => normalizarTexto(c.nombre) === normalizarTexto(nombre),
		);
		if (columna && !indice.has(columna.nombre)) indice.set(columna.nombre, i);
	});
	const faltan = COLUMNAS.filter((c) => !indice.has(c.nombre)).map(
		(c) => c.nombre,
	);
	if (faltan.length > 0) {
		errores.push({
			fila: 1,
			mensaje: `Faltan columnas en la cabecera: ${faltan.join(", ")}. Usa la plantilla.`,
		});
		return vacio();
	}

	const catalogo = new Map(
		(await obtenerSolicitantes(db)).map((s) => [claveSolicitante(s.nombre), s]),
	);

	const grupos = new Map<string, Grupo>();
	let filas = 0;
	registros.forEach((registro, i) => {
		const fila = i + 2; // Como la numera Excel: la cabecera es la fila 1.
		const valor = (c: Columna) =>
			(registro[indice.get(c) as number] ?? "").trim();
		if (registro.every((v) => !v.trim())) return;
		filas++;
		const problemas: string[] = [];

		const codigo = valor("Codigo");
		if (!codigo) problemas.push("falta el Codigo");
		else if (codigo.length > 20)
			problemas.push("el Codigo pasa de 20 caracteres");

		const fechaIngreso = fechaIso(valor("Fecha Ingreso"));
		if (!fechaIngreso)
			problemas.push(
				valor("Fecha Ingreso")
					? `la Fecha Ingreso «${valor("Fecha Ingreso")}» no es una fecha (usa 17/11/2026)`
					: "falta la Fecha Ingreso",
			);

		const nombre = valor("Nombre del Requerimiento").replace(/\s+/g, " ");
		if (nombre.length < 8)
			problemas.push(
				nombre
					? "el Nombre del Requerimiento tiene menos de 8 caracteres"
					: "falta el Nombre del Requerimiento",
			);
		else if (nombre.length > 300)
			problemas.push("el Nombre del Requerimiento pasa de 300 caracteres");

		const usuario = valor("Usuario");
		const solicitante = catalogo.get(claveSolicitante(usuario));
		if (!usuario) problemas.push("falta el Usuario");
		else if (!solicitante)
			problemas.push(`«${usuario}» no está en la lista de solicitantes`);

		const textoProyecto = valor("Proyecto");
		const proyecto =
			!textoProyecto || textoProyecto === "-"
				? null
				: (PROYECTO_POR_TEXTO.get(normalizarTexto(textoProyecto)) ?? undefined);
		if (proyecto === undefined)
			problemas.push(`el Proyecto «${textoProyecto}» no está en la lista`);

		const textoAreas = valor("Dirigido");
		const areas: string[] = [];
		for (const a of textoAreas ? textoAreas.split("/") : []) {
			const area = AREA_POR_TEXTO.get(normalizarTexto(a));
			if (area) areas.push(area);
			else
				problemas.push(
					`el área «${a.trim()}» no existe (usa ${AREAS.join(", ")})`,
				);
		}

		const textoEstado = valor("Estado");
		const estado = ESTADOS[normalizarTexto(textoEstado)];
		if (!estado) problemas.push(`el Estado «${textoEstado}» no es válido`);

		const textoEtapa = valor("Etapa");
		let etapa: Etapa | null = null;
		if (textoEtapa) {
			const e = ETAPA_POR_TEXTO.get(normalizarTexto(textoEtapa));
			if (e) etapa = e;
			else problemas.push(`la Etapa «${textoEtapa}» no es válida`);
		}

		// Estado y etapa son del área: sin área no hay de qué.
		let estadoFinal = estado ?? "en-curso";
		if (!textoAreas) {
			if (textoEstado || textoEtapa)
				problemas.push("sin área en Dirigido no lleva Estado ni Etapa");
		} else if (areas.length > 0 && estado && (!textoEtapa || etapa)) {
			// Producción y "Atendido PRD" son lo mismo: una implica la otra.
			if (estado === "atendido") {
				if (etapa && etapa !== "produccion")
					problemas.push(
						`un área Atendido PRD está en producción, no en «${textoEtapa}»`,
					);
				etapa = "produccion";
			} else if (etapa === "produccion") {
				if (estado === "en-curso") estadoFinal = "atendido";
				else
					problemas.push(
						`un área ${ETIQUETA_ESTADO[estado]} no puede estar en producción`,
					);
			} else if (estado === "en-curso" && !etapa)
				problemas.push("falta la Etapa (el área sigue en curso)");
		}

		const textoPrd = valor("fecha PRD");
		const fechaPrd = textoPrd ? fechaIso(textoPrd) : null;
		if (textoPrd && !fechaPrd)
			problemas.push(`la fecha PRD «${textoPrd}» no es una fecha`);

		if (problemas.length > 0) {
			errores.push({
				fila,
				mensaje: `${problemas.join("; ")}.`.replace(/^./, (c) =>
					c.toUpperCase(),
				),
			});
			return;
		}

		// Las filas con el mismo código y nombre son la misma solicitud.
		const clave = `${codigo}|${nombre}`;
		const grupo = grupos.get(clave);
		const comentario = valor("Comentario");
		if (!grupo) {
			grupos.set(clave, {
				fila,
				codigo,
				nombre,
				fechaIngreso: fechaIngreso as string,
				usuario: solicitante?.nombre as string,
				solicitanteId: solicitante?.id as number,
				proyecto: proyecto ?? null,
				frentes: areas.map((area) => ({ area, estado: estadoFinal, etapa })),
				comentarios: areas.length
					? areas.map((area) => ({ area, texto: comentario }))
					: [{ area: null, texto: comentario }],
				fechasPrd: new Map(
					estadoFinal === "atendido" && fechaPrd
						? areas.map((a) => [a, fechaPrd])
						: [],
				),
			});
			return;
		}
		// Los datos de la solicitud deben coincidir en todas sus filas.
		const distinto = [
			grupo.fechaIngreso !== fechaIngreso && "Fecha Ingreso",
			grupo.usuario !== solicitante?.nombre && "Usuario",
			grupo.proyecto !== (proyecto ?? null) && "Proyecto",
		].filter(Boolean);
		const repetida = areas.find((a) =>
			grupo.frentes.some((fr) => fr.area === a),
		);
		if (distinto.length > 0)
			errores.push({
				fila,
				mensaje: `Es la misma solicitud que la fila ${grupo.fila}, pero cambia: ${distinto.join(", ")}.`,
			});
		else if (repetida)
			errores.push({
				fila,
				mensaje: `El área ${repetida} ya aparece en la fila ${grupo.fila} para esta solicitud.`,
			});
		else {
			grupo.frentes.push(
				...areas.map((area) => ({ area, estado: estadoFinal, etapa })),
			);
			grupo.comentarios.push(
				...(areas.length
					? areas.map((area) => ({ area, texto: comentario }))
					: [{ area: null, texto: comentario }]),
			);
			if (estadoFinal === "atendido" && fechaPrd)
				for (const a of areas) grupo.fechasPrd.set(a, fechaPrd);
		}
	});

	// Lo que ya está en la base se omite (la carga solo registra).
	const existentes = new Set(
		(
			await db
				.select({ codigo: solicitudes.codigo, nombre: solicitudes.nombre })
				.from(solicitudes)
		).map((s) => `${s.codigo}|${s.nombre}`),
	);
	const resultado: ResultadoCarga = {
		filas,
		nuevas: [],
		existentes: [],
		errores: errores.sort((a, b) => a.fila - b.fila),
		registradas: null,
	};
	const nuevas: Grupo[] = [];
	for (const [clave, g] of grupos) {
		if (existentes.has(clave))
			resultado.existentes.push({
				fila: g.fila,
				codigo: g.codigo,
				nombre: g.nombre,
			});
		else nuevas.push(g);
	}
	resultado.nuevas = nuevas.map(
		({ solicitanteId: _s, comentarios: _c, fechasPrd: _f, ...s }) => s,
	);
	return { resultado, grupos: nuevas };
}

// Comentario igual en todas las filas: nota general. Si no, cada uno va a la
// bitácora de su área (sin fecha, como registro anterior).
function notaYComentarios(g: Grupo) {
	const textos = new Set(g.comentarios.map((c) => c.texto));
	if (textos.size === 1 || g.frentes.length === 0)
		return {
			nota: [...textos].filter(Boolean).join("\n"),
			porArea: new Map<string, string>(),
		};
	return {
		nota: "",
		porArea: new Map(
			g.comentarios
				.filter((c) => c.area && c.texto)
				.map((c) => [c.area as string, c.texto]),
		),
	};
}

function textoCarga(fr: FrenteCarga) {
	if (fr.estado === "en-curso" || fr.estado === "atendido")
		return `Se cargó desde CSV en «${ETIQUETA_ETAPA[fr.etapa as Etapa]}».`;
	return `Se cargó desde CSV como «${ETIQUETA_ESTADO[fr.estado]}».`;
}

async function registrar(db: Database, grupos: Grupo[], autor: string) {
	const hoy = hoyEnLima();
	// La clave de la URL sale de código + nombre; si choca con otra, lleva sufijo.
	const usadas = new Set(
		(await db.select({ clave: solicitudes.clave }).from(solicitudes)).map(
			(s) => s.clave,
		),
	);
	const claveDe = new Map<Grupo, string>();
	for (const g of grupos) {
		const base = idDeTicket(g.codigo, g.nombre);
		let clave = base;
		for (let n = 2; usadas.has(clave); n++) clave = `${base}-${n}`;
		usadas.add(clave);
		claveDe.set(g, clave);
	}

	await db.transaction(async (tx) => {
		for (let i = 0; i < grupos.length; i += 200) {
			const lote = grupos.slice(i, i + 200);
			const ids = await tx
				.insert(solicitudes)
				.values(
					lote.map((g) => ({
						clave: claveDe.get(g) as string,
						codigo: g.codigo,
						nombre: g.nombre,
						fechaIngreso: g.fechaIngreso,
						proyecto: g.proyecto,
						solicitanteId: g.solicitanteId,
						nota: notaYComentarios(g).nota,
					})),
				)
				.returning({ id: solicitudes.id, clave: solicitudes.clave });
			const idPorClave = new Map(ids.map((f) => [f.clave, f.id]));

			const filasFrentes = lote.flatMap((g) =>
				g.frentes.map((fr) => ({
					g,
					fr,
					solicitudId: idPorClave.get(claveDe.get(g) as string) as number,
				})),
			);
			if (filasFrentes.length === 0) continue;
			const idsFrentes = await tx
				.insert(frentes)
				.values(
					filasFrentes.map(({ fr, solicitudId }) => ({
						solicitudId,
						area: fr.area,
						estado: fr.estado,
						etapa: fr.etapa,
					})),
				)
				.returning({
					id: frentes.id,
					solicitudId: frentes.solicitudId,
					area: frentes.area,
				});
			const idFrente = new Map(
				idsFrentes.map((f) => [`${f.solicitudId}|${f.area}`, f.id]),
			);

			const filasNovedades = filasFrentes.flatMap(({ g, fr, solicitudId }) => {
				const frenteId = idFrente.get(`${solicitudId}|${fr.area}`) as number;
				const comentario = notaYComentarios(g).porArea.get(fr.area);
				const prd = g.fechasPrd.get(fr.area);
				const lista: Novedad[] = [
					{
						fecha: g.fechaIngreso,
						autor: g.usuario,
						texto: "Solicitud registrada.",
					},
					...(comentario
						? [{ fecha: null, autor: null, texto: comentario }]
						: []),
					...(prd
						? [{ fecha: prd, autor: null, texto: "Pasó a producción." }]
						: []),
					{ fecha: hoy, autor, texto: textoCarga(fr) },
				];
				return lista.map((n) => ({ frenteId, ...n }));
			});
			await tx.insert(novedades).values(filasNovedades);
		}
	});
}

export const cargarCsv = createServerFn({ method: "POST" })
	.validator(cargaSchema)
	.handler(
		async ({ data }): Promise<ResultadoCarga> =>
			conDb(async (db) => {
				if (data.registrar && data.autor.length < 2)
					throw new Error("Escribe tu nombre para firmar la carga.");
				const { resultado, grupos } = await analizar(db, data.texto);
				if (
					data.registrar &&
					resultado.errores.length === 0 &&
					grupos.length > 0
				) {
					await registrar(db, grupos, data.autor);
					resultado.registradas = grupos.length;
				}
				return resultado;
			}),
	);
