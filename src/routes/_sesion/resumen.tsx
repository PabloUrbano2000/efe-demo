import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { Marco } from "#/components/reporteria/Marco";
import { Resumen } from "#/components/reporteria/Resumen";
import { columnasVisibles, lbl } from "#/lib/balas";
import { obtenerFilasExcel, obtenerResumen } from "#/server/balas";

export const Route = createFileRoute("/_sesion/resumen")({
	validateSearch: busquedaSchema,
	search: { middlewares: [stripSearchParams(porDefecto)] },
	// El orden y las columnas visibles no cambian el resumen.
	loaderDeps: ({ search: { q, colf, fechaop } }) => ({ q, colf, fechaop }),
	loader: ({ deps }) => obtenerResumen({ data: { ...deps, ord: "" } }),
	head: () => ({
		meta: [{ title: "Resumen ejecutivo | Solicitudes – Balas de plata" }],
	}),
	component: PaginaResumen,
});

function PaginaResumen() {
	const { cols, rep: _rep, ...filtros } = Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar();
	return (
		<Marco
			pestana="resumen"
			datos={datos}
			filtros={filtros}
			actualizar={actualizar}
			fuenteExcel={async () => {
				const visibles = columnasVisibles(cols);
				return {
					modo: "resumen",
					nombre: "Resumen ejecutivo",
					rows: await obtenerFilasExcel({ data: filtros }),
					cols: visibles,
					heads: Object.fromEntries(visibles.map((k) => [k, lbl(k)])),
				};
			}}
		>
			<Resumen datos={datos} />
		</Marco>
	);
}
