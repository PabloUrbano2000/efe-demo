// Arma el Excel del resumen en el navegador. ExcelJS se carga solo al exportar
// y nunca entra al bundle del worker.

import type { Borders, Cell, Fill, Worksheet } from "exceljs";
import type { Categoria, Detalle, Resumen } from "#/server/resumen";
import { nombrePeriodo, textoSintesis } from "./periodos";
import {
	type Estado,
	ETIQUETA_ESTADO,
	ETIQUETA_ETAPA,
	hoyEnLima,
} from "./tickets";

// Paleta EFE en ARGB.
const C = {
	marino: "FF002849",
	azul: "FF0071CE",
	azulClaro: "FFE6F1FB",
	punto: "FFFCD700",
	amarillo: "FFFFF1A8",
	amarilloSuave: "FFFFFAE0",
	niebla: "FFF3F6F9",
	linea: "FFDBE3EA",
	tinta: "FF4C6980",
	gris: "FF5B7082",
	azulHondo: "FF005FAE",
	rojo: "FFB42318",
	rojoClaro: "FFFDE7E7",
	blanco: "FFFFFFFF",
};

const FUENTE = "Calibri";
const FECHA = "dd/mm/yyyy";

const relleno = (argb: string): Fill => ({
	type: "pattern",
	pattern: "solid",
	fgColor: { argb },
});

const bordeFino: Partial<Borders> = {
	top: { style: "thin", color: { argb: C.linea } },
	bottom: { style: "thin", color: { argb: C.linea } },
	left: { style: "thin", color: { argb: C.linea } },
	right: { style: "thin", color: { argb: C.linea } },
};

// "2026-03-05" → fecha de Excel (medianoche UTC, sin corrimiento de zona).
function fecha(iso: string | null) {
	if (!iso) return null;
	const [a, m, d] = iso.split("-").map(Number);
	return new Date(Date.UTC(a, m - 1, d ?? 1));
}

function encabezado(fila: ReturnType<Worksheet["getRow"]>) {
	fila.height = 32;
	fila.eachCell((celda) => {
		celda.font = { name: FUENTE, bold: true, color: { argb: C.blanco } };
		celda.fill = relleno(C.marino);
		celda.alignment = { vertical: "middle", wrapText: true };
		celda.border = bordeFino;
	});
}

function cifra(celda: Cell, n: number, fuerte = false) {
	celda.value = n;
	celda.numFmt = "#,##0";
	celda.font = {
		name: FUENTE,
		bold: fuerte,
		color: { argb: n === 0 ? C.gris : C.marino },
	};
}

const COLUMNAS: { clave: Categoria; titulo: string }[] = [
	{ clave: "en-cola", titulo: "En cola" },
	{ clave: "desarrollo", titulo: "En desarrollo" },
	{ clave: "pruebas", titulo: "Pruebas de usuario" },
	{ clave: "conformidad", titulo: "Conformidad" },
	{ clave: "sin-etapa", titulo: "Etapa sin registrar" },
	{ clave: "produccion", titulo: "En producción" },
	{ clave: "no-prd", titulo: "Sin pase" },
	{ clave: "desestimado", titulo: "Desestimado" },
];

const ESTILO_ESTADO: Record<Estado, { fondo: string; texto: string }> = {
	"en-curso": { fondo: C.amarillo, texto: C.marino },
	atendido: { fondo: C.azulClaro, texto: C.azulHondo },
	"no-prd": { fondo: C.blanco, texto: C.azul },
	desestimado: { fondo: C.niebla, texto: C.gris },
};

function hojaResumen(ws: Worksheet, r: Resumen) {
	ws.columns = [
		{ width: 24 },
		...COLUMNAS.map(() => ({ width: 14 })),
		{ width: 11 },
	];
	ws.properties.defaultRowHeight = 18;

	ws.getCell("A1").value = "Resumen de avance por área";
	ws.getCell("A1").font = {
		name: FUENTE,
		size: 16,
		bold: true,
		color: { argb: C.marino },
	};
	ws.getRow(1).height = 28;

	const meta: [string, string | Date][] = [
		["Período", nombrePeriodo(r.desde, r.hasta)],
		["Área", r.area === "todas" ? "Todas las áreas" : r.area],
		["Generado", fecha(hoyEnLima()) as Date],
	];
	meta.forEach(([etiqueta, valor], i) => {
		const fila = ws.getRow(2 + i);
		fila.getCell(1).value = etiqueta;
		fila.getCell(1).font = { name: FUENTE, color: { argb: C.tinta } };
		const celda = fila.getCell(2);
		celda.value = valor;
		celda.font = { name: FUENTE, bold: true, color: { argb: C.marino } };
		celda.alignment = { horizontal: "left" };
		if (valor instanceof Date) celda.numFmt = FECHA;
	});

	ws.mergeCells("A6:J6");
	const sintesis = ws.getCell("A6");
	sintesis.value = textoSintesis(r);
	sintesis.font = { name: FUENTE, size: 12, color: { argb: C.marino } };
	sintesis.alignment = { wrapText: true, vertical: "top" };
	ws.getRow(6).height = 52;

	// Cuadro por área y etapa.
	let n = 8;
	ws.getCell(`A${n}`).value = "Dónde está cada área";
	ws.getCell(`A${n}`).font = {
		name: FUENTE,
		size: 13,
		bold: true,
		color: { argb: C.marino },
	};
	n++;
	ws.mergeCells(n, 2, n, 6);
	ws.mergeCells(n, 7, n, 9);
	const enCurso = ws.getCell(n, 2);
	enCurso.value = "En curso";
	enCurso.fill = relleno(C.punto);
	enCurso.font = { name: FUENTE, bold: true, color: { argb: C.marino } };
	enCurso.alignment = { horizontal: "center" };
	const cerrados = ws.getCell(n, 7);
	cerrados.value = "Cerrados";
	cerrados.fill = relleno(C.azulClaro);
	cerrados.font = { name: FUENTE, bold: true, color: { argb: C.azulHondo } };
	cerrados.alignment = { horizontal: "center" };
	n++;

	const cabecera = ws.getRow(n);
	cabecera.values = ["Área", ...COLUMNAS.map((c) => c.titulo), "Total"];
	encabezado(cabecera);
	n++;

	const pintarFila = (
		etiqueta: string,
		conteo: Record<Categoria, number>,
		total: number,
		esTotal: boolean,
	) => {
		const fila = ws.getRow(n++);
		fila.getCell(1).value = etiqueta;
		fila.getCell(1).font = {
			name: FUENTE,
			bold: true,
			color: { argb: esTotal ? C.marino : C.azul },
		};
		COLUMNAS.forEach((c, i) => {
			const celda = fila.getCell(2 + i);
			cifra(celda, conteo[c.clave], esTotal);
			if (i < 5) celda.fill = relleno(C.amarilloSuave);
		});
		cifra(fila.getCell(10), total, true);
		fila.eachCell((celda) => {
			celda.border = esTotal
				? {
						...bordeFino,
						top: { style: "medium", color: { argb: C.marino } },
					}
				: bordeFino;
		});
		if (esTotal) fila.getCell(1).fill = relleno(C.niebla);
	};
	for (const f of r.porArea) pintarFila(f.area, f.conteo, f.total, false);
	if (r.porArea.length > 1)
		pintarFila("Total", r.totales.conteo, r.totales.total, true);

	// Mes a mes, debajo.
	n += 2;
	ws.getCell(`A${n}`).value = "Mes a mes";
	ws.getCell(`A${n}`).font = {
		name: FUENTE,
		size: 13,
		bold: true,
		color: { argb: C.marino },
	};
	n++;
	const cabMes = ws.getRow(n++);
	cabMes.values = [
		"Mes",
		"Solicitudes ingresadas",
		"De esas, siguen en curso",
		"Pases instalados",
	];
	encabezado(cabMes);
	const total = { ingresadas: 0, siguenEnCurso: 0, pasesInstalados: 0 };
	for (const m of [...r.porMes].reverse()) {
		const fila = ws.getRow(n++);
		fila.getCell(1).value = fecha(m.mes);
		fila.getCell(1).numFmt = "mmmm yyyy";
		fila.getCell(1).alignment = { horizontal: "left" };
		fila.getCell(1).font = { name: FUENTE, color: { argb: C.marino } };
		cifra(fila.getCell(2), m.ingresadas);
		cifra(fila.getCell(3), m.siguenEnCurso);
		cifra(fila.getCell(4), m.pasesInstalados);
		fila.eachCell((c) => {
			c.border = bordeFino;
		});
		total.ingresadas += m.ingresadas;
		total.siguenEnCurso += m.siguenEnCurso;
		total.pasesInstalados += m.pasesInstalados;
	}
	const filaTotal = ws.getRow(n);
	filaTotal.getCell(1).value = "Total";
	filaTotal.getCell(1).font = {
		name: FUENTE,
		bold: true,
		color: { argb: C.marino },
	};
	filaTotal.getCell(1).fill = relleno(C.niebla);
	cifra(filaTotal.getCell(2), total.ingresadas, true);
	cifra(filaTotal.getCell(3), total.siguenEnCurso, true);
	cifra(filaTotal.getCell(4), total.pasesInstalados, true);
	filaTotal.eachCell((c) => {
		c.border = {
			...bordeFino,
			top: { style: "medium", color: { argb: C.marino } },
		};
	});
}

function hojaPases(ws: Worksheet, d: Detalle) {
	ws.columns = [
		{ header: "Fecha tentativa", width: 15 },
		{ header: "Situación", width: 12 },
		{ header: "Código", width: 10 },
		{ header: "Solicitud", width: 56 },
		{ header: "Área", width: 13 },
		{ header: "Pase", width: 18 },
		{ header: "Reprogramaciones", width: 17 },
	];
	encabezado(ws.getRow(1));
	ws.views = [{ state: "frozen", ySplit: 1 }];

	if (d.pases.length === 0) {
		ws.getCell("A2").value =
			"No hay pases pendientes. Se programan desde el avance de cada área.";
		ws.getCell("A2").font = {
			name: FUENTE,
			italic: true,
			color: { argb: C.tinta },
		};
		return;
	}
	for (const p of d.pases) {
		const fila = ws.addRow([
			fecha(p.fecha),
			p.vencido ? "Vencido" : "Próximo",
			p.codigo,
			p.nombre,
			p.area,
			p.pase ?? "",
			p.reprogramaciones,
		]);
		fila.font = { name: FUENTE, color: { argb: C.marino } };
		fila.alignment = { vertical: "top", wrapText: true };
		fila.getCell(1).numFmt = FECHA;
		const situacion = fila.getCell(2);
		situacion.fill = relleno(p.vencido ? C.rojoClaro : C.azulClaro);
		situacion.font = {
			name: FUENTE,
			bold: true,
			color: { argb: p.vencido ? C.rojo : C.azulHondo },
		};
		if (p.reprogramaciones === 0)
			fila.getCell(7).font = { name: FUENTE, color: { argb: C.gris } };
		fila.eachCell((c) => {
			c.border = bordeFino;
		});
	}
	ws.autoFilter = { from: "A1", to: "G1" };
}

function hojaDetalle(ws: Worksheet, d: Detalle) {
	ws.columns = [
		{ header: "Código", width: 10 },
		{ header: "Solicitud", width: 52 },
		{ header: "Solicitante", width: 16 },
		{ header: "Proyecto", width: 15 },
		{ header: "Ingreso", width: 12 },
		{ header: "Área", width: 13 },
		{ header: "Estado", width: 17 },
		{ header: "Etapa", width: 19 },
		{ header: "Días en curso", width: 13 },
		{ header: "Próximo pase", width: 14 },
		{ header: "Pases instalados", width: 15 },
		{ header: "Último pase instalado", width: 16 },
		{ header: "Reprogramaciones", width: 17 },
		{ header: "Fecha de la última novedad", width: 16 },
		{ header: "Última novedad", width: 60 },
	];
	encabezado(ws.getRow(1));
	ws.views = [{ state: "frozen", xSplit: 1, ySplit: 1 }];

	for (const f of d.frentes) {
		const sinEtapa = f.estado === "en-curso" && !f.etapa;
		const fila = ws.addRow([
			f.codigo,
			f.nombre,
			f.usuario,
			f.proyecto ?? "",
			fecha(f.fechaIngreso),
			f.area,
			ETIQUETA_ESTADO[f.estado],
			f.estado !== "en-curso"
				? ""
				: f.etapa
					? ETIQUETA_ETAPA[f.etapa]
					: "Sin registrar",
			f.diasEnCurso,
			fecha(f.proximoPase),
			f.pasesInstalados,
			fecha(f.ultimoInstalado),
			f.reprogramaciones,
			fecha(f.ultimaNovedadFecha),
			f.ultimaNovedad,
		]);
		fila.font = { name: FUENTE, color: { argb: C.marino } };
		fila.alignment = { vertical: "top", wrapText: true };
		for (const col of [5, 10, 12, 14]) fila.getCell(col).numFmt = FECHA;
		fila.getCell(1).font = {
			name: FUENTE,
			bold: true,
			color: { argb: C.azul },
		};

		const estilo = ESTILO_ESTADO[f.estado];
		const estado = fila.getCell(7);
		estado.fill = relleno(estilo.fondo);
		estado.font = { name: FUENTE, bold: true, color: { argb: estilo.texto } };
		if (sinEtapa)
			fila.getCell(8).font = {
				name: FUENTE,
				italic: true,
				color: { argb: C.gris },
			};
		if (f.estado === "desestimado")
			fila.getCell(2).font = { name: FUENTE, color: { argb: C.gris } };
		fila.eachCell({ includeEmpty: true }, (c) => {
			c.border = bordeFino;
		});
	}
	ws.autoFilter = { from: "A1", to: "O1" };
}

export function nombreArchivo(r: Pick<Resumen, "desde" | "hasta" | "area">) {
	const area =
		r.area === "todas" ? "todas-las-areas" : r.area.replace(/\W+/g, "-");
	return `ticketera-resumen_${r.desde}_${r.hasta}_${area}.xlsx`;
}

export async function descargarExcel(r: Resumen, d: Detalle) {
	// En el build del servidor la condición es constante y el import desaparece.
	const modulo = import.meta.env.SSR ? null : await import("exceljs");
	if (!modulo) throw new Error("El Excel solo se genera en el navegador.");
	const ExcelJS = modulo.default;

	const wb = new ExcelJS.Workbook();
	wb.creator = "Ticketera EFE";
	wb.created = new Date();

	hojaResumen(
		wb.addWorksheet("Resumen", {
			properties: { tabColor: { argb: C.marino } },
		}),
		r,
	);
	hojaPases(
		wb.addWorksheet("Pases pendientes", {
			properties: { tabColor: { argb: C.azul } },
		}),
		d,
	);
	hojaDetalle(
		wb.addWorksheet("Detalle", { properties: { tabColor: { argb: C.punto } } }),
		d,
	);

	const buffer = await wb.xlsx.writeBuffer();
	const url = URL.createObjectURL(
		new Blob([buffer], {
			type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
		}),
	);
	const enlace = document.createElement("a");
	enlace.href = url;
	enlace.download = nombreArchivo(r);
	enlace.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
	return enlace.download;
}
