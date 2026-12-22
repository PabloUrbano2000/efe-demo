// "Descargar Excel": arma el libro con el código copiado de la web original
// (original/exportar.js y original/xlsx.js) y lo descarga en el navegador.
// Solo se usa en el cliente, con import dinámico desde el botón.

import { fmt, WIDE } from "#/lib/balas";
import { crearLibros, type FuenteLibro } from "./original/exportar.js";
import { bpXlsx } from "./original/xlsx.js";

export type { FuenteLibro };

const iso = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Genera el .xlsx y lo descarga. Devuelve el mensaje que muestra el original.
export function descargarLibro(
	src: FuenteLibro,
	ctx: { filtros: string[]; archivo: string | null },
) {
	const { bpLibro } = crearLibros(
		{
			bpXlsx,
			bpFiltroTexto: () => ctx.filtros,
			bpArchivo: ctx.archivo ? { nombre: ctx.archivo } : null,
			bpFmt: fmt,
			bpWide: WIDE,
			bpIso: iso,
		},
		{ data: () => ({ status: "loading" }) },
	);
	const blob = bpLibro(src);
	const base = src.nombre
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^A-Za-z0-9]+/g, "_")
		.replace(/^_|_$/g, "");
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = `${base}_${iso(new Date())}.xlsx`;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
	const n = fmt(src.rows.length);
	return src.modo === "tareas"
		? `Excel listo: ${n} tareas.`
		: src.modo === "resumen"
			? `Excel listo: resumen de ${n} registros.`
			: `Excel listo: ${n} registros.`;
}
