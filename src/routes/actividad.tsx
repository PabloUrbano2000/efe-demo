import {
	createFileRoute,
	stripSearchParams,
	useRouterState,
} from "@tanstack/react-router";
import { useId } from "react";
import { Desplegable } from "#/components/ticketera/Desplegable";
import { Encabezado } from "#/components/ticketera/Encabezado";
import { EnlaceSolicitud } from "#/components/ticketera/EnlaceSolicitud";
import { nombreAmbito, plural } from "#/lib/periodos";
import { formatearFecha } from "#/lib/tickets";
import { cn } from "#/lib/utils";
import {
	type Actividad,
	actividadSchema,
	actividadTickets,
	type FiltrosActividad,
} from "#/server/vistas";

// /actividad?desde=2026-11-16&hasta=2026-11-22&area=BI
export const Route = createFileRoute("/actividad")({
	validateSearch: actividadSchema,
	search: { middlewares: [stripSearchParams({ area: "todas" })] },
	loaderDeps: ({ search }) => search,
	loader: ({ deps }) => actividadTickets({ data: deps }),
	head: ({ loaderData }) => ({
		meta: [
			{
				title: loaderData
					? `Actividad del ${formatearFecha(loaderData.desde)} al ${formatearFecha(loaderData.hasta)} | Ticketera EFE`
					: "Actividad | Ticketera EFE",
			},
		],
	}),
	component: PaginaActividad,
});

const formatoDia = new Intl.DateTimeFormat("es-PE", {
	weekday: "long",
	day: "numeric",
	month: "long",
	year: "numeric",
	timeZone: "UTC",
});

function nombreDia(iso: string) {
	return formatoDia.format(new Date(`${iso}T00:00:00Z`));
}

function sumarDias(iso: string, n: number) {
	const d = new Date(`${iso}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

function PaginaActividad() {
	const a = Route.useLoaderData();
	const cargando = useRouterState({ select: (s) => s.status === "pending" });
	const ambito = nombreAmbito(a.area);

	return (
		<div className="min-h-dvh">
			<header className="bg-efe-marino text-white">
				<div className="mx-auto max-w-6xl px-4 pt-5 pb-7 sm:px-6 lg:pt-7 lg:pb-9">
					<Encabezado />
					<h1 className="mt-7 text-2xl leading-tight font-semibold sm:text-3xl lg:mt-9 lg:text-4xl">
						Qué pasó
					</h1>
					<Controles actividad={a} />
				</div>
			</header>

			<main
				id="contenido"
				tabIndex={-1}
				className={cn(
					"mx-auto max-w-3xl px-4 pt-6 pb-16 outline-none transition-opacity sm:px-6",
					cargando && "opacity-60",
				)}
			>
				<p
					className="text-base leading-relaxed text-efe-marino"
					aria-live="polite"
				>
					{a.total === 0
						? `No hay novedades del ${formatearFecha(a.desde)} al ${formatearFecha(a.hasta)} en ${ambito}. Amplía las fechas o elige otra área.`
						: `Del ${formatearFecha(a.desde)} al ${formatearFecha(a.hasta)} hubo ${plural(a.total, "novedad", "novedades")} en ${plural(a.solicitudes, "solicitud", "solicitudes")} de ${ambito}.`}
					{a.recortado &&
						" Se muestran las 400 más recientes; acorta el rango para ver el resto."}
				</p>

				<div className="mt-8 space-y-9">
					{a.dias.map((d) => (
						<section key={d.fecha} aria-labelledby={`dia-${d.fecha}`}>
							<h2
								id={`dia-${d.fecha}`}
								className="mb-3 border-b border-efe-linea pb-2 text-base font-semibold text-efe-marino first-letter:uppercase"
							>
								{nombreDia(d.fecha)}
								{d.fecha === a.hoy && (
									<span className="ml-2 text-sm font-normal text-efe-tinta-suave">
										(hoy)
									</span>
								)}
							</h2>
							<ul className="space-y-4">
								{d.eventos.map((e, i) => (
									<li
										// biome-ignore lint/suspicious/noArrayIndexKey: eventos derivados de la bitácora, sin id propio
										key={i}
										className="text-sm"
									>
										<EnlaceSolicitud {...e} />
										<p className="mt-1 leading-relaxed whitespace-pre-line text-efe-marino">
											{e.texto}
										</p>
										<p className="mt-1 text-xs text-efe-tinta-suave">
											{e.areas.join(", ")}
											{e.autor && `. Anotado por ${e.autor}`}
										</p>
									</li>
								))}
							</ul>
						</section>
					))}
				</div>
			</main>
		</div>
	);
}

function Controles({ actividad: a }: { actividad: Actividad }) {
	const navigate = Route.useNavigate();
	const filtros = Route.useSearch();
	const ids = { desde: useId(), hasta: useId(), area: useId() };
	const mesActual = a.hoy.slice(0, 7);
	const [anio, mes] = mesActual.split("-").map(Number);
	const mesAnterior =
		mes === 1
			? `${anio - 1}-12`
			: `${anio}-${String(mes - 1).padStart(2, "0")}`;
	const finMesAnterior = sumarDias(`${mesActual}-01`, -1);

	const ir = (cambios: Partial<FiltrosActividad>) =>
		navigate({
			search: (prev) => ({ ...prev, ...cambios }),
			replace: true,
			resetScroll: false,
		});

	const atajos: { etiqueta: string; desde?: string; hasta?: string }[] = [
		{ etiqueta: "Últimos 7 días" },
		{ etiqueta: "Este mes", desde: `${mesActual}-01`, hasta: a.hoy },
		{
			etiqueta: "Mes anterior",
			desde: `${mesAnterior}-01`,
			hasta: finMesAnterior,
		},
	];

	const claseCampo =
		"h-10 w-full min-w-0 cursor-pointer rounded-md border-0 bg-white px-3 text-base font-medium text-efe-marino focus-visible:outline-white sm:text-sm";

	return (
		<div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
			<fieldset className="min-w-0">
				<legend className="mb-2 text-sm text-white/75">Período</legend>
				<div className="flex flex-wrap gap-2">
					{atajos.map((t) => {
						const activo =
							filtros.desde === t.desde && filtros.hasta === t.hasta;
						return (
							<button
								key={t.etiqueta}
								type="button"
								aria-pressed={activo}
								onClick={() => ir({ desde: t.desde, hasta: t.hasta })}
								className={cn(
									"h-9 cursor-pointer rounded-full px-3.5 text-sm font-medium focus-visible:outline-white",
									activo
										? "bg-white text-efe-marino"
										: "border border-white/25 text-white/85 hover:border-white/60",
								)}
							>
								{t.etiqueta}
							</button>
						);
					})}
				</div>
			</fieldset>

			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:w-[34rem]">
				<div>
					<label
						htmlFor={ids.desde}
						className="mb-1.5 block text-sm text-white/75"
					>
						Desde
					</label>
					<input
						id={ids.desde}
						type="date"
						value={a.desde}
						max={a.hoy}
						onChange={(e) =>
							e.target.value && ir({ desde: e.target.value, hasta: a.hasta })
						}
						className={claseCampo}
					/>
				</div>
				<div>
					<label
						htmlFor={ids.hasta}
						className="mb-1.5 block text-sm text-white/75"
					>
						Hasta
					</label>
					<input
						id={ids.hasta}
						type="date"
						value={a.hasta}
						max={a.hoy}
						onChange={(e) =>
							e.target.value && ir({ desde: a.desde, hasta: e.target.value })
						}
						className={claseCampo}
					/>
				</div>
				<div className="col-span-2 sm:col-span-1">
					<label
						htmlFor={ids.area}
						className="mb-1.5 block text-sm text-white/75"
					>
						Área
					</label>
					<Desplegable
						id={ids.area}
						value={a.area}
						onChange={(e) => ir({ area: e.target.value })}
						className={claseCampo}
					>
						<option value="todas">Todas las áreas</option>
						{a.areas.map((x) => (
							<option key={x} value={x}>
								{x}
							</option>
						))}
					</Desplegable>
				</div>
			</div>
		</div>
	);
}
