import { drizzle } from "drizzle-orm/node-postgres";
import { Client } from "pg";
import env from "#/env";
import * as schema from "./schema";

// En Workers una conexión no puede compartirse entre peticiones, así que cada
// uso abre la suya y la cierra al terminar. Hyperdrive mantiene el pool real
// hacia Neon, por lo que abrir conexiones aquí es barato.
async function conectar() {
	const client = new Client({ connectionString: env.DATABASE_URL });
	await client.connect();
	return { db: drizzle(client, { schema }), client };
}

export type Database = Awaited<ReturnType<typeof conectar>>["db"];
export type Transaccion = Parameters<Parameters<Database["transaction"]>[0]>[0];

export async function conDb<T>(fn: (db: Database) => Promise<T>) {
	const { db, client } = await conectar();
	try {
		return await fn(db);
	} finally {
		await client.end();
	}
}
