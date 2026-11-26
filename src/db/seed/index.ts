// Carga inicial: catálogo de solicitantes y el histórico del CSV.
// Uso: npm run db:seed (lee DATABASE_URL de .env.local o .env).
// Es idempotente: lo que ya existe (por nombre o por clave) no se toca.

import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../schema";
import { ticketsDesdeCsv } from "./csv";
import { SOLICITANTES } from "./solicitantes";

config({ path: [".env.local", ".env"], quiet: true });

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env.local o .env.");

const pool = new Pool({ connectionString: url });
const db = drizzle(pool, { schema });
const { solicitantes, solicitudes, frentes, novedades } = schema;

// Postgres admite hasta 65.535 parámetros por consulta; se inserta por lotes.
async function enLotes<T>(filas: T[], fn: (lote: T[]) => Promise<unknown>) {
	for (let i = 0; i < filas.length; i += 500) await fn(filas.slice(i, i + 500));
}

const csv = readFileSync(
	new URL("../../../ticketera-demo.csv", import.meta.url),
	"utf8",
);
const tickets = ticketsDesdeCsv(csv);

await db.transaction(async (tx) => {
	// 1. Solicitantes: el catálogo más cualquiera que aparezca en el histórico.
	const nombres = [
		...new Set([...SOLICITANTES, ...tickets.map((t) => t.usuario)]),
	].filter(Boolean);
	await tx
		.insert(solicitantes)
		.values(nombres.map((nombre) => ({ nombre })))
		.onConflictDoNothing();
	const idSolicitante = new Map(
		(await tx.select().from(solicitantes)).map((s) => [s.nombre, s.id]),
	);

	// 2. Solicitudes que aún no están.
	const existentes = new Set(
		(await tx.select({ clave: solicitudes.clave }).from(solicitudes)).map(
			(s) => s.clave,
		),
	);
	const nuevas = tickets.filter((t) => !existentes.has(t.id));
	if (nuevas.length === 0) {
		console.log("No hay solicitudes nuevas que cargar.");
		return;
	}

	const idSolicitud = new Map<string, number>();
	await enLotes(nuevas, async (lote) => {
		const filas = await tx
			.insert(solicitudes)
			.values(
				lote.map((t) => ({
					clave: t.id,
					codigo: t.codigo,
					nombre: t.nombre,
					fechaIngreso: t.fechaIngreso,
					proyecto: t.proyecto,
					solicitanteId: idSolicitante.get(t.usuario) as number,
					nota: t.nota,
				})),
			)
			.returning({ id: solicitudes.id, clave: solicitudes.clave });
		for (const f of filas) idSolicitud.set(f.clave, f.id);
	});

	// 3. Frentes, y con su id, la bitácora.
	const frentesNuevos = nuevas.flatMap((t) =>
		t.frentes.map((fr) => ({ ticket: t, fr })),
	);
	const idFrente = new Map<string, number>();
	await enLotes(frentesNuevos, async (lote) => {
		const filas = await tx
			.insert(frentes)
			.values(
				lote.map(({ ticket, fr }) => ({
					solicitudId: idSolicitud.get(ticket.id) as number,
					area: fr.area,
					estado: fr.estado,
					etapa: fr.etapa,
					nota: fr.nota?.texto ?? "",
				})),
			)
			.returning({
				id: frentes.id,
				solicitudId: frentes.solicitudId,
				area: frentes.area,
			});
		for (const f of filas) idFrente.set(`${f.solicitudId}/${f.area}`, f.id);
	});
	const frenteDe = (ticket: (typeof nuevas)[number], area: string) =>
		idFrente.get(`${idSolicitud.get(ticket.id)}/${area}`) as number;

	const filasNovedades = frentesNuevos.flatMap(({ ticket, fr }) =>
		fr.novedades.map((n) => ({ frenteId: frenteDe(ticket, fr.area), ...n })),
	);
	await enLotes(filasNovedades, (lote) => tx.insert(novedades).values(lote));

	console.log(
		`Cargadas ${nuevas.length} solicitudes, ${frentesNuevos.length} frentes ` +
			`y ${filasNovedades.length} novedades.`,
	);
});

await pool.end();
