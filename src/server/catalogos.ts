import { createServerFn } from "@tanstack/react-start";
import { asc, eq } from "drizzle-orm";
import { conDb, type Database } from "#/db";
import { solicitantes } from "#/db/schema";
import { claveSolicitante } from "#/lib/tickets";

// Catálogo de solicitantes activos, en orden alfabético.
export function obtenerSolicitantes(db: Database) {
	return db
		.select({ id: solicitantes.id, nombre: solicitantes.nombre })
		.from(solicitantes)
		.where(eq(solicitantes.activo, true))
		.orderBy(asc(solicitantes.nombre));
}

// Devuelve el solicitante tal como está en el catálogo, o null si no existe.
export async function buscarSolicitante(db: Database, nombre: string) {
	const clave = claveSolicitante(nombre);
	const lista = await obtenerSolicitantes(db);
	return lista.find((s) => claveSolicitante(s.nombre) === clave) ?? null;
}

export const listarSolicitantes = createServerFn({ method: "GET" }).handler(
	async () =>
		conDb(async (db) => (await obtenerSolicitantes(db)).map((s) => s.nombre)),
);
