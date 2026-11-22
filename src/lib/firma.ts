import { useEffect, useState } from "react";

// Nombre con el que se firman los cambios. No hay sesión todavía, así que
// se recuerda en este navegador.
const CLAVE = "ticketera:autor";

export function leerAutor() {
	try {
		return localStorage.getItem(CLAVE) ?? "";
	} catch {
		return "";
	}
}

export function guardarAutor(valor: string) {
	try {
		localStorage.setItem(CLAVE, valor.trim());
	} catch {
		// Sin almacenamiento (modo privado): se pide el nombre en cada visita.
	}
}

export function useFirma() {
	const [autor, setAutor] = useState("");
	// Se lee después de montar para no desalinear el HTML del servidor.
	useEffect(() => setAutor(leerAutor()), []);
	return [autor, setAutor] as const;
}
