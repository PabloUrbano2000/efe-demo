// Tipos de exportar.js copiado de la web original.

export type FuenteLibro = {
	// "detalle" (Detalle y Constructor), "resumen" o "tareas".
	modo: "detalle" | "resumen" | "tareas";
	nombre: string;
	rows: Record<string, string>[];
	cols: string[];
	heads: Record<string, string>;
	// Solo en "tareas": los filtros de la pestaña, ya en texto.
	filtros?: string[];
};

export type EntornoOriginal = {
	bpXlsx: unknown;
	bpFiltroTexto: () => string[];
	bpArchivo: { nombre: string } | null;
	bpFmt: (n: number) => string;
	bpWide: Set<string>;
	bpIso: (d: Date) => string;
};

export declare function crearLibros(
	window: EntornoOriginal,
	dash: { data: (k: string) => { status: string; data?: unknown } },
): { bpLibro: (src: FuenteLibro) => Blob };
