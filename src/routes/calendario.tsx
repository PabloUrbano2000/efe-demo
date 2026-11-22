import {
	createFileRoute,
	Link,
	stripSearchParams,
	useRouterState,
} from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId } from "react";
import { Encabezado } from "#/components/ticketera/Encabezado";
import { nombreAmbito, nombreMes, plural } from "#/lib/periodos";
import { formatearFecha } from "#/lib/tickets";
import { cn } from "#/lib/utils";
import {
	type Calendario,
	calendarioPases,
	calendarioSchema,
	type EventoPase,
	type TipoPase,
} from "#/server/vistas";

// /calendario?mes=2026-12&area=BI
export const Route = createFileRoute("/calendario")({
	validateSearch: calendarioSchema,
	search: { middlewares: [stripSearchParams({ area: "todas" })] },
	loaderDeps: ({ search }) => search,
	loader: ({ deps }) => calendarioPases({ data: deps }),
	head: ({ loaderData }) => ({
		meta: [
			{
				title: loaderData
					? `Pases de ${nombreMes(loaderData.mes)} | Ticketera EFE`
					: "Calendario de pases | Ticketera EFE",
			},
		],
	}),
	component: PaginaCalendario,
});

const DIAS_SEMANA = [
	["lun", "lunes"],
	["mar", "martes"],
	["mié", "miércoles"],
	["jue", "jueves"],
	["vie", "viernes"],
	["sáb", "sábado"],
	["dom", "domingo"],
] as const;

const ETIQUETA_TIPO: Record<TipoPase, string> = {
	instalado: "instalado",
	tentativo: "programado",
	vencido: "vencido",
};

// Mismo lenguaje de puntos que el resto: azul instalado, amarillo en curso.
const PUNTO_TIPO: Record<TipoPase, string> = {
	instalado: "bg-efe-azul",
	tentativo: "bg-efe-punto shadow-[inset_0_0_0_1px_rgba(0,40,73,0.28)]",
	vencido: "border-2 border-destructive bg-white",
};

const formatoDia = new Intl.DateTimeFormat("es-PE", {
	weekday: "long",
	day: "numeric",
	month: "long",
	timeZone: "UTC",
});

function moverMes(mes: string, n: number) {
	const [a, m] = mes.split("-").map(Number);
	const total = a * 12 + (m - 1) + n;
	return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

// Semanas del mes (lunes a domingo); null para los días de otros meses.
function semanas(mes: string): (string | null)[][] {
	const primero = new Date(`${mes}-01T00:00:00Z`);
	const desfase = (primero.getUTCDay() + 6) % 7;
	const [a, m] = mes.split("-").map(Number);
	const diasMes = new Date(Date.UTC(a, m, 0)).getUTCDate();
	const celdas: (string | null)[] = [
		...Array(desfase).fill(null),
		...Array.from(
			{ length: diasMes },
			(_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`,
		),
	];
	while (celdas.length % 7) celdas.push(null);
	return Array.from({ length: celdas.length / 7 }, (_, i) =>
		celdas.slice(i * 7, i * 7 + 7),
	);
}

function partes(c: Calendario) {
	const t = c.totales;
	return [
		t.instalado && plural(t.instalado, "pase instalado", "pases instalados"),
		t.tentativo && plural(t.tentativo, "programado", "programados"),
		t.vencido && plural(t.vencido, "vencido", "vencidos"),
	].filter((x): x is string => Boolean(x));
}

function enumerar(xs: string[]) {
	return xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs.at(-1)}` : xs[0];
}

function PaginaCalendario() {
	const c = Route.useLoaderData();
	const cargando = useRouterState({ select: (s) => s.status === "pending" });
	const porDia = new Map<string, EventoPase[]>();
	for (const e of c.eventos)
		porDia.set(e.fecha, [...(porDia.get(e.fecha) ?? []), e]);

	return (
		<div className="min-h-dvh">
			<header className="bg-efe-marino text-white">
				<div className="mx-auto max-w-6xl px-4 pt-5 pb-7 sm:px-6 lg:pt-7 lg:pb-9">
					<Encabezado />
					<Controles calendario={c} />
				</div>
			</header>

			<main
				id="contenido"
				tabIndex={-1}
				className={cn(
					"mx-auto max-w-6xl px-4 pt-6 pb-16 outline-none transition-opacity sm:px-6",
					cargando && "opacity-60",
				)}
			>
				<div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
					<p className="max-w-[68ch] text-efe-marino" aria-live="polite">
						{c.eventos.length === 0
							? `No hay pases en ${nombreMes(c.mes)} para ${nombreAmbito(c.area)}.`
							: `En ${nombreMes(c.mes)}, ${nombreAmbito(c.area)}: ${enumerar(partes(c))}.`}
					</p>
					<ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-efe-tinta-suave">
						{(Object.keys(ETIQUETA_TIPO) as TipoPase[]).map((t) => (
							<li key={t} className="inline-flex items-center gap-1.5">
								<span
									aria-hidden
									className={cn("size-2.5 rounded-full", PUNTO_TIPO[t])}
								/>
								<span className="first-letter:uppercase">
									{ETIQUETA_TIPO[t]}
								</span>
							</li>
						))}
					</ul>
				</div>

				<Grilla calendario={c} porDia={porDia} />
				<Agenda calendario={c} porDia={porDia} />
			</main>
		</div>
	);
}

function Controles({ calendario: c }: { calendario: Calendario }) {
	const navigate = Route.useNavigate();
	const idArea = useId();
	const actual = c.hoy.slice(0, 7);
	const claseFlecha =
		"grid size-10 place-items-center rounded-full border border-white/25 text-white hover:border-white/60 focus-visible:outline-white";

	return (
		<div className="mt-7 flex flex-col gap-4 lg:mt-9 lg:flex-row lg:items-end lg:justify-between">
			<div>
				<p className="text-sm text-white/75">Pases a producción</p>
				<div className="mt-1 flex items-center gap-3">
					<h1 className="text-2xl leading-tight font-semibold first-letter:uppercase sm:text-3xl lg:text-4xl">
						{nombreMes(c.mes)}
					</h1>
				</div>
			</div>
			<div className="flex flex-wrap items-end gap-3">
				<nav aria-label="Cambiar de mes" className="flex items-center gap-2">
					<Link
						to="."
						search={(prev) => ({ ...prev, mes: moverMes(c.mes, -1) })}
						className={claseFlecha}
					>
						<ChevronLeft aria-hidden className="size-5" />
						<span className="sr-only">
							Mes anterior, {nombreMes(moverMes(c.mes, -1))}
						</span>
					</Link>
					<Link
						to="."
						search={(prev) => ({ ...prev, mes: undefined })}
						aria-current={c.mes === actual ? "date" : undefined}
						className={cn(
							"inline-flex h-10 items-center rounded-full border px-4 text-sm font-medium focus-visible:outline-white",
							c.mes === actual
								? "border-white bg-white text-efe-marino"
								: "border-white/25 text-white hover:border-white/60",
						)}
					>
						Este mes
					</Link>
					<Link
						to="."
						search={(prev) => ({ ...prev, mes: moverMes(c.mes, 1) })}
						className={claseFlecha}
					>
						<ChevronRight aria-hidden className="size-5" />
						<span className="sr-only">
							Mes siguiente, {nombreMes(moverMes(c.mes, 1))}
						</span>
					</Link>
				</nav>
				<div className="min-w-44 flex-1">
					<label
						htmlFor={idArea}
						className="mb-1.5 block text-sm text-white/75"
					>
						Área
					</label>
					<select
						id={idArea}
						value={c.area}
						onChange={(e) =>
							navigate({
								search: (prev) => ({ ...prev, area: e.target.value }),
								replace: true,
								resetScroll: false,
							})
						}
						className="h-10 w-full cursor-pointer rounded-md border-0 bg-white px-3 text-base font-medium text-efe-marino focus-visible:outline-white sm:text-sm"
					>
						<option value="todas">Todas las áreas</option>
						{c.areas.map((x) => (
							<option key={x} value={x}>
								{x}
							</option>
						))}
					</select>
				</div>
			</div>
		</div>
	);
}

function Pase({ e, compacto }: { e: EventoPase; compacto?: boolean }) {
	return (
		<Link
			to="/solicitud/$id"
			params={{ id: e.ticketId }}
			title={`${e.codigo} ${e.nombre}`}
			className="group flex items-start gap-1.5 rounded-sm py-0.5 text-left"
		>
			<span
				aria-hidden
				className={cn("mt-1 size-2 shrink-0 rounded-full", PUNTO_TIPO[e.tipo])}
			/>
			<span className="min-w-0">
				<span className="cifras font-semibold text-efe-azul group-hover:underline">
					{e.codigo}
				</span>{" "}
				<span className="text-efe-marino">{e.area}</span>
				{!compacto && <span className="block text-efe-marino">{e.nombre}</span>}
				<span
					className={cn(
						compacto ? "sr-only" : "block text-xs",
						e.tipo === "vencido" ? "text-destructive" : "text-efe-tinta-suave",
					)}
				>
					{compacto && `, ${e.nombre}, `}
					{ETIQUETA_TIPO[e.tipo]}
					{e.pase && `, ${e.pase}`}
					{e.reprogramaciones > 0 &&
						`, reprogramado ${e.reprogramaciones === 1 ? "1 vez" : `${e.reprogramaciones} veces`}`}
				</span>
				{compacto && e.tipo === "vencido" && (
					<span aria-hidden className="ml-1 text-xs text-destructive">
						vencido
					</span>
				)}
			</span>
		</Link>
	);
}

const VISIBLES = 4;

function Grilla({
	calendario: c,
	porDia,
}: {
	calendario: Calendario;
	porDia: Map<string, EventoPase[]>;
}) {
	return (
		<div className="mt-5 hidden overflow-hidden rounded-lg border border-efe-linea bg-white md:block">
			<table className="w-full table-fixed border-collapse text-xs">
				<caption className="sr-only">
					{`Pases a producción de ${nombreMes(c.mes)}, ${nombreAmbito(c.area)}`}
				</caption>
				<thead>
					<tr className="border-b border-efe-linea">
						{DIAS_SEMANA.map(([corto, largo]) => (
							<th
								key={corto}
								scope="col"
								abbr={largo}
								className="px-2 py-2 text-left font-medium text-efe-tinta-suave"
							>
								{corto}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{semanas(c.mes).map((semana) => (
						<tr
							key={semana.find(Boolean)}
							className="border-b border-efe-linea last:border-0"
						>
							{semana.map((dia, i) => {
								if (!dia)
									return (
										<td
											// biome-ignore lint/suspicious/noArrayIndexKey: celdas vacías fuera del mes
											key={i}
											className="bg-efe-niebla/60"
										/>
									);
								const eventos = porDia.get(dia) ?? [];
								const esHoy = dia === c.hoy;
								return (
									<td
										key={dia}
										className="h-28 border-l border-efe-linea px-2 py-1.5 align-top first:border-l-0"
									>
										<div className="mb-1 flex items-center justify-between gap-1">
											<span
												className={cn(
													"cifras grid size-6 place-items-center rounded-full text-xs",
													esHoy
														? "bg-efe-marino font-semibold text-white"
														: "text-efe-marino",
												)}
											>
												{Number(dia.slice(8))}
												{esHoy && <span className="sr-only"> (hoy)</span>}
											</span>
											{eventos.length > 1 && (
												<span className="text-efe-tinta-suave">
													{eventos.length} pases
												</span>
											)}
										</div>
										<ul className="space-y-0.5">
											{eventos.slice(0, VISIBLES).map((e, j) => (
												// biome-ignore lint/suspicious/noArrayIndexKey: un frente puede tener varios pases el mismo día
												<li key={j}>
													<Pase e={e} compacto />
												</li>
											))}
										</ul>
										{eventos.length > VISIBLES && (
											<details className="mt-0.5">
												<summary className="cursor-pointer text-efe-azul hover:underline">
													y {eventos.length - VISIBLES} más
												</summary>
												<ul className="space-y-0.5">
													{eventos.slice(VISIBLES).map((e, j) => (
														// biome-ignore lint/suspicious/noArrayIndexKey: un frente puede tener varios pases el mismo día
														<li key={j}>
															<Pase e={e} compacto />
														</li>
													))}
												</ul>
											</details>
										)}
									</td>
								);
							})}
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

// En móvil: solo los días con pases, como agenda.
function Agenda({
	calendario: c,
	porDia,
}: {
	calendario: Calendario;
	porDia: Map<string, EventoPase[]>;
}) {
	if (porDia.size === 0)
		return (
			<p className="mt-5 rounded-lg border border-dashed border-efe-linea bg-white px-5 py-8 text-center text-sm text-efe-tinta-suave md:hidden">
				Sin pases este mes. Prueba con el mes anterior o con otra área.
			</p>
		);
	return (
		<div className="mt-5 space-y-6 md:hidden">
			{[...porDia].map(([dia, eventos]) => (
				<section key={dia} aria-labelledby={`agenda-${dia}`}>
					<h2
						id={`agenda-${dia}`}
						className="mb-2 border-b border-efe-linea pb-1.5 text-sm font-semibold text-efe-marino first-letter:uppercase"
					>
						{formatoDia.format(new Date(`${dia}T00:00:00Z`))}
						{dia === c.hoy && (
							<span className="ml-1.5 font-normal text-efe-tinta-suave">
								(hoy)
							</span>
						)}
					</h2>
					<ul className="space-y-3 text-sm">
						{eventos.map((e, j) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: un frente puede tener varios pases el mismo día
							<li key={j}>
								<Pase e={e} />
							</li>
						))}
					</ul>
				</section>
			))}
			<p className="text-xs text-efe-tinta-suave">
				Fechas en hora de Lima. Hoy es {formatearFecha(c.hoy)}.
			</p>
		</div>
	);
}
