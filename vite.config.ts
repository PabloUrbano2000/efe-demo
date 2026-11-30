import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
	// En desarrollo el worker local no lee .env.local, así que se le pasa la
	// conexión a Neon como variable. Solo con `vite dev`: en el build quedaría
	// escrita en el wrangler.json que se despliega (allí la pone Hyperdrive).
	const { DATABASE_URL } = loadEnv(mode, process.cwd(), "DATABASE_URL");
	const varsDev =
		command === "serve" && DATABASE_URL ? { DATABASE_URL } : undefined;

	return {
		resolve: { tsconfigPaths: true },
		plugins: [
			tailwindcss(),
			tanstackStart(),
			viteReact(),
			cloudflare({
				viteEnvironment: { name: "ssr" },
				// Lo genera SST (`sst dev` / `sst deploy`); no hay wrangler.jsonc.
				configPath: process.env.SST_WRANGLER_PATH,
				config: varsDev ? { vars: varsDev } : undefined,
			}),
		],
	};
});
