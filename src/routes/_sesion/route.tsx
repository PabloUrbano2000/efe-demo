import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { obtenerSesion } from "#/server/sesion";

// Todas las pestañas y las pantallas de cuenta exigen una sesión. El usuario
// queda en los datos de esta ruta (rol para mostrar u ocultar lo de admin);
// cada función del servidor vuelve a comprobar la sesión por su cuenta.
export const Route = createFileRoute("/_sesion")({
	loader: async ({ location }) => {
		const usuario = await obtenerSesion();
		if (!usuario)
			throw redirect({ to: "/login", search: { volver: location.href } });
		return { usuario };
	},
	// No se vuelve a pedir en cada cambio de filtro.
	staleTime: 5 * 60_000,
	component: Outlet,
});
