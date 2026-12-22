import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import { z } from "zod";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { Glosario } from "#/components/reporteria/Glosario";
import { Marco } from "#/components/reporteria/Marco";
import { tareasPorDefecto, tareasSchema, textoUrl } from "#/lib/balas";
import { obtenerGlosario } from "#/server/balas";

// Además de los filtros comunes (para conservarlos al cambiar de pestaña), la
// búsqueda del glosario (gq) y el estado a resaltar al llegar (gsel).
const schema = busquedaSchema.extend(tareasSchema.shape).extend({
	gq: textoUrl(z.string().max(100)).default("").catch(""),
	gsel: textoUrl(z.string().max(100)).optional().catch(undefined),
});
export type BusquedaGlosario = z.infer<typeof schema>;

export const Route = createFileRoute("/_sesion/glosario")({
	validateSearch: schema,
	search: {
		middlewares: [
			stripSearchParams({ ...porDefecto, ...tareasPorDefecto, gq: "" }),
		],
	},
	// Los filtros del panel no se aplican aquí: el número es el de hoy en toda la hoja.
	loader: () => obtenerGlosario(),
	head: () => ({
		meta: [{ title: "Glosario de estados | Solicitudes – Balas de plata" }],
	}),
	component: PaginaGlosario,
});

function PaginaGlosario() {
	const { q, colf, fechaop, ord, gq, gsel } = Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar<BusquedaGlosario>();
	return (
		<Marco
			pestana="glosario"
			datos={datos}
			filtros={{ q, colf, fechaop, ord }}
			actualizar={actualizar}
			sinPanel
		>
			<Glosario
				estados={datos.estados}
				gq={gq}
				gsel={gsel}
				actualizar={actualizar}
			/>
		</Marco>
	);
}
