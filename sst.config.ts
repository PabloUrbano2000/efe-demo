/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
	app(input) {
		return {
			name: "efe-ticketera",
			removal: input?.stage === "production" ? "retain" : "remove",
			protect: ["production"].includes(input?.stage),
			home: "cloudflare",
		};
	},
	async run() {
		// Cadena de conexión de Neon (la "directa", sin -pooler: Hyperdrive ya
		// hace el pool). Se define por stage con `npx sst secret set`.
		const databaseUrl = new sst.Secret("DatabaseUrl");

		const database = new sst.cloudflare.Hyperdrive("Database", {
			caching: false,
			connectionLimit: 5,
			origin: databaseUrl.value.apply((valor) => {
				const url = new URL(valor);
				if (url.protocol !== "postgres:" && url.protocol !== "postgresql:")
					throw new Error("DatabaseUrl debe ser una URL de PostgreSQL.");
				return {
					database: decodeURIComponent(url.pathname.slice(1)),
					host: url.hostname,
					password: decodeURIComponent(url.password),
					port: url.port ? Number(url.port) : 5432,
					scheme: "postgres" as const,
					user: decodeURIComponent(url.username),
				};
			}),
		});

		new sst.cloudflare.TanStackStart("Ticketera", {
			path: ".",
			link: [database],
			transform: {
				server: {
					compatibility: { date: "2026-08-04", flags: ["nodejs_compat"] },
				},
			},
		});
	},
});
