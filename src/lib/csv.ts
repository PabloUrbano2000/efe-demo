// Lectura de CSV exportados desde Excel. La usan la carga inicial (seed) y la
// carga de solicitudes desde la app.

// Parser CSV que respeta comillas y saltos de línea dentro de campos.
export function parsearCsv(texto: string, separador = ";"): string[][] {
	const filas: string[][] = [];
	let fila: string[] = [];
	let campo = "";
	let entreComillas = false;
	const t = texto.replace(/^﻿/, "");

	for (let i = 0; i < t.length; i++) {
		const c = t[i];
		if (entreComillas) {
			if (c === '"') {
				if (t[i + 1] === '"') {
					campo += '"';
					i++;
				} else entreComillas = false;
			} else campo += c;
		} else if (c === '"' && campo === "") entreComillas = true;
		else if (c === separador) {
			fila.push(campo);
			campo = "";
		} else if (c === "\n" || c === "\r") {
			if (c === "\r" && t[i + 1] === "\n") i++;
			fila.push(campo);
			filas.push(fila);
			fila = [];
			campo = "";
		} else campo += c;
	}
	if (campo !== "" || fila.length) {
		fila.push(campo);
		filas.push(fila);
	}
	return filas;
}

// Excel en español separa con ";"; si la cabecera no tiene ninguno, con ",".
export function detectarSeparador(texto: string) {
	const cabecera = texto.replace(/^﻿/, "").split(/\r?\n/, 1)[0] ?? "";
	return cabecera.includes(";") || !cabecera.includes(",") ? ";" : ",";
}

// "7/11/2023" (d/m/aaaa, como lo guarda Excel) o "2023-11-07" → "2023-11-07".
// Devuelve null si no es una fecha válida.
export function fechaIso(valor: string): string | null {
	const v = valor.trim();
	const dma = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
	const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
	const [a, m, d] = dma
		? [dma[3], dma[2], dma[1]]
		: iso
			? [iso[1], iso[2], iso[3]]
			: [];
	if (!a || !m || !d) return null;
	const fecha = `${a}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
	const comprobada = new Date(`${fecha}T00:00:00Z`);
	return !Number.isNaN(comprobada.getTime()) &&
		comprobada.toISOString().slice(0, 10) === fecha
		? fecha
		: null;
}

// Para comparar textos escritos a mano: sin tildes, mayúsculas ni espacios de más.
export function normalizarTexto(valor: string) {
	return valor
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();
}
