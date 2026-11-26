import {
	createFileRoute,
	stripSearchParams,
	useRouterState,
} from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { z } from "zod";
import { Desplegable } from "#/components/ticketera/Desplegable";
import { Encabezado } from "#/components/ticketera/Encabezado";
import { FilaTicket } from "#/components/ticketera/FilaTicket";
import { CrearRegistro } from "#/components/ticketera/FormularioSolicitud";
import { GestionarFrente } from "#/components/ticketera/GestionarFrente";
import { PuntoEstado } from "#/components/ticketera/PuntoEstado";
import {
	ESTADOS,
	type Estado,
	ETIQUETA_ESTADO,
	SIN_PROYECTO,
} from "#/lib/tickets";
import { cn } from "#/lib/utils";
import {
	buscarTickets,
	type Filtros,
	filtrosSchema,
	obtenerTicket,
	POR_PAGINA,
} from "#/server/tickets";

const porDefecto: Filtros = {
	q: "",
	estado: "todos",
	area: "todas",
	proyecto: "todos",
	ver: 50,
	pagina: 1,
};

// Además de los filtros, la URL dice qué frente se está gestionando:
// ?sol=31773-ab12c&frente=BI abre el panel de esa área.
const busquedaSchema = filtrosSchema.extend({
	sol: z.string().optional().catch(undefined),
	frente: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/")({
	validateSearch: busquedaSchema,
	search: { middlewares: [stripSearchParams(porDefecto)] },
	// Cambiar de área dentro del panel no vuelve a pedir datos.
	loaderDeps: ({ search: { frente: _frente, ...deps } }) => deps,
	loader: async ({ deps: { sol, ...filtros } }) => {
		const [resultado, gestion] = await Promise.all([
			buscarTickets({ data: filtros }),
			sol ? obtenerTicket({ data: { id: sol } }) : null,
		]);
		return { ...resultado, gestion };
	},
	component: Ticketera,
});

const numero = new Intl.NumberFormat("es-PE");

function Ticketera() {
	const filtros = Route.useSearch();
	const resultado = Route.useLoaderData();
	const navigate = Route.useNavigate();
	const cargando = useRouterState({ select: (s) => s.status === "pending" });

	// Cambiar un filtro vuelve a la primera página y conserva cuántos se ven.
	const actualizar = (cambios: Partial<Filtros>) =>
		navigate({
			search: (prev) => ({ ...prev, pagina: 1, ...cambios }),
			replace: true,
			resetScroll: false,
		});

	const lista = useRef<HTMLElement>(null);
	const irAPagina = (pagina: number) => {
		navigate({
			search: (prev) => ({ ...prev, pagina }),
			replace: true,
			resetScroll: false,
		});
		// Lleva al inicio de la lista, no al de la página.
		lista.current?.scrollIntoView({ block: "start", behavior: "smooth" });
	};

	const hayFiltros =
		filtros.q !== "" ||
		filtros.estado !== "todos" ||
		filtros.area !== "todas" ||
		filtros.proyecto !== "todos";

	return (
		<div className="min-h-dvh">
			<header className="bg-efe-marino text-white">
				<div className="mx-auto max-w-6xl px-4 pt-5 pb-7 sm:px-6 lg:pt-7 lg:pb-10">
					<Encabezado
						accion={
							<CrearRegistro
								onVer={(codigo) =>
									actualizar({ ...porDefecto, ver: filtros.ver, q: codigo })
								}
							/>
						}
					/>
					<Buscador valor={filtros.q} onBuscar={(q) => actualizar({ q })} />
				</div>
			</header>

			<div className="sticky top-0 z-10 border-b border-efe-linea bg-efe-niebla/95 backdrop-blur">
				{/* Estados en una fila y filtros en otra: juntos no caben ni en escritorio. */}
				<div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:px-6">
					<FiltroEstado
						actual={filtros.estado}
						conteo={resultado.conteo}
						onCambiar={(estado) => actualizar({ estado })}
					/>
					<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
						<FiltroArea
							actual={filtros.area}
							areas={resultado.areas}
							onCambiar={(area) => actualizar({ area })}
						/>
						<FiltroProyecto
							actual={filtros.proyecto}
							proyectos={resultado.proyectos}
							onCambiar={(proyecto) => actualizar({ proyecto })}
						/>
					</div>
				</div>
			</div>

			<main
				ref={lista}
				id="contenido"
				tabIndex={-1}
				className="mx-auto max-w-6xl px-4 pt-4 pb-16 outline-none sm:px-6"
			>
				<p
					className="cifras mb-3 text-sm text-efe-tinta-suave"
					aria-live="polite"
				>
					{resultado.total === 1
						? "1 requerimiento"
						: `${numero.format(resultado.total)} requerimientos`}
					{resultado.total > 1 && ", del más reciente al más antiguo"}
				</p>

				{resultado.total === 0 ? (
					<SinResultados
						consulta={filtros.q}
						onLimpiar={
							hayFiltros
								? () => actualizar({ ...porDefecto, ver: filtros.ver })
								: undefined
						}
					/>
				) : (
					<section
						aria-labelledby="titulo-lista"
						className={cn(
							"overflow-hidden rounded-lg border border-efe-linea bg-white transition-opacity",
							cargando && "opacity-60",
						)}
					>
						<h2 id="titulo-lista" className="sr-only">
							Requerimientos
						</h2>
						<div
							aria-hidden
							className="fila-ticket hidden border-b border-efe-linea px-5 py-2.5 text-xs font-medium text-efe-tinta-suave lg:grid"
						>
							<span className="c-cod">Código</span>
							<span className="c-nom">Requerimiento</span>
							<span className="c-are">Áreas y estado</span>
							<span className="c-usu">Solicitante</span>
							<span className="c-fec">Ingreso</span>
						</div>
						<ul className="divide-y divide-efe-linea">
							{resultado.tickets.map((t) => (
								<FilaTicket key={t.id} ticket={t} />
							))}
						</ul>
					</section>
				)}

				{resultado.total > POR_PAGINA[0] && (
					<Paginacion
						total={resultado.total}
						pagina={resultado.pagina}
						ver={filtros.ver}
						deshabilitado={cargando}
						onPagina={irAPagina}
						onVer={(ver) => actualizar({ ver })}
					/>
				)}
			</main>

			<GestionarFrente
				ticket={resultado.gestion}
				area={filtros.frente}
				abierto={Boolean(filtros.sol)}
				onCambiarArea={(frente) =>
					navigate({
						search: (prev) => ({ ...prev, frente }),
						replace: true,
						resetScroll: false,
					})
				}
				onCerrar={() =>
					navigate({
						search: (prev) => ({ ...prev, sol: undefined, frente: undefined }),
						replace: true,
						resetScroll: false,
					})
				}
			/>
		</div>
	);
}

function Buscador({
	valor,
	onBuscar,
}: {
	valor: string;
	onBuscar: (q: string) => void;
}) {
	const [texto, setTexto] = useState(valor);
	const id = useId();
	const input = useRef<HTMLInputElement>(null);
	const ultimo = useRef(valor);

	// Sincroniza si la URL cambia desde fuera (p. ej. "Limpiar filtros").
	useEffect(() => {
		if (valor !== ultimo.current) {
			ultimo.current = valor;
			setTexto(valor);
		}
	}, [valor]);

	useEffect(() => {
		const limpio = texto.trim();
		if (limpio === ultimo.current) return;
		const t = setTimeout(() => {
			ultimo.current = limpio;
			onBuscar(limpio);
		}, 250);
		return () => clearTimeout(t);
	}, [texto, onBuscar]);

	return (
		<search className="mt-7 block lg:mt-9">
			{/* El titular de la página es también la etiqueta del buscador. */}
			<h1 className="mb-3 text-2xl leading-tight font-semibold sm:text-3xl lg:text-4xl">
				<label htmlFor={id}>Busca un requerimiento</label>
			</h1>
			<div className="relative">
				<Search
					aria-hidden
					className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-efe-tinta-suave"
				/>
				<input
					ref={input}
					id={id}
					type="search"
					value={texto}
					onChange={(e) => setTexto(e.target.value)}
					placeholder="Código, nombre o solicitante"
					autoComplete="off"
					className="h-14 w-full rounded-lg border-0 bg-white pr-12 pl-12 text-base text-efe-marino shadow-[0_0_0_0_var(--efe-punto)] transition-shadow outline-none placeholder:text-efe-gris focus:shadow-[0_0_0_4px_var(--efe-punto)] motion-reduce:transition-none [&::-webkit-search-cancel-button]:appearance-none"
				/>
				{texto && (
					<button
						type="button"
						onClick={() => {
							setTexto("");
							input.current?.focus();
						}}
						className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-efe-tinta-suave hover:bg-efe-niebla hover:text-efe-marino"
					>
						<X className="size-5" aria-hidden />
						<span className="sr-only">Borrar búsqueda</span>
					</button>
				)}
			</div>
		</search>
	);
}

function FiltroEstado({
	actual,
	conteo,
	onCambiar,
}: {
	actual: Filtros["estado"];
	conteo: Record<Estado | "todos", number>;
	onCambiar: (estado: Filtros["estado"]) => void;
}) {
	const opciones: Filtros["estado"][] = ["todos", ...ESTADOS];
	return (
		<fieldset className="-mx-4 min-w-0 sm:-mx-6 lg:mx-0">
			<legend className="sr-only">Estado</legend>
			<div className="sin-scrollbar flex gap-2 overflow-x-auto px-4 sm:px-6 lg:px-0">
				{opciones.map((e) => {
					const activo = actual === e;
					return (
						<button
							key={e}
							type="button"
							aria-pressed={activo}
							onClick={() => onCambiar(e)}
							className={cn(
								"inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap",
								activo
									? "border-efe-marino bg-efe-marino text-white"
									: "border-efe-linea bg-white text-efe-marino hover:border-efe-gris",
							)}
						>
							{e !== "todos" && <PuntoEstado estado={e} className="size-2" />}
							{e === "todos" ? "Todos" : ETIQUETA_ESTADO[e]}
							<span
								className={cn(
									"cifras text-xs",
									activo ? "text-white/70" : "text-efe-tinta-suave",
								)}
							>
								{numero.format(conteo[e])}
							</span>
						</button>
					);
				})}
			</div>
		</fieldset>
	);
}

function FiltroArea({
	actual,
	areas,
	onCambiar,
}: {
	actual: string;
	areas: string[];
	onCambiar: (area: string) => void;
}) {
	const id = useId();
	return (
		<div className="flex items-center gap-2">
			<label
				htmlFor={id}
				className="w-16 shrink-0 whitespace-nowrap text-sm text-efe-tinta-suave sm:w-auto"
			>
				Área
			</label>
			<Desplegable
				id={id}
				value={actual}
				onChange={(e) => onCambiar(e.target.value)}
				contenedor="flex-1 lg:flex-none"
				className="h-9 rounded-full border border-efe-linea bg-white px-3.5 text-base font-medium text-efe-marino sm:text-sm"
			>
				<option value="todas">Todas las áreas</option>
				{areas.map((a) => (
					<option key={a} value={a}>
						{a}
					</option>
				))}
			</Desplegable>
		</div>
	);
}

function FiltroProyecto({
	actual,
	proyectos,
	onCambiar,
}: {
	actual: string;
	proyectos: string[];
	onCambiar: (proyecto: string) => void;
}) {
	const id = useId();
	return (
		<div className="flex items-center gap-2">
			<label
				htmlFor={id}
				className="w-16 shrink-0 whitespace-nowrap text-sm text-efe-tinta-suave sm:w-auto"
			>
				Proyecto
			</label>
			<Desplegable
				id={id}
				value={actual}
				onChange={(e) => onCambiar(e.target.value)}
				contenedor="flex-1 lg:flex-none"
				className="h-9 rounded-full border border-efe-linea bg-white px-3.5 text-base font-medium text-efe-marino sm:text-sm"
			>
				<option value="todos">Todos los proyectos</option>
				<option value={SIN_PROYECTO}>Sin proyecto</option>
				{proyectos.map((p) => (
					<option key={p} value={p}>
						{p}
					</option>
				))}
			</Desplegable>
		</div>
	);
}

function SinResultados({
	consulta,
	onLimpiar,
}: {
	consulta: string;
	onLimpiar?: () => void;
}) {
	return (
		<div className="rounded-lg border border-dashed border-efe-linea bg-white px-6 py-12 text-center">
			<p className="font-semibold text-efe-marino">
				{consulta
					? `Ningún requerimiento coincide con “${consulta}”.`
					: "Ningún requerimiento coincide con estos filtros."}
			</p>
			<p className="mt-1 text-sm text-efe-tinta-suave">
				Prueba con el código del ticket o con menos palabras.
			</p>
			{onLimpiar && (
				<button
					type="button"
					onClick={onLimpiar}
					className="mt-5 h-10 cursor-pointer rounded-full border border-efe-azul px-5 text-sm font-semibold text-efe-azul hover:bg-efe-azul-claro hover:text-efe-azul-hondo"
				>
					Limpiar búsqueda y filtros
				</button>
			)}
		</div>
	);
}

// Pie de la lista: cuántos ver por página y navegación entre páginas.
function Paginacion({
	total,
	pagina,
	ver,
	deshabilitado,
	onPagina,
	onVer,
}: {
	total: number;
	pagina: number;
	ver: number;
	deshabilitado: boolean;
	onPagina: (pagina: number) => void;
	onVer: (ver: number) => void;
}) {
	const id = useId();
	const paginas = Math.max(1, Math.ceil(total / ver));
	const desde = (pagina - 1) * ver + 1;
	const hasta = Math.min(pagina * ver, total);
	const claseBoton =
		"inline-flex h-9 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border border-efe-linea bg-white px-3.5 text-sm font-medium text-efe-marino hover:border-efe-azul hover:text-efe-azul disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-efe-linea disabled:hover:text-efe-marino";

	return (
		<nav
			aria-label="Paginación"
			className="mt-4 flex flex-col items-center gap-3 sm:flex-row sm:justify-between"
		>
			<div className="flex items-center gap-2">
				<label
					htmlFor={id}
					className="whitespace-nowrap text-sm text-efe-tinta-suave"
				>
					Ver
				</label>
				<Desplegable
					id={id}
					value={ver}
					onChange={(e) => onVer(Number(e.target.value))}
					className="h-9 rounded-full border border-efe-linea bg-white px-3.5 text-base font-medium text-efe-marino sm:text-sm"
				>
					{POR_PAGINA.map((n) => (
						<option key={n} value={n}>
							{n}
						</option>
					))}
				</Desplegable>
				<span className="whitespace-nowrap text-sm text-efe-tinta-suave">
					por página
				</span>
			</div>

			<div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
				<span
					className="cifras w-full text-center text-sm whitespace-nowrap text-efe-tinta-suave sm:w-auto"
					aria-live="polite"
				>
					{numero.format(desde)}–{numero.format(hasta)} de{" "}
					{numero.format(total)}
				</span>
				<button
					type="button"
					onClick={() => onPagina(pagina - 1)}
					disabled={deshabilitado || pagina <= 1}
					className={claseBoton}
				>
					<ChevronLeft aria-hidden className="size-4" />
					Anterior
				</button>
				<button
					type="button"
					onClick={() => onPagina(pagina + 1)}
					disabled={deshabilitado || pagina >= paginas}
					className={claseBoton}
				>
					Siguiente
					<ChevronRight aria-hidden className="size-4" />
				</button>
			</div>
		</nav>
	);
}
