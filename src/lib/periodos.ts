// Formato de meses y períodos compartido por la página de resumen y el Excel.

const numero = new Intl.NumberFormat("es-PE");
const formatoMes = new Intl.DateTimeFormat("es-PE", {
	month: "long",
	year: "numeric",
	timeZone: "UTC",
});
const formatoMesCorto = new Intl.DateTimeFormat("es-PE", {
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});

export function nombreMes(mes: string, corto = false) {
	return (corto ? formatoMesCorto : formatoMes).format(
		new Date(`${mes}-01T00:00:00Z`),
	);
}

export function nombrePeriodo(desde: string, hasta: string) {
	return desde === hasta
		? nombreMes(desde)
		: `${nombreMes(desde)} a ${nombreMes(hasta)}`;
}

export function nombreAmbito(area: string, proyecto = "todos") {
	const base = area === "todas" ? "todas las áreas" : `el área ${area}`;
	if (proyecto === "todos") return base;
	return proyecto === "ninguno"
		? `${base}, sin proyecto`
		: `${base}, proyecto ${proyecto}`;
}

export function nombreProyecto(proyecto: string) {
	if (proyecto === "todos") return "Todos los proyectos";
	return proyecto === "ninguno" ? "Sin proyecto" : proyecto;
}

export function plural(n: number, uno: string, varios: string) {
	return `${numero.format(n)} ${n === 1 ? uno : varios}`;
}

type DatosSintesis = {
	desde: string;
	hasta: string;
	area: string;
	proyecto: string;
	solicitudes: number;
	totales: {
		total: number;
		enCurso: number;
		conteo: Record<
			"sin-etapa" | "produccion" | "no-prd" | "desestimado",
			number
		>;
	};
};

// La frase que abre el resumen; la leen el gerente, el Excel y un asistente.
export function textoSintesis(r: DatosSintesis) {
	const periodo = nombrePeriodo(r.desde, r.hasta);
	const ambito = nombreAmbito(r.area, r.proyecto);
	const t = r.totales;
	if (r.solicitudes === 0)
		return `No ingresaron solicitudes de ${periodo} en ${ambito}. Amplía el período o cambia el área o el proyecto.`;
	return (
		`De ${periodo} ingresaron ${plural(r.solicitudes, "solicitud", "solicitudes")} en ${ambito}, ` +
		`que suman ${plural(t.total, "frente", "frentes")} de área. ` +
		`${plural(t.enCurso, "sigue", "siguen")} en curso (${numero.format(t.conteo["sin-etapa"])} sin etapa registrada), ` +
		`${numero.format(t.conteo.produccion)} llegaron a producción, ` +
		`${numero.format(t.conteo["no-prd"])} se cerraron sin pase y ` +
		`${numero.format(t.conteo.desestimado)} se desestimaron.`
	);
}
