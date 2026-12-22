import { createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";

import reporteriaCss from "../styles/reporteria.css?url";
import reporteriaAppCss from "../styles/reporteria-app.css?url";
import reporteriaGlosarioCss from "../styles/reporteria-glosario.css?url";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ name: "theme-color", content: "#002849" },
			{ title: "Solicitudes – Balas de plata | Efectibank" },
		],
		links: [
			{ rel: "stylesheet", href: appCss },
			{ rel: "stylesheet", href: reporteriaCss },
			{ rel: "stylesheet", href: reporteriaGlosarioCss },
			{ rel: "stylesheet", href: reporteriaAppCss },
		],
	}),
	shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="es">
			<head>
				<HeadContent />
			</head>
			<body>
				<a href="#contenido" className="saltar">
					Saltar al contenido
				</a>
				{children}
				<Scripts />
			</body>
		</html>
	);
}
