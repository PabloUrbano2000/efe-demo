// Carga el Excel "balas de plata" en las tablas registros, tareas y listas.
// Uso: npm run db:importar -- <ruta.xlsx> [--revisar]
//   --revisar: solo lee el archivo y muestra qué cargaría, sin tocar la base.
// Es idempotente: lo que ya existe (por id_solicitud_equipo, id_tarea o
// lista + valor) no se toca.

import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { abrirExcel, leerLibroBalas } from "../../lib/excel-balas";
import * as schema from "../schema";

const args = process.argv.slice(2);
const revisar = args.includes("--revisar");
const ruta = args.find((a) => !a.startsWith("--"));
if (!ruta) {
	console.error("Uso: npm run db:importar -- <ruta.xlsx> [--revisar]");
	process.exit(1);
}

const libro = await abrirExcel(await readFile(ruta));
const { registros, tareas, listas, glosario, observaciones } =
	leerLibroBalas(libro);

console.log(
	`Leído: ${registros.length} registros, ${tareas.length} tareas, ${listas.length} valores de listas y ${glosario.length} estados del glosario.`,
);
if (observaciones.length) {
	console.log(`\n${observaciones.length} observaciones:`);
	for (const o of observaciones)
		console.log(`- ${o.hoja}${o.fila ? ` fila ${o.fila}` : ""}: ${o.texto}`);
}
if (revisar) process.exit(0);

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env.local o .env.");

const pool = new Pool({ connectionString: url });
const db = drizzle(pool, { schema });

// Postgres admite hasta 65.535 parámetros por consulta; se inserta por lotes.
async function enLotes<T>(filas: T[], fn: (lote: T[]) => Promise<unknown>) {
	for (let i = 0; i < filas.length; i += 500) await fn(filas.slice(i, i + 500));
}

const contar = async <T>(lote: T[], fn: (l: T[]) => Promise<unknown[]>) =>
	(await fn(lote)).length;

const nuevos = { registros: 0, tareas: 0, listas: 0, glosario: 0 };
await db.transaction(async (tx) => {
	await enLotes(listas, async (l) => {
		nuevos.listas += await contar(l, (x) =>
			tx
				.insert(schema.listas)
				.values(x)
				.onConflictDoNothing()
				.returning({ id: schema.listas.id }),
		);
	});
	await enLotes(registros, async (l) => {
		nuevos.registros += await contar(l, (x) =>
			tx
				.insert(schema.registros)
				.values(x)
				.onConflictDoNothing()
				.returning({ id: schema.registros.idSolicitudEquipo }),
		);
	});
	await enLotes(tareas, async (l) => {
		nuevos.tareas += await contar(l, (x) =>
			tx
				.insert(schema.tareas)
				.values(x)
				.onConflictDoNothing()
				.returning({ id: schema.tareas.idTarea }),
		);
	});
	if (glosario.length)
		nuevos.glosario += await contar(glosario, (x) =>
			tx
				.insert(schema.glosario)
				.values(x)
				.onConflictDoNothing()
				.returning({ id: schema.glosario.estado }),
		);
	// Queda como el archivo cargado que muestra el encabezado.
	await tx.insert(schema.cargas).values({
		archivo: basename(ruta),
		registros: registros.length,
		tareas: tareas.length,
	});
});
await pool.end();
console.log(
	`\nCargado: ${nuevos.registros} registros, ${nuevos.tareas} tareas, ${nuevos.listas} valores de listas y ${nuevos.glosario} estados del glosario nuevos (lo demás ya estaba).`,
);
