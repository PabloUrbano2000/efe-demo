import { createFileRoute, stripSearchParams } from "@tanstack/react-router";
import type { z } from "zod";
import {
	busquedaSchema,
	porDefecto,
	useActualizar,
} from "#/components/reporteria/busqueda";
import { Marco } from "#/components/reporteria/Marco";
import { PanelTareas, Tareas } from "#/components/reporteria/Tareas";
import {
	filtroTextoTareas,
	TS_COLS,
	TS_LBL,
	tareasPorDefecto,
	tareasSchema,
} from "#/lib/balas";
import { obtenerTareas } from "#/server/balas";

// Los filtros de solicitudes siguen en la URL (se conservan al volver a las
// otras pestañas), pero aquí solo se aplican los de tareas (t*).
const schema = busquedaSchema.extend(tareasSchema.shape);
type BusquedaTareas = z.infer<typeof schema>;

export const Route = createFileRoute("/_sesion/tareas")({
	validateSearch: schema,
	search: {
		middlewares: [stripSearchParams({ ...porDefecto, ...tareasPorDefecto })],
	},
	loaderDeps: ({ search: { tv, tq, tf, tfa, tfb, tsin, tord } }) => ({
		tv,
		tq,
		tf,
		tfa,
		tfb,
		tsin,
		tord,
	}),
	loader: ({ deps }) => obtenerTareas({ data: deps }),
	head: () => ({
		meta: [{ title: "Tareas Solicitudes | Solicitudes – Balas de plata" }],
	}),
	component: PaginaTareas,
});

function PaginaTareas() {
	const { q, colf, fechaop, ord, tv, tq, tf, tfa, tfb, tsin, tord } =
		Route.useSearch();
	const datos = Route.useLoaderData();
	const actualizar = useActualizar<BusquedaTareas>();
	const f = { tv, tq, tf, tfa, tfb, tsin, tord };
	return (
		<Marco
			pestana="tareas"
			datos={datos}
			filtros={{ q, colf, fechaop, ord }}
			actualizar={actualizar}
			fuenteExcel={async () => ({
				modo: "tareas",
				nombre: "Tareas Solicitudes",
				rows: datos.filas,
				cols: datos.total ? [...TS_COLS] : [],
				heads: TS_LBL,
				filtros: filtroTextoTareas(f),
			})}
			lateral={{
				etiqueta: "Filtros de tareas",
				contenido: <PanelTareas datos={datos} f={f} actualizar={actualizar} />,
			}}
		>
			<Tareas datos={datos} f={f} actualizar={actualizar} />
		</Marco>
	);
}
