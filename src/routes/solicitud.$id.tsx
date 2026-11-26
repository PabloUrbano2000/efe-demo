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
import { ETIQUETA_ESTADO, formatearFecha } from "#/lib/tickets";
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

function Ficha() {
	const ticket = Route.useLoaderData();
	const { gestionar } = Route.useSearch();
	const navigate = Route.useNavigate();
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
					<p className="mt-4 inline-flex items-center gap-2 text-sm font-medium">
						<PuntoEstado estado={ticket.estado} />
						{ticket.frentes.length === 0
							? "Sin área asignada"
							: ticket.estado === "en-curso"
								? `En curso en ${enCurso.length} de ${ticket.frentes.length} ${ticket.frentes.length === 1 ? "área" : "áreas"}`
								: ETIQUETA_ESTADO[ticket.estado]}
					</p>
				</div>
			</header>

			<main
				id="contenido"
				tabIndex={-1}
				className="mx-auto grid max-w-6xl gap-8 px-4 pt-6 pb-16 outline-none sm:px-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-10 lg:gap-y-6"
			>
				{/* Móvil: datos, avance y eliminar. Escritorio: avance a la izquierda; datos y eliminar a la derecha. */}
				<aside className="lg:col-start-2 lg:row-start-1">
					<section
						aria-labelledby="t-datos"
						className="rounded-lg border border-efe-linea bg-white p-5"
					>
						<h2
							id="t-datos"
							className="mb-4 text-base font-semibold text-efe-marino"
						>
							Datos del requerimiento
						</h2>
						<dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
							<Dato etiqueta="Código">
								<span className="cifras">{ticket.codigo}</span>
							</Dato>
							<Dato etiqueta="Solicitante">{ticket.usuario}</Dato>
							<Dato etiqueta="Ingreso">
								<span className="cifras">
									{formatearFecha(ticket.fechaIngreso)}
								</span>
							</Dato>
							<Dato etiqueta="Proyecto">
								{ticket.proyecto ?? (
									<span className="text-efe-tinta-suave">Sin proyecto</span>
								)}
							</Dato>
							<Dato etiqueta="Dirigido a">
								{ticket.frentes.length > 0 ? (
									<ul className="space-y-1">
										{ticket.frentes.map((fr) => (
											<li key={fr.area} className="flex items-center gap-1.5">
												<PuntoEstado estado={fr.estado} />
												{fr.area}
											</li>
										))}
									</ul>
								) : (
									<span className="text-efe-tinta-suave">
										Sin área asignada
									</span>
								)}
							</Dato>
						</dl>
						<div className="mt-4 border-t border-efe-linea pt-4">
							<h3 className="mb-1 text-sm text-efe-tinta-suave">
								Nota general
							</h3>
							{ticket.nota ? (
								<p className="text-sm leading-relaxed whitespace-pre-line text-efe-marino">
									{ticket.nota}
								</p>
							) : (
								<p className="text-sm text-efe-tinta-suave italic">Sin nota.</p>
							)}
						</div>
					</section>
				</aside>

				<section
					aria-labelledby="t-areas"
					className="lg:col-start-1 lg:row-span-2 lg:row-start-1"
				>
					<h2
						id="t-areas"
						className="mb-3 text-lg font-semibold text-efe-marino"
					>
						Avance por área
					</h2>
					{ticket.frentes.length === 0 && (
						<p className="rounded-lg border border-dashed border-efe-linea bg-white p-5 text-sm text-efe-tinta-suave">
							Aún no tiene áreas asignadas. Súmalas con «Editar datos».
						</p>
					)}
					<ul className="grid gap-3">
						{ticket.frentes.map((fr) => (
							<DetalleFrente
								key={fr.area}
								frente={fr}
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
				<section
					aria-labelledby="t-eliminar"
					className="border-t border-efe-linea pt-6 lg:col-start-2 lg:row-start-2 lg:border-0 lg:px-1 lg:pt-0"
				>
					<h2 id="t-eliminar" className="sr-only">
						Eliminar solicitud
					</h2>
					<p className="mb-3 text-sm text-efe-tinta-suave">
						Borra la solicitud con todas sus áreas.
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

function Dato({
	etiqueta,
	children,
}: {
	etiqueta: string;
	children: React.ReactNode;
}) {
	return (
		<>
			<dt className="text-efe-tinta-suave">{etiqueta}</dt>
			<dd className="font-medium text-efe-marino">{children}</dd>
		</>
	);
}
