import {
	createFileRoute,
	stripSearchParams,
	useRouter,
	useRouterState,
} from "@tanstack/react-router";
import { LoaderCircle } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Desplegable } from "#/components/ticketera/Desplegable";
import { Encabezado } from "#/components/ticketera/Encabezado";
import { EnlaceSolicitud } from "#/components/ticketera/EnlaceSolicitud";
import { guardarAutor, useFirma } from "#/lib/firma";
import { plural } from "#/lib/periodos";
import { type Destino, ETIQUETA_ETAPA, formatearFecha } from "#/lib/tickets";
import { cn } from "#/lib/utils";
import { gestionarFrente } from "#/server/tickets";
import {
	depuracionPendiente,
	depuracionSchema,
	type FilaDepuracion,
} from "#/server/vistas";

const POR_PAGINA = 30;

// /depurar?area=BI&n=60
export const Route = createFileRoute("/depurar")({
	validateSearch: depuracionSchema,
	search: {
		middlewares: [stripSearchParams({ area: "todas", n: POR_PAGINA })],
	},
	loaderDeps: ({ search }) => search,
	loader: ({ deps }) => depuracionPendiente({ data: deps }),
	head: () => ({
		meta: [{ title: "Depuración del histórico | Ticketera EFE" }],
	}),
	component: PaginaDepuracion,
});

const OPCIONES: { valor: Destino; etiqueta: string }[] = [
	{ valor: "en-cola", etiqueta: `Sigue: ${ETIQUETA_ETAPA["en-cola"]}` },
	{ valor: "desarrollo", etiqueta: `Sigue: ${ETIQUETA_ETAPA.desarrollo}` },
	{ valor: "pruebas", etiqueta: `Sigue: ${ETIQUETA_ETAPA.pruebas}` },
	{ valor: "terminado", etiqueta: `Sigue: ${ETIQUETA_ETAPA.terminado}` },
	{ valor: "produccion", etiqueta: "Ya está en producción" },
	{ valor: "no-prd", etiqueta: "Se atendió sin pase" },
	{ valor: "desestimado", etiqueta: "Se desestimó" },
];

const numero = new Intl.NumberFormat("es-PE");

function PaginaDepuracion() {
	const d = Route.useLoaderData();
	const navigate = Route.useNavigate();
	const cargando = useRouterState({ select: (s) => s.status === "pending" });
	const [autor, setAutor] = useFirma();
	const [errorAutor, setErrorAutor] = useState(false);
	const inputAutor = useRef<HTMLInputElement>(null);
	const lista = useRef<HTMLOListElement>(null);
	const idAutor = useId();
	const totalGeneral = d.porArea.reduce((n, a) => n + a.n, 0);

	const pedirFirma = () => {
		setErrorAutor(true);
		inputAutor.current?.focus();
	};

	// Tras resolver una fila, el foco pasa a la que ocupa su lugar. Se aplica
	// cuando llegan las filas nuevas: antes, la fila resuelta aún está montada.
	const focoPendiente = useRef<number | null>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: debe correr cada vez que cambian las filas
	useEffect(() => {
		const indice = focoPendiente.current;
		if (indice === null) return;
		focoPendiente.current = null;
		const selects =
			lista.current?.querySelectorAll<HTMLSelectElement>("select") ?? [];
		(
			selects[indice] ??
			selects[selects.length - 1] ??
			inputAutor.current
		)?.focus();
	}, [d.filas]);

	return (
		<div className="min-h-dvh">
			<header className="bg-efe-marino text-white">
				<div className="mx-auto max-w-6xl px-4 pt-5 pb-7 sm:px-6 lg:pt-7 lg:pb-9">
					<Encabezado />
					<h1 className="mt-7 text-2xl leading-tight font-semibold sm:text-3xl lg:mt-9 lg:text-4xl">
						Depuración del histórico
					</h1>
					<p className="mt-2 max-w-[62ch] text-white/80">
						Áreas que figuran en curso, pero el registro anterior no dice en qué
						etapa van. Decide qué pasó con cada una; el cambio queda firmado.
					</p>
					<fieldset className="mt-5">
						<legend className="sr-only">Área</legend>
						<div className="flex flex-wrap gap-2">
							{[{ area: "todas", n: totalGeneral }, ...d.porArea].map((a) => {
								const activa = d.area === a.area;
								return (
									<button
										key={a.area}
										type="button"
										aria-pressed={activa}
										onClick={() =>
											navigate({
												search: { area: a.area, n: POR_PAGINA },
												replace: true,
											})
										}
										className={cn(
											"inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm font-medium focus-visible:outline-white",
											activa
												? "bg-white text-efe-marino"
												: "border border-white/25 text-white/85 hover:border-white/60",
										)}
									>
										{a.area === "todas" ? "Todas" : a.area}
										<span
											className={cn(
												"cifras text-xs",
												activa ? "text-efe-tinta-suave" : "text-white/70",
											)}
										>
											{numero.format(a.n)}
										</span>
									</button>
								);
							})}
						</div>
					</fieldset>
				</div>
			</header>

			<main
				id="contenido"
				tabIndex={-1}
				className="mx-auto max-w-6xl px-4 pt-6 pb-16 outline-none sm:px-6"
			>
				<div className="grid gap-4 lg:grid-cols-[1fr_20rem] lg:items-end">
					<p className="text-efe-marino" aria-live="polite">
						{d.total === 0
							? "No quedan áreas sin etapa aquí. El resumen ya refleja dónde está cada una."
							: `${d.area === "todas" ? "Quedan" : `En ${d.area} quedan`} ${plural(d.total, "área por revisar", "áreas por revisar")}, de la más antigua a la más reciente.`}
					</p>
					<div>
						<label
							htmlFor={idAutor}
							className="mb-1.5 block text-sm font-medium text-efe-marino"
						>
							Firmas como
						</label>
						<input
							ref={inputAutor}
							id={idAutor}
							value={autor}
							onChange={(e) => {
								setAutor(e.target.value);
								if (e.target.value.trim().length >= 2) setErrorAutor(false);
							}}
							placeholder="Tu nombre, p. ej. Rosa H."
							autoComplete="name"
							aria-invalid={errorAutor}
							aria-describedby={`${idAutor}-ayuda`}
							className="h-11 w-full rounded-md border border-efe-linea bg-white px-3 text-base text-efe-marino placeholder:text-efe-gris aria-invalid:border-destructive md:text-sm"
						/>
						<p
							id={`${idAutor}-ayuda`}
							className={cn(
								"mt-1 text-sm",
								errorAutor ? "text-destructive" : "text-efe-tinta-suave",
							)}
						>
							{errorAutor
								? "Escribe tu nombre para firmar los cambios."
								: "Para saber quién hizo cada cambio."}
						</p>
					</div>
				</div>

				{d.filas.length > 0 && (
					<ol
						ref={lista}
						aria-label="Áreas por revisar"
						className={cn(
							"mt-6 divide-y divide-efe-linea overflow-hidden rounded-lg border border-efe-linea bg-white transition-opacity",
							cargando && "opacity-60",
						)}
					>
						{d.filas.map((f, i) => (
							<FilaRevision
								key={`${f.ticketId}/${f.area}`}
								fila={f}
								autor={autor}
								onSinFirma={pedirFirma}
								onResuelta={() => {
									focoPendiente.current = i;
								}}
							/>
						))}
					</ol>
				)}

				{d.filas.length < d.total && (
					<div className="mt-6 flex flex-col items-center gap-2">
						<button
							type="button"
							disabled={cargando}
							onClick={() =>
								navigate({
									search: (prev) => ({ ...prev, n: prev.n + POR_PAGINA }),
									replace: true,
									resetScroll: false,
								})
							}
							className="h-11 cursor-pointer rounded-full bg-efe-azul px-6 text-sm font-semibold text-white hover:bg-efe-azul-hondo disabled:opacity-60"
						>
							Mostrar {POR_PAGINA} más
						</button>
						<span className="cifras text-xs text-efe-tinta-suave">
							Ves {numero.format(d.filas.length)} de {numero.format(d.total)}
						</span>
					</div>
				)}
			</main>
		</div>
	);
}

function FilaRevision({
	fila: f,
	autor,
	onSinFirma,
	onResuelta,
}: {
	fila: FilaDepuracion;
	autor: string;
	onSinFirma: () => void;
	onResuelta: () => void;
}) {
	const router = useRouter();
	const [destino, setDestino] = useState<Destino | "">("");
	const [error, setError] = useState(false);
	const [guardando, setGuardando] = useState(false);
	const id = useId();

	const guardar = async (e: React.FormEvent) => {
		e.preventDefault();
		if (guardando) return;
		if (!destino) {
			setError(true);
			return;
		}
		if (autor.trim().length < 2) {
			onSinFirma();
			return;
		}
		setGuardando(true);
		try {
			const { mensaje } = await gestionarFrente({
				data: {
					id: f.ticketId,
					area: f.area,
					autor,
					accion: {
						tipo: "etapa",
						destino,
						comentario: "Registrado al depurar el histórico.",
					},
				},
			});
			guardarAutor(autor);
			toast.success(`${f.codigo}, ${mensaje}`, {
				description:
					destino === "desestimado" || destino === "no-prd"
						? "Si fue un error, puedes reabrirla desde su ficha."
						: undefined,
			});
			onResuelta();
			await router.invalidate();
		} catch (err) {
			toast.error("No se guardó el cambio", {
				description:
					err instanceof Error && err.message
						? err.message
						: "Inténtalo de nuevo.",
				duration: 12000,
			});
			setGuardando(false);
		}
	};

	return (
		<li className="grid gap-3 p-4 sm:px-5 lg:grid-cols-[5.5rem_minmax(0,1fr)_22rem] lg:items-start lg:gap-5">
			<p className="cifras text-sm text-efe-tinta-suave lg:text-right">
				<span className="text-lg font-semibold text-efe-marino lg:block">
					{f.dias === null ? "—" : numero.format(f.dias)}
				</span>{" "}
				{f.dias === null ? "sin fecha" : "días"}
			</p>
			<div className="min-w-0 text-sm">
				<EnlaceSolicitud {...f} />
				<p className="mt-1 text-efe-tinta-suave">
					<span className="font-medium text-efe-marino">{f.area}</span>, ingresó
					el {formatearFecha(f.fechaIngreso)}, pedida por {f.usuario}
				</p>
				{f.pista && (
					<p className="mt-1.5 line-clamp-2 text-efe-marino" title={f.pista}>
						“{f.pista}”
					</p>
				)}
			</div>
			<form onSubmit={guardar} noValidate className="flex flex-col gap-1.5">
				<div className="flex gap-2">
					<label htmlFor={id} className="sr-only">
						Qué pasó con {f.area} en la solicitud {f.codigo}
					</label>
					<Desplegable
						id={id}
						value={destino}
						onChange={(e) => {
							setDestino(e.target.value as Destino | "");
							setError(false);
						}}
						aria-invalid={error}
						aria-describedby={error ? `${id}-error` : undefined}
						contenedor="flex-1"
						className="h-10 rounded-md border border-efe-linea bg-white px-2.5 text-base text-efe-marino aria-invalid:border-destructive sm:text-sm"
					>
						<option value="">¿Qué pasó?</option>
						{OPCIONES.map((o) => (
							<option key={o.valor} value={o.valor}>
								{o.etiqueta}
							</option>
						))}
					</Desplegable>
					<button
						type="submit"
						// aria-disabled y no disabled: el botón conserva el foco mientras guarda.
						aria-disabled={guardando}
						className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-efe-azul px-4 text-sm font-semibold text-white hover:bg-efe-azul-hondo aria-disabled:cursor-wait aria-disabled:opacity-70"
					>
						{guardando && (
							<LoaderCircle
								aria-hidden
								className="size-4 animate-spin motion-reduce:animate-none"
							/>
						)}
						Guardar
					</button>
				</div>
				{error && (
					<p id={`${id}-error`} className="text-sm text-destructive">
						Elige qué pasó con esta área.
					</p>
				)}
			</form>
		</li>
	);
}
