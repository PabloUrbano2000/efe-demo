import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { Detalle } from "#/components/reporteria/Detalle";
import { Marco } from "#/components/reporteria/Marco";
import { COLS, columnasVisibles, lbl } from "#/lib/balas";
import { obtenerDetalle, obtenerFilasExcel } from "#/server/balas";

export const Route = createFileRoute("/_sesion/")({
	validateSearch: busquedaSchema,
	search: { middlewares: [stripSearchParams(porDefecto)] },
	// Mostrar u ocultar columnas no vuelve a pedir datos.
	loaderDeps: ({ search: { q, colf, fechaop, ord } }) => ({
		q,
		colf,
		fechaop,
		ord,
	}),
	loader: ({ deps }) => obtenerDetalle({ data: deps }),
	head: () => ({
		meta: [{ title: "Detalle de solicitudes | Solicitudes – Balas de plata" }],
	}),
	component: PaginaDetalle,
});

function PaginaDetalle() {
	const { cols, rep: _rep, ...filtros } = Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar();
	return (
		<Marco
			pestana="detalle"
			datos={datos}
			filtros={filtros}
			actualizar={actualizar}
			fuenteExcel={async () => {
				const visibles = columnasVisibles(cols);
				return {
					modo: "detalle",
					nombre: "Detalle de solicitudes",
					rows: await obtenerFilasExcel({ data: filtros }),
					cols: visibles,
					heads: Object.fromEntries(visibles.map((k) => [k, lbl(k)])),
				};
			}}
		>
			<Detalle
				datos={datos}
				filtros={filtros}
				cols={cols}
				actualizar={actualizar}
				setCols={(next) =>
					actualizar({ cols: next.length === COLS.length ? undefined : next })
				}
			/>
		</Marco>
	);
}
