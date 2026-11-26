import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Link2, SquarePen } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { EliminarSolicitud } from "#/components/ticketera/EliminarSolicitud";
import { Encabezado } from "#/components/ticketera/Encabezado";
import {
	claseBotonGestion,
	DetalleFrente,
} from "#/components/ticketera/FilaTicket";
import { EditarSolicitud } from "#/components/ticketera/FormularioSolicitud";
import { GestionarFrente } from "#/components/ticketera/GestionarFrente";
import { PuntoEstado } from "#/components/ticketera/PuntoEstado";
import { ETIQUETA_ESTADO, formatearFecha, type Ticket } from "#/lib/tickets";
import { obtenerTicket } from "#/server/tickets";

// Ficha de una solicitud: el enlace que se le manda al solicitante.
// ?gestionar=BI abre el panel de avance de esa área sobre la ficha.
export const Route = createFileRoute("/solicitud/$id")({
	validateSearch: z.object({
		gestionar: z.string().optional().catch(undefined),
	}),
	loader: async ({ params }) => {
		const ticket = await obtenerTicket({ data: { id: params.id } });
		if (!ticket) throw notFound();
		return ticket;
	},
	head: ({ loaderData }) => ({
		meta: [
			{
				title: loaderData
					? `${loaderData.codigo} ${loaderData.nombre} | Ticketera EFE`
					: "Solicitud no encontrada | Ticketera EFE",
			},
		],
	}),
	component: Ficha,
	notFoundComponent: NoEncontrada,
});

type Entrada = {
	fecha: string | null;
	autor: string | null;
	texto: string;
	areas: { area: string; estado: Ticket["estado"] }[];
};

// Une las bitácoras de todas las áreas en una sola línea de tiempo.
// Lo que se anotó igual en varias áreas (como el registro) aparece una vez.
function historial(ticket: Ticket): Entrada[] {
	const porClave = new Map<string, Entrada>();
	for (const fr of ticket.frentes)
		for (const n of fr.novedades) {
			const clave = `${n.fecha}|${n.autor}|${n.texto}`;
			const area = { area: fr.area, estado: fr.estado };
			const previa = porClave.get(clave);
			if (previa) previa.areas.push(area);
			else porClave.set(clave, { ...n, areas: [area] });
		}
	// Más reciente primero; lo que no tiene fecha (registro anterior) al final.
	return [...porClave.values()].sort((a, b) => {
		if (a.fecha === b.fecha) return 0;
		if (!a.fecha) return 1;
		if (!b.fecha) return -1;
		return b.fecha.localeCompare(a.fecha);
	});
}

function Ficha() {
	const ticket = Route.useLoaderData();
	const { gestionar } = Route.useSearch();
	const navigate = Route.useNavigate();
	const entradas = historial(ticket);
	const enCurso = ticket.frentes.filter((fr) => fr.estado === "en-curso");

	const copiarEnlace = async () => {
		const url = `${window.location.origin}/solicitud/${ticket.id}`;
		try {
			await navigator.clipboard.writeText(url);
			toast.success("Enlace copiado", {
				description: "Pégalo en el correo para el solicitante.",
			});
		} catch {
			toast.error("No se pudo copiar el enlace", {
				description: `Cópialo a mano: ${url}`,
				duration: 12000,
			});
		}
	};

	return (
		<div className="min-h-dvh">
			<header className="bg-efe-marino text-white">
				<div className="mx-auto max-w-6xl px-4 pt-5 pb-7 sm:px-6 lg:pt-7 lg:pb-9">
					<Encabezado />
					<div className="mt-7 flex flex-col gap-4 lg:mt-9 lg:flex-row lg:items-start lg:justify-between">
						<div className="min-w-0 max-w-3xl">
							<p className="cifras text-sm text-white/75">
								Solicitud {ticket.codigo}
							</p>
							<h1 className="mt-1 text-2xl leading-tight font-semibold text-balance sm:text-3xl">
								{ticket.nombre}
							</h1>
						</div>
						<div className="flex shrink-0 flex-wrap gap-2 self-start">
							<EditarSolicitud ticket={ticket} />
							<button
								type="button"
								onClick={copiarEnlace}
								className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white pr-4 pl-3.5 text-sm font-semibold text-efe-marino hover:bg-efe-azul-claro focus-visible:outline-white"
							>
								<Link2 aria-hidden className="size-4" />
								Copiar enlace
							</button>
						</div>
					</div>
					<dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:flex sm:flex-wrap">
						<div>
							<dt className="text-white/70">Solicitante</dt>
							<dd className="font-medium">{ticket.usuario}</dd>
						</div>
						<div>
							<dt className="text-white/70">Ingreso</dt>
							<dd className="cifras font-medium">
								{formatearFecha(ticket.fechaIngreso)}
							</dd>
						</div>
						{ticket.proyecto && (
							<div>
								<dt className="text-white/70">Proyecto</dt>
								<dd className="font-medium">{ticket.proyecto}</dd>
							</div>
						)}
						<div>
							<dt className="text-white/70">Estado</dt>
							<dd className="inline-flex items-center gap-1.5 font-medium">
								<PuntoEstado estado={ticket.estado} />
								{ticket.frentes.length === 0
									? "Sin área asignada"
									: ticket.estado === "en-curso"
										? `En curso en ${enCurso.length} de ${ticket.frentes.length} ${ticket.frentes.length === 1 ? "área" : "áreas"}`
										: ETIQUETA_ESTADO[ticket.estado]}
							</dd>
						</div>
					</dl>
				</div>
			</header>

			<main
				id="contenido"
				tabIndex={-1}
				className="mx-auto max-w-6xl space-y-10 px-4 pt-6 pb-16 outline-none sm:px-6"
			>
				{ticket.nota && (
					<p className="max-w-[68ch] leading-relaxed whitespace-pre-line text-efe-marino">
						{ticket.nota}
					</p>
				)}

				<section aria-labelledby="t-areas">
					<h2
						id="t-areas"
						className="mb-3 text-lg font-semibold text-efe-marino"
					>
						Avance por área
					</h2>
					{ticket.frentes.length === 0 && (
						<p className="text-sm text-efe-tinta-suave">
							Aún no tiene áreas asignadas. Súmalas con «Editar datos».
						</p>
					)}
					<ul className="grid gap-3 lg:grid-cols-2">
						{ticket.frentes.map((fr) => (
							<DetalleFrente
								key={fr.area}
								frente={fr}
								conBitacora={false}
								accion={
									<Link
										to="."
										search={{ gestionar: fr.area }}
										resetScroll={false}
										className={claseBotonGestion}
									>
										<SquarePen aria-hidden className="size-4" />
										Gestionar avance
										<span className="sr-only"> de {fr.area}</span>
									</Link>
								}
							/>
						))}
					</ul>
				</section>

				<section aria-labelledby="t-historial" className="max-w-3xl">
					<h2
						id="t-historial"
						className="mb-1 text-lg font-semibold text-efe-marino"
					>
						Historial
					</h2>
					<p className="mb-4 text-sm text-efe-tinta-suave">
						{entradas.length === 0
							? "Todavía no hay anotaciones: la bitácora es de cada área y esta solicitud aún no tiene ninguna."
							: "Lo anotado en la bitácora de cada área, de lo más reciente a lo más antiguo."}
					</p>
					<ol className="space-y-5 border-l-2 border-efe-linea pl-5">
						{entradas.map((e, i) => (
							<li
								// biome-ignore lint/suspicious/noArrayIndexKey: las novedades no tienen id hasta pasar a la base de datos
								key={i}
								className="relative"
							>
								<span
									aria-hidden
									className="absolute top-1.5 -left-[26px] size-2.5 rounded-full border-2 border-efe-linea bg-white"
								/>
								<p className="cifras flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-efe-tinta-suave">
									<span className="font-medium text-efe-marino">
										{e.fecha ? formatearFecha(e.fecha) : "Registro anterior"}
									</span>
									{e.autor && <span>{e.autor}</span>}
									<span className="flex flex-wrap gap-1">
										{e.areas.map((a) => (
											<span
												key={a.area}
												className="rounded-full border border-efe-linea bg-white px-2 py-px text-efe-marino"
											>
												{a.area}
											</span>
										))}
									</span>
								</p>
								<p className="mt-1 leading-relaxed whitespace-pre-line text-efe-marino">
									{e.texto}
								</p>
							</li>
						))}
					</ol>
				</section>

				<section
					aria-labelledby="t-eliminar"
					className="max-w-3xl border-t border-efe-linea pt-6"
				>
					<h2 id="t-eliminar" className="sr-only">
						Eliminar solicitud
					</h2>
					<p className="mb-3 text-sm text-efe-tinta-suave">
						Borra la solicitud con todas sus áreas y su bitácora.
					</p>
					<EliminarSolicitud ticket={ticket} />
				</section>
			</main>

			<GestionarFrente
				ticket={ticket}
				area={gestionar}
				abierto={Boolean(gestionar)}
				onCambiarArea={(area) =>
					navigate({
						search: { gestionar: area },
						replace: true,
						resetScroll: false,
					})
				}
				onCerrar={() =>
					navigate({ search: {}, replace: true, resetScroll: false })
				}
			/>
		</div>
	);
}

function NoEncontrada() {
	return (
		<div className="min-h-dvh">
			<header className="bg-efe-marino text-white">
				<div className="mx-auto max-w-6xl px-4 pt-5 pb-7 sm:px-6">
					<Encabezado />
				</div>
			</header>
			<main
				id="contenido"
				tabIndex={-1}
				className="mx-auto max-w-6xl px-4 py-12 outline-none sm:px-6"
			>
				<h1 className="text-2xl font-semibold text-efe-marino">
					No encontramos esta solicitud
				</h1>
				<p className="mt-2 max-w-[60ch] text-efe-tinta-suave">
					El enlace puede estar incompleto o la solicitud ya no existe. Búscala
					por su código en la lista.
				</p>
				<Link
					to="/"
					className="mt-5 inline-flex h-10 items-center rounded-full bg-efe-azul px-5 text-sm font-semibold text-white hover:bg-efe-azul-hondo"
				>
					Ir a la lista de requerimientos
				</Link>
			</main>
		</div>
	);
}
