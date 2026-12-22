import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import {
	Constructor,
	useGuardados,
	verReporte,
} from "#/components/reporteria/Constructor";
import { Marco } from "#/components/reporteria/Marco";
import { obtenerDetalle, obtenerFilasExcel } from "#/server/balas";

export const Route = createFileRoute("/_sesion/constructor")({
	validateSearch: busquedaSchema,
	search: { middlewares: [stripSearchParams(porDefecto)] },
	// El reporte elegido y las columnas visibles no cambian las filas.
	loaderDeps: ({ search: { q, colf, fechaop, ord } }) => ({
		q,
		colf,
		fechaop,
		ord,
	}),
	loader: ({ deps }) => obtenerDetalle({ data: deps }),
	head: () => ({
		meta: [{ title: "Constructor de Reportes | Solicitudes – Balas de plata" }],
	}),
	component: PaginaConstructor,
});

function PaginaConstructor() {
	const { cols, rep, ...filtros } = Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar();
	const guardados = useGuardados();
	return (
		<Marco
			pestana="constructor"
			datos={datos}
			filtros={filtros}
			actualizar={actualizar}
			fuenteExcel={async () => {
				const { reporte, verCols, titulo } = verReporte(
					rep,
					guardados.lista,
					cols,
				);
				return {
					modo: "detalle",
					nombre: reporte.t,
					rows: await obtenerFilasExcel({ data: filtros }),
					cols: verCols,
					heads: Object.fromEntries(verCols.map((k) => [k, titulo(k)])),
				};
			}}
		>
			<Constructor
				datos={datos}
				filtros={filtros}
				cols={cols}
				rep={rep}
				actualizar={actualizar}
				guardados={guardados}
			/>
		</Marco>
	);
}
