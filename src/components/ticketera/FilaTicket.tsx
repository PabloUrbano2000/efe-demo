import { Link } from "@tanstack/react-router";
import { ChevronDown, SquarePen } from "lucide-react";
import { useId, useState } from "react";
import {
	ETIQUETA_ESTADO,
	type Frente,
	fechaProduccion,
	formatearFecha,
	type Ticket,
} from "#/lib/tickets";
import { cn } from "#/lib/utils";
import { EtapasFrente } from "./EtapasFrente";
import { AreaConEstado, PuntoEstado } from "./PuntoEstado";

export function FilaTicket({ ticket }: { ticket: Ticket }) {
	const [abierto, setAbierto] = useState(false);
	const idDetalle = useId();
	const apagado = ticket.estado === "desestimado";

	return (
		<li className={cn(abierto && "bg-efe-niebla/60")}>
			<button
				type="button"
				aria-expanded={abierto}
				aria-controls={idDetalle}
				onClick={() => setAbierto((v) => !v)}
				className="fila-ticket w-full cursor-pointer px-4 py-4 text-left hover:bg-efe-niebla/70 focus-visible:-outline-offset-2 sm:px-5 lg:py-3.5"
			>
				<span className="c-cod cifras flex items-center gap-2 text-sm font-semibold text-efe-azul">
					{ticket.codigo}
				</span>

				<span className="c-fec cifras text-right text-xs text-efe-tinta-suave lg:text-left lg:text-sm">
					{formatearFecha(ticket.fechaIngreso)}
				</span>

				<span
					className={cn(
						"c-nom text-[0.9375rem] leading-snug font-medium",
						apagado ? "text-efe-gris" : "text-efe-marino",
					)}
				>
					{ticket.nombre}
				</span>

				<span className="c-are flex flex-wrap gap-1.5">
					{ticket.frentes.length === 0 ? (
						<span className="text-sm text-efe-tinta-suave italic">
							Sin área asignada
						</span>
					) : (
						ticket.frentes.map((fr) => (
							<AreaConEstado key={fr.area} area={fr.area} estado={fr.estado} />
						))
					)}
				</span>

				<span className="c-usu flex items-center justify-end gap-2 self-center text-right text-sm text-efe-tinta-suave lg:justify-start lg:text-left">
					{ticket.usuario}
					<ChevronDown
						aria-hidden
						className={cn(
							"size-4 shrink-0 text-efe-gris transition-transform motion-reduce:transition-none lg:hidden",
							abierto && "rotate-180",
						)}
					/>
				</span>
			</button>

			{abierto && (
				<div
					id={idDetalle}
					className="detalle-abre px-4 pb-5 sm:px-5 lg:pl-[calc(1.25rem+6rem+1.25rem)]"
				>
					{(ticket.proyecto || ticket.nota) && (
						<div className="mb-4 max-w-[70ch] space-y-1 text-sm">
							{ticket.proyecto && (
								<p className="text-efe-tinta-suave">
									Proyecto:{" "}
									<span className="font-medium text-efe-marino">
										{ticket.proyecto}
									</span>
								</p>
							)}
							{ticket.nota && (
								<p className="leading-relaxed whitespace-pre-line text-efe-marino">
									{ticket.nota}
								</p>
							)}
						</div>
					)}
					{ticket.frentes.length === 0 && (
						<p className="text-sm text-efe-tinta-suave">
							Aún no tiene áreas asignadas. Súmalas desde «Editar datos» en la
							ficha completa.
						</p>
					)}
					<ul className="grid gap-3 lg:grid-cols-2">
						{ticket.frentes.map((fr) => (
							<DetalleFrente
								key={fr.area}
								frente={fr}
								accion={
									<Link
										to="/"
										search={(prev) => ({
											...prev,
											sol: ticket.id,
											frente: fr.area,
										})}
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
					<Link
						to="/solicitud/$id"
						params={{ id: ticket.id }}
						className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-efe-azul hover:text-efe-azul-hondo hover:underline"
					>
						Ver la ficha completa
						<span className="sr-only"> de la solicitud {ticket.codigo}</span>
					</Link>
				</div>
			)}
		</li>
	);
}

export const claseBotonGestion =
	"mt-3 inline-flex h-9 items-center gap-1.5 rounded-full border border-efe-azul px-4 text-sm font-semibold text-efe-azul hover:bg-efe-azul-claro hover:text-efe-azul-hondo";

// Bloque de un área: estado, etapas y su comentario.
export function DetalleFrente({
	frente,
	accion,
}: {
	frente: Frente;
	accion?: React.ReactNode;
}) {
	const prd = fechaProduccion(frente);
	return (
		<li className="rounded-md border border-efe-linea bg-white p-4">
			<div className="flex items-center justify-between gap-3">
				<h3 className="font-semibold text-efe-marino">{frente.area}</h3>
				<span className="inline-flex items-center gap-1.5 text-sm text-efe-tinta-suave">
					<PuntoEstado estado={frente.estado} />
					{ETIQUETA_ESTADO[frente.estado]}
				</span>
			</div>

			<div className="mt-3">
				<EtapasFrente frente={frente} />
			</div>

			{prd && (
				<p className="cifras mt-2 text-sm text-efe-tinta-suave">
					Fecha PRD:{" "}
					<span className="font-medium text-efe-marino">
						{formatearFecha(prd)}
					</span>
				</p>
			)}

			{frente.nota && (
				<div className="mt-3 rounded-md bg-efe-niebla px-3 py-2.5 text-sm">
					<p className="mb-0.5 text-xs font-medium text-efe-tinta-suave">
						Comentario
					</p>
					<p className="leading-relaxed whitespace-pre-line text-efe-marino">
						{frente.nota.texto}
					</p>
					{(frente.nota.fecha || frente.nota.autor) && (
						<p className="cifras mt-1 text-xs text-efe-tinta-suave">
							{[
								frente.nota.fecha && formatearFecha(frente.nota.fecha),
								frente.nota.autor,
							]
								.filter(Boolean)
								.join(", ")}
						</p>
					)}
				</div>
			)}

			{accion}
		</li>
	);
}
