import { Resource } from "sst";
import { z } from "zod";

// Variables del servidor. En desarrollo salen de .env.local; desplegado, de los
// recursos que SST enlaza al worker (Hyperdrive `Database`, ver sst.config.ts).
const envSchema = z.object({
	DATABASE_URL: z.url(),
});

function leerRecursos() {
	if (!import.meta || import.meta.env?.DEV) return process.env;
	return {
		DATABASE_URL: Resource.Database.connectionString,
	} satisfies z.infer<typeof envSchema>;
}

const { data, error } = envSchema.safeParse(leerRecursos());

if (error)
	throw new Error(
		`Variables de entorno inválidas:\n${error.issues
			.map((i) => `  - ${i.path.join(".")}: ${i.message}`)
			.join("\n")}`,
	);

export default data as z.infer<typeof envSchema>;
