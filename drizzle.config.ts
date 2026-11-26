import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// Para drizzle-kit (generate/migrate/studio). Lee la conexión de Neon de
// .env.local y, si no está, de .env.
config({ path: [".env.local", ".env"], quiet: true });

const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env.local o .env.");

export default defineConfig({
	dialect: "postgresql",
	schema: "./src/db/schema.ts",
	out: "./src/db/migrations",
	// Nombres como 20261125154500_inicial.sql: ordenan por fecha y no chocan
	// entre ramas como los correlativos 0000, 0001...
	migrations: { prefix: "timestamp" },
	dbCredentials: { url },
	strict: true,
	verbose: true,
});
