import {
	createFileRoute,
	Link,
	stripSearchParams,
	useRouterState,
} from "@tanstack/react-router";
import { FileSpreadsheet, LoaderCircle } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Encabezado } from "#/components/ticketera/Encabezado";
import { PuntoEstado } from "#/components/ticketera/PuntoEstado";
import {
	nombreAmbito,
	nombreMes,
	nombrePeriodo,
	textoSintesis,
} from "#/lib/periodos";
import { ETIQUETA_ETAPA, formatearFecha } from "#/lib/tickets";
import { cn } from "#/lib/utils";
import {
	type Categoria,
	detalleResumen,
	type FilaArea,
	type FilaPase,
	type FiltrosResumen,
	type Resumen,
	resumenSchema,
	resumenTickets,
} from "#/server/resumen";

// La URL describe el período y el área: /resumen?desde=2026-01&hasta=2026-06&area=BI
export const Route = createFileRoute("/resumen")({
	validateSearch: resumenSchema,
	search: { middlewares: [stripSearchParams({ area: "todas" })] },
	loaderDeps: ({ search }) => search,
	loader: ({ deps }) => resumenTickets({ data: deps }),
	head: ({ loaderData }) => ({
		meta: [
			{
				title: loaderData
					? `Resumen de ${nombrePeriodo(loaderData.desde, loaderData.hasta)}${loaderData.area !== "todas" ? `, ${loaderData.area}` : ""} | Ticketera EFE`
					: "Resumen | Ticketera EFE",
			},
		],
	}),
	component: PaginaResumen,
});

const numero = new Intl.NumberFormat("es-PE");
const COLUMNAS: { clave: Categoria; titulo: string }[] = [
	{ clave: "en-cola", titulo: ETIQUETA_ETAPA["en-cola"] },
	{ clave: "desarrollo", titulo: ETIQUETA_ETAPA.desarrollo },
	{ clave: "pruebas", titulo: ETIQUETA_ETAPA.pruebas },
	{ clave: "conformidad", titulo: ETIQUETA_ETAPA.conformidad },
	{ clave: "sin-etapa", titulo: "Etapa sin registrar" },
	{ clave: "produccion", titulo: "En producción" },
	{ clave: "no-prd", titulo: "Sin pase" },
	{ clave: "desestimado", titulo: "Desestimado" },
];
const EN_CURSO = 5;

function PaginaResumen() {
	const r = Route.useLoaderData();
	const cargando = useRouterState({ select: (s) => s.status === "pending" });
	const periodo = nombrePeriodo(r.desde, r.hasta);
	const ambito = nombreAmbito(r.area);

	return (
		<div className="min-h-dvh">
			<header className="bg-efe-marino text-white">
				<div className="mx-auto max-w-6xl px-4 pt-5 pb-7 sm:px-6 lg:pt-7 lg:pb-9">
					<Encabezado />
					<div className="mt-7 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:mt-9">
						<h1 className="text-2xl leading-tight font-semibold sm:text-3xl lg:text-4xl">
							Avance por área
						</h1>
						<DescargarExcel resumen={r} />
					</div>
					<Controles resumen={r} />
				</div>
			</header>

			<main
				id="contenido"
				tabIndex={-1}
				className={cn(
					"mx-auto max-w-6xl space-y-10 outline-none px-4 pt-6 pb-16 transition-opacity sm:px-6",
					cargando && "opacity-60",
				)}
			>
				<p
					className="max-w-[68ch] text-base leading-relaxed text-efe-marino"
					aria-live="polite"
				>
					{textoSintesis(r)}
				</p>

				<section aria-labelledby="t-areas">
					<h2
						id="t-areas"
						className="mb-1 text-lg font-semibold text-efe-marino"
					>
						Dónde está cada área
					</h2>
					<p className="mb-3 text-sm text-efe-tinta-suave">
						Solicitudes que ingresaron en el período, contadas una vez por cada
						área a la que se dirigen.
					</p>
					<TablaAreas
						resumen={r}
						caption={`Frentes por área y etapa, solicitudes ingresadas de ${periodo}, ${ambito}`}
					/>
				</section>

				<section aria-labelledby="t-meses">
					<h2
						id="t-meses"
						className="mb-1 text-lg font-semibold text-efe-marino"
					>
						Mes a mes
					</h2>
					<p className="mb-3 text-sm text-efe-tinta-suave">
						Los pases instalados se cuentan por la fecha en que se instalaron,
						sin importar cuándo ingresó la solicitud.
					</p>
					<TablaMeses
						resumen={r}
						caption={`Ingresos y pases instalados por mes, ${periodo}, ${ambito}`}
					/>
				</section>

				<div className="grid gap-10 lg:grid-cols-2">
					<section aria-labelledby="t-proximos">
						<h2
							id="t-proximos"
							className="mb-1 text-lg font-semibold text-efe-marino"
						>
							Próximos pases a producción
						</h2>
						<p className="mb-3 text-sm text-efe-tinta-suave">
							Fechas tentativas desde hoy, de cualquier período.
						</p>
						<TablaPases
							filas={r.proximos}
							caption={`Próximos pases a producción desde el ${formatearFecha(r.hoy)}, ${ambito}`}
							vacio="No hay pases programados desde hoy. Se programan desde el avance de cada área."
						/>
					</section>
					<section aria-labelledby="t-vencidos">
						<h2
							id="t-vencidos"
							className="mb-1 text-lg font-semibold text-efe-marino"
						>
							Pases con fecha vencida
						</h2>
						<p className="mb-3 text-sm text-efe-tinta-suave">
							{r.totalVencidos > r.vencidos.length
								? `Los ${r.vencidos.length} más recientes de ${numero.format(r.totalVencidos)}. Siguen en curso y su fecha tentativa ya pasó.`
								: "Siguen en curso y su fecha tentativa ya pasó."}
						</p>
						<TablaPases
							filas={r.vencidos}
							caption={`Pases con fecha tentativa anterior al ${formatearFecha(r.hoy)} que siguen en curso, ${ambito}`}
							vacio="Ningún pase en curso tiene la fecha vencida."
						/>
					</section>
				</div>

				<section aria-labelledby="t-antiguas">
					<h2
						id="t-antiguas"
						className="mb-1 text-lg font-semibold text-efe-marino"
					>
						En curso desde hace más tiempo
					</h2>
					<p className="mb-3 text-sm text-efe-tinta-suave">
						{`Las ${Math.min(10, r.totalEnCurso)} de ${numero.format(r.totalEnCurso)} áreas en curso con más días desde el ingreso, de cualquier período.`}
					</p>
					<TablaAntiguas resumen={r} ambito={ambito} />
				</section>
			</main>
		</div>
	);
}

// Pide el detalle del período al servidor y arma el Excel en el navegador.
function DescargarExcel({ resumen: r }: { resumen: Resumen }) {
	const [preparando, setPreparando] = useState(false);

	const descargar = async () => {
		setPreparando(true);
		try {
			const detalle = await detalleResumen({
				data: { desde: r.desde, hasta: r.hasta, area: r.area },
			});
			const { descargarExcel } = await import("#/lib/excel-resumen");
			const archivo = await descargarExcel(r, detalle);
			toast.success("Excel descargado", { description: archivo });
		} catch (error) {
			toast.error("No se pudo generar el Excel", {
				duration: 12000,
				description:
					error instanceof Error && error.message
						? error.message
						: "Inténtalo de nuevo en unos segundos.",
			});
		} finally {
			setPreparando(false);
		}
	};

	return (
		<button
			type="button"
			onClick={descargar}
			disabled={preparando}
			className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white pr-4 pl-3.5 text-sm font-semibold text-efe-marino hover:bg-efe-azul-claro focus-visible:outline-white disabled:cursor-wait disabled:opacity-80"
		>
			{preparando ? (
				<LoaderCircle
					aria-hidden
					className="size-4 animate-spin motion-reduce:animate-none"
				/>
			) : (
				<FileSpreadsheet aria-hidden className="size-4" />
			)}
			{preparando ? "Preparando Excel…" : "Descargar Excel"}
		</button>
	);
}

// Período y área. Cada cambio reescribe la URL, así que se puede compartir o
// pedir a un asistente que abra otra combinación.
function Controles({ resumen: r }: { resumen: Resumen }) {
	const navigate = Route.useNavigate();
	const filtros = Route.useSearch();
	const ids = { desde: useId(), hasta: useId(), area: useId() };
	const mesActual = r.hoy.slice(0, 7);
	const anio = Number(mesActual.slice(0, 4));

	const meses: string[] = [];
	for (let m = mesActual; m >= r.primerMes; m = anteriorMes(m)) meses.push(m);

	const ir = (cambios: Partial<FiltrosResumen>) =>
		navigate({
			search: (prev) => ({ ...prev, ...cambios }),
			replace: true,
			resetScroll: false,
		});

	const atajos: { etiqueta: string; desde?: string; hasta?: string }[] = [
		{ etiqueta: "Últimos 12 meses" },
		{ etiqueta: "Este año", desde: `${anio}-01`, hasta: mesActual },
		{
			etiqueta: String(anio - 1),
			desde: `${anio - 1}-01`,
			hasta: `${anio - 1}-12`,
		},
	];

	const claseSelect =
		"h-10 w-full min-w-0 cursor-pointer rounded-md border-0 bg-white px-3 text-base font-medium text-efe-marino focus-visible:outline-white sm:text-sm";

	return (
		<div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
			<fieldset className="min-w-0">
				<legend className="mb-2 text-sm text-white/75">Período</legend>
				<div className="flex flex-wrap gap-2">
					{atajos.map((a) => {
						const activo =
							filtros.desde === a.desde && filtros.hasta === a.hasta;
						return (
							<button
								key={a.etiqueta}
								type="button"
								aria-pressed={activo}
								onClick={() => ir({ desde: a.desde, hasta: a.hasta })}
								className={cn(
									"h-9 cursor-pointer rounded-full px-3.5 text-sm font-medium focus-visible:outline-white",
									activo
										? "bg-white text-efe-marino"
										: "border border-white/25 text-white/85 hover:border-white/60",
								)}
							>
								{a.etiqueta}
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
					<select
						id={ids.desde}
						value={r.desde}
						onChange={(e) => ir({ desde: e.target.value, hasta: r.hasta })}
						className={claseSelect}
					>
						{meses.map((m) => (
							<option key={m} value={m}>
								{nombreMes(m, true)}
							</option>
						))}
					</select>
				</div>
				<div>
					<label
						htmlFor={ids.hasta}
						className="mb-1.5 block text-sm text-white/75"
					>
						Hasta
					</label>
					<select
						id={ids.hasta}
						value={r.hasta}
						onChange={(e) => ir({ desde: r.desde, hasta: e.target.value })}
						className={claseSelect}
					>
						{meses.map((m) => (
							<option key={m} value={m}>
								{nombreMes(m, true)}
							</option>
						))}
					</select>
				</div>
				<div className="col-span-2 sm:col-span-1">
					<label
						htmlFor={ids.area}
						className="mb-1.5 block text-sm text-white/75"
					>
						Área
					</label>
					<select
						id={ids.area}
						value={r.area}
						onChange={(e) => ir({ area: e.target.value })}
						className={claseSelect}
					>
						<option value="todas">Todas las áreas</option>
						{r.areas.map((a) => (
							<option key={a} value={a}>
								{a}
							</option>
						))}
					</select>
				</div>
			</div>
		</div>
	);
}

function anteriorMes(mes: string) {
	const [a, m] = mes.split("-").map(Number);
	return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

const claseTabla =
	"w-full border-collapse text-sm [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2.5";
const claseMarco =
	"overflow-x-auto rounded-lg border border-efe-linea bg-white";

function Cifra({ n, fuerte }: { n: number; fuerte?: boolean }) {
	return (
		<span
			className={cn(
				n === 0 ? "text-efe-gris" : "text-efe-marino",
				fuerte && "font-semibold",
			)}
		>
			{numero.format(n)}
		</span>
	);
}

function TablaAreas({
	resumen: r,
	caption,
}: {
	resumen: Resumen;
	caption: string;
}) {
	const filas: FilaArea[] = r.porArea;
	if (filas.length === 0)
		return (
			<p className="rounded-lg border border-dashed border-efe-linea bg-white px-5 py-8 text-center text-sm text-efe-tinta-suave">
				Sin solicitudes en este período.
			</p>
		);
	return (
		<div className={claseMarco}>
			<table className={cn(claseTabla, "min-w-[52rem]")}>
				<caption className="sr-only">{caption}</caption>
				<thead>
					<tr className="text-xs font-medium text-efe-tinta-suave">
						<td className="sticky left-0 bg-white" />
						<th
							scope="colgroup"
							colSpan={EN_CURSO}
							className="bg-efe-punto/[0.08] text-left font-medium"
						>
							<span className="inline-flex items-center gap-1.5">
								<PuntoEstado estado="en-curso" className="size-2" />
								En curso
							</span>
						</th>
						<th scope="colgroup" colSpan={3} className="text-left font-medium">
							Cerrados
						</th>
						<td />
					</tr>
					<tr className="border-b border-efe-linea text-xs text-efe-tinta-suave">
						<th
							scope="col"
							className="sticky left-0 bg-white text-left whitespace-nowrap font-medium"
						>
							Área
						</th>
						{COLUMNAS.map((c, i) => (
							<th
								key={c.clave}
								scope="col"
								className={cn(
									"text-right align-bottom font-medium",
									i < EN_CURSO && "bg-efe-punto/[0.08]",
								)}
							>
								{c.titulo}
							</th>
						))}
						<th scope="col" className="text-right align-bottom font-medium">
							Total
						</th>
					</tr>
				</thead>
				<tbody className="cifras divide-y divide-efe-linea">
					{filas.map((f) => (
						<tr key={f.area}>
							<th
								scope="row"
								className="sticky left-0 bg-white text-left whitespace-nowrap font-semibold"
							>
								<Link
									to="/"
									search={{ area: f.area, estado: "en-curso" }}
									className="text-efe-azul hover:underline"
								>
									{f.area}
								</Link>
							</th>
							{COLUMNAS.map((c, i) => (
								<td
									key={c.clave}
									className={cn(
										"text-right",
										i < EN_CURSO && "bg-efe-punto/[0.08]",
									)}
								>
									<Cifra n={f.conteo[c.clave]} />
								</td>
							))}
							<td className="text-right">
								<Cifra n={f.total} fuerte />
							</td>
						</tr>
					))}
				</tbody>
				{filas.length > 1 && (
					<tfoot className="cifras border-t-2 border-efe-linea">
						<tr>
							<th
								scope="row"
								className="sticky left-0 bg-white text-left whitespace-nowrap font-semibold text-efe-marino"
							>
								Total
							</th>
							{COLUMNAS.map((c, i) => (
								<td
									key={c.clave}
									className={cn(
										"text-right",
										i < EN_CURSO && "bg-efe-punto/[0.08]",
									)}
								>
									<Cifra n={r.totales.conteo[c.clave]} fuerte />
								</td>
							))}
							<td className="text-right">
								<Cifra n={r.totales.total} fuerte />
							</td>
						</tr>
					</tfoot>
				)}
			</table>
		</div>
	);
}

function TablaMeses({
	resumen: r,
	caption,
}: {
	resumen: Resumen;
	caption: string;
}) {
	const total = r.porMes.reduce(
		(a, f) => ({
			ingresadas: a.ingresadas + f.ingresadas,
			siguenEnCurso: a.siguenEnCurso + f.siguenEnCurso,
			pasesInstalados: a.pasesInstalados + f.pasesInstalados,
		}),
		{ ingresadas: 0, siguenEnCurso: 0, pasesInstalados: 0 },
	);
	return (
		<div className={claseMarco}>
			<table className={cn(claseTabla, "min-w-[30rem]")}>
				<caption className="sr-only">{caption}</caption>
				<thead>
					<tr className="border-b border-efe-linea text-xs text-efe-tinta-suave">
						<th scope="col" className="text-left font-medium">
							Mes
						</th>
						<th scope="col" className="text-right font-medium">
							Solicitudes ingresadas
						</th>
						<th scope="col" className="text-right font-medium">
							De esas, siguen en curso
						</th>
						<th scope="col" className="text-right font-medium">
							Pases instalados
						</th>
					</tr>
				</thead>
				<tbody className="cifras divide-y divide-efe-linea">
					{[...r.porMes].reverse().map((f) => (
						<tr key={f.mes}>
							<th
								scope="row"
								className="text-left font-medium text-efe-marino first-letter:uppercase"
							>
								{nombreMes(f.mes)}
							</th>
							<td className="text-right">
								<Cifra n={f.ingresadas} />
							</td>
							<td className="text-right">
								<Cifra n={f.siguenEnCurso} />
							</td>
							<td className="text-right">
								<Cifra n={f.pasesInstalados} />
							</td>
						</tr>
					))}
				</tbody>
				{r.porMes.length > 1 && (
					<tfoot className="cifras border-t-2 border-efe-linea">
						<tr>
							<th
								scope="row"
								className="text-left font-semibold text-efe-marino"
							>
								Total
							</th>
							<td className="text-right">
								<Cifra n={total.ingresadas} fuerte />
							</td>
							<td className="text-right">
								<Cifra n={total.siguenEnCurso} fuerte />
							</td>
							<td className="text-right">
								<Cifra n={total.pasesInstalados} fuerte />
							</td>
						</tr>
					</tfoot>
				)}
			</table>
		</div>
	);
}

function EnlaceSolicitud({
	ticketId,
	codigo,
	nombre,
	area,
}: {
	ticketId: string;
	codigo: string;
	nombre: string;
	area: string;
}) {
	return (
		<Link
			to="/"
			search={{ q: codigo, sol: ticketId, frente: area }}
			className="group block"
		>
			<span className="cifras font-semibold text-efe-azul group-hover:underline">
				{codigo}
			</span>{" "}
			<span className="text-efe-marino">{nombre}</span>
		</Link>
	);
}

function TablaPases({
	filas,
	caption,
	vacio,
}: {
	filas: FilaPase[];
	caption: string;
	vacio: string;
}) {
	if (filas.length === 0)
		return (
			<p className="rounded-lg border border-dashed border-efe-linea bg-white px-5 py-8 text-center text-sm text-efe-tinta-suave">
				{vacio}
			</p>
		);
	return (
		<div className={claseMarco}>
			<table className={cn(claseTabla, "min-w-[30rem]")}>
				<caption className="sr-only">{caption}</caption>
				<thead>
					<tr className="border-b border-efe-linea text-xs text-efe-tinta-suave">
						<th scope="col" className="text-left font-medium">
							Fecha tentativa
						</th>
						<th scope="col" className="text-left font-medium">
							Solicitud
						</th>
						<th scope="col" className="text-left font-medium">
							Área
						</th>
						<th scope="col" className="text-right font-medium">
							Reprogramado
						</th>
					</tr>
				</thead>
				<tbody className="divide-y divide-efe-linea align-top">
					{filas.map((f, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: un frente puede tener varios pases sin id propio
						<tr key={i}>
							<td className="cifras whitespace-nowrap text-efe-marino">
								{formatearFecha(f.fecha)}
							</td>
							<td>
								<EnlaceSolicitud {...f} />
								{f.pase && (
									<span className="block text-xs text-efe-tinta-suave">
										{f.pase}
									</span>
								)}
							</td>
							<td className="whitespace-nowrap text-efe-marino">{f.area}</td>
							<td className="cifras text-right">
								{f.reprogramaciones === 0 ? (
									<span className="text-efe-gris">No</span>
								) : (
									<span className="font-semibold text-efe-marino">
										{f.reprogramaciones === 1
											? "1 vez"
											: `${f.reprogramaciones} veces`}
									</span>
								)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}

function TablaAntiguas({
	resumen: r,
	ambito,
}: {
	resumen: Resumen;
	ambito: string;
}) {
	if (r.antiguas.length === 0)
		return (
			<p className="rounded-lg border border-dashed border-efe-linea bg-white px-5 py-8 text-center text-sm text-efe-tinta-suave">
				No hay áreas en curso.
			</p>
		);
	return (
		<div className={claseMarco}>
			<table className={cn(claseTabla, "min-w-[40rem]")}>
				<caption className="sr-only">
					{`Áreas en curso con más días desde el ingreso, ${ambito}`}
				</caption>
				<thead>
					<tr className="border-b border-efe-linea text-xs text-efe-tinta-suave">
						<th scope="col" className="text-right font-medium">
							Días
						</th>
						<th scope="col" className="text-left font-medium">
							Solicitud
						</th>
						<th scope="col" className="text-left font-medium">
							Área
						</th>
						<th scope="col" className="text-left font-medium">
							Etapa
						</th>
						<th scope="col" className="text-left font-medium">
							Ingreso
						</th>
					</tr>
				</thead>
				<tbody className="divide-y divide-efe-linea align-top">
					{r.antiguas.map((f) => (
						<tr key={`${f.ticketId}/${f.area}`}>
							<td className="cifras text-right font-semibold whitespace-nowrap text-efe-marino">
								{numero.format(f.dias)}
							</td>
							<td>
								<EnlaceSolicitud {...f} />
							</td>
							<td className="whitespace-nowrap text-efe-marino">{f.area}</td>
							<td
								className={cn(
									"whitespace-nowrap",
									f.etapa ? "text-efe-marino" : "text-efe-tinta-suave italic",
								)}
							>
								{f.etapa ? ETIQUETA_ETAPA[f.etapa] : "Sin registrar"}
							</td>
							<td className="cifras whitespace-nowrap text-efe-tinta-suave">
								{formatearFecha(f.fechaIngreso)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
