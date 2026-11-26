// Carga de solicitudes desde CSV: columnas, plantilla de ejemplo y el
// resultado que devuelve el servidor. Compartido entre la página y el servidor.

import {
	AREAS,
	type Estado,
	ETAPAS,
	ETIQUETA_ETAPA,
	type Etapa,
	PROYECTOS,
} from "./tickets";

// Las del Excel de seguimiento, en su orden, más "Etapa" al final.
export const COLUMNAS = [
	{
		nombre: "Codigo",
		obligatoria: true,
		ayuda:
			"Código del ticket, hasta 20 caracteres. No se puede cambiar después.",
	},
	{
		nombre: "Fecha Ingreso",
		obligatoria: true,
		ayuda: "Día/mes/año, como la guarda Excel: 17/11/2026.",
	},
	{
		nombre: "Dirigido",
		obligatoria: false,
		ayuda: `Área: ${AREAS.join(", ")}. Vacío si aún no tiene área. Una fila por área, o varias separadas con "/" (BI/Desarrollo).`,
	},
	{
		nombre: "Proyecto",
		obligatoria: false,
		ayuda: `Uno de la lista (${PROYECTOS.join(", ")}). Vacío o "-" si no tiene.`,
	},
	{
		nombre: "Nombre del Requerimiento",
		obligatoria: true,
		ayuda:
			"Entre 8 y 300 caracteres. Las filas con el mismo código y nombre son la misma solicitud.",
	},
	{
		nombre: "Usuario",
		obligatoria: true,
		ayuda: "El solicitante, tal como está en la lista de solicitantes.",
	},
	{
		nombre: "fecha PRD",
		obligatoria: false,
		ayuda:
			"Solo si el Estado es Atendido PRD: el día en que pasó a producción.",
	},
	{
		nombre: "Estado",
		obligatoria: false,
		ayuda: "Vacío o En curso, Atendido PRD, Atendido no PRD o Desestimado.",
	},
	{
		nombre: "Comentario",
		obligatoria: false,
		ayuda:
			"Comentario del área, en texto plano. Si la fila no tiene área, queda como nota de la solicitud.",
	},
	{
		nombre: "Etapa",
		obligatoria: false,
		ayuda: `${ETAPAS.map((e) => ETIQUETA_ETAPA[e]).join(", ")}. Si va vacía y el área sigue en curso, entra «En cola».`,
	},
] as const;

// Ejemplo que se muestra en la página y se descarga como plantilla.
export const EJEMPLO: string[][] = [
	[
		"36010",
		"20/11/2026",
		"Desarrollo",
		"Py. Cubo",
		"MOTOS - NUEVA AUTONOMIA POR CAMPAÑA",
		"Hector T.",
		"",
		"",
		"Validar con Riesgos antes de desplegar",
		"En desarrollo",
	],
	[
		"36011",
		"21/11/2026",
		"BI",
		"-",
		"BASE TOP EFECTIVO - ACTUALIZACION DICIEMBRE",
		"Saul C.",
		"",
		"",
		"",
		"Pruebas de usuario",
	],
	[
		"36011",
		"21/11/2026",
		"Desarrollo",
		"-",
		"BASE TOP EFECTIVO - ACTUALIZACION DICIEMBRE",
		"Saul C.",
		"",
		"",
		"",
		"En cola",
	],
	[
		"36012",
		"22/11/2026",
		"BT",
		"Demanda",
		"AJUSTE DE CUOTAS EN SIMULADOR",
		"James R.",
		"25/11/2026",
		"Atendido PRD",
		"",
		"En producción",
	],
	[
		"36013",
		"24/11/2026",
		"",
		"Mesa Agil",
		"EVALUAR NUEVO REPORTE DE COLOCACIONES",
		"Jonathan G.",
		"",
		"",
		"Aún sin área asignada",
		"",
	],
];

function celda(valor: string) {
	return /[";\n\r]/.test(valor) ? `"${valor.replace(/"/g, '""')}"` : valor;
}

// CSV con ";" y BOM: Excel en español lo abre con tildes y en columnas.
export function plantillaCsv() {
	const filas = [COLUMNAS.map((c) => c.nombre), ...EJEMPLO];
	return `﻿${filas.map((f) => f.map(celda).join(";")).join("\r\n")}\r\n`;
}

export type FrenteCarga = { area: string; estado: Estado; etapa: Etapa | null };

export type SolicitudCarga = {
	fila: number;
	codigo: string;
	nombre: string;
	fechaIngreso: string;
	usuario: string;
	proyecto: string | null;
	frentes: FrenteCarga[];
};

export type ResultadoCarga = {
	// Filas con datos (sin contar la cabecera).
	filas: number;
	nuevas: SolicitudCarga[];
	// Ya están en la base (mismo código y nombre): no se tocan.
	existentes: { fila: number; codigo: string; nombre: string }[];
	errores: { fila: number; mensaje: string }[];
	// Solo cuando se pidió registrar y no hubo errores.
	registradas: number | null;
};

// Tope del archivo: holgado para miles de filas y lejos del límite del worker.
export const MAX_CARACTERES = 4_000_000;
