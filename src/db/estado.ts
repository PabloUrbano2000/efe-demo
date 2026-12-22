// Muestra qué hay en la base (solo lee): tablas con su cantidad de filas,
// tipos enum y migraciones aplicadas. Sirve para revisar una base antes de
// migrarla o cargarle el Excel.
// Uso: npm run db:estado   (o contra un stage: npm run db:stage -- production db:estado)

import { config } from "dotenv";
import { Client } from "pg";

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env.local o .env.");

const c = new Client({ connectionString: url });
await c.connect();
try {
	const { rows: tablas } = await c.query<{ s: string; t: string }>(
		`select table_schema s, table_name t from information_schema.tables
		 where table_schema not in ('pg_catalog', 'information_schema') and table_type = 'BASE TABLE'
		 order by 1, 2`,
	);
	if (!tablas.length) console.log("La base está vacía: no tiene tablas.");
	for (const { s, t } of tablas) {
		const { rows } = await c.query<{ n: number }>(
			`select count(*)::int n from "${s}"."${t}"`,
		);
		console.log(`${`${s}.${t}`.padEnd(34)} ${rows[0].n} filas`);
	}
	const { rows: enums } = await c.query<{ e: string }>(
		`select n.nspname || '.' || t.typname e from pg_type t
		 join pg_namespace n on n.oid = t.typnamespace where t.typtype = 'e'`,
	);
	if (enums.length)
		console.log(`\nTipos enum: ${enums.map((x) => x.e).join(", ")}`);
	const hay = tablas.some(
		(x) => x.s === "drizzle" && x.t === "__drizzle_migrations",
	);
	if (hay) {
		const { rows } = await c.query<{ creada: string }>(
			`select to_char(to_timestamp(created_at / 1000), 'YYYY-MM-DD HH24:MI') creada
			 from drizzle.__drizzle_migrations order by id`,
		);
		console.log(
			`\nMigraciones aplicadas: ${rows.length} (${rows.map((r) => r.creada).join(", ")})`,
		);
	} else console.log("\nSin migraciones de Drizzle aplicadas.");
} finally {
	await c.end();
}
