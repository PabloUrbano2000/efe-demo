import { Link } from "@tanstack/react-router";
import { ChevronDown, SquarePen } from "lucide-react";
import { useId, useState } from "react";
import {
	ETIQUETA_ESTADO,
	type Frente,
	formatearFecha,
	type Pase,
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
					{ticket.frentes.map((fr) => (
						<AreaConEstado key={fr.area} area={fr.area} estado={fr.estado} />
					))}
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

// Bloque de un área: estado, etapas, pases y (opcional) su bitácora.
export function DetalleFrente({
	frente,
	accion,
	conBitacora = true,
}: {
	frente: Frente;
	accion?: React.ReactNode;
	conBitacora?: boolean;
}) {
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

			{accion}

			<section className="mt-4 border-t border-efe-linea pt-3">
				<h4 className="text-sm font-medium text-efe-tinta-suave">
					{frente.pases.length > 1 ? "Pases a producción" : "Pase a producción"}
				</h4>
				{frente.pases.length === 0 ? (
					<p className="mt-1 text-sm text-efe-marino">Sin fecha registrada</p>
				) : (
					<ul className="mt-1 space-y-1">
						{frente.pases.map((p, i) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: los pases no tienen id hasta pasar a la base de datos
							<FilaPase key={i} pase={p} />
						))}
					</ul>
				)}
			</section>

			{conBitacora && frente.novedades.length > 0 && (
				<section className="mt-3 border-t border-efe-linea pt-3">
					<h4 className="text-sm font-medium text-efe-tinta-suave">Bitácora</h4>
					<ol className="mt-1.5 space-y-2.5">
						{[...frente.novedades].reverse().map((n, i) => (
							<li
								// biome-ignore lint/suspicious/noArrayIndexKey: las novedades no tienen id hasta pasar a la base de datos
								key={i}
								className="text-sm"
							>
								<p className="cifras text-xs text-efe-tinta-suave">
									{n.fecha ? formatearFecha(n.fecha) : "Registro anterior"}
									{n.autor && `, ${n.autor}`}
								</p>
								<p className="leading-relaxed whitespace-pre-line text-efe-marino">
									{n.texto}
								</p>
							</li>
						))}
					</ol>
				</section>
			)}
		</li>
	);
}

function FilaPase({ pase }: { pase: Pase }) {
	const fecha = pase.fechaReal ?? pase.fechaTentativa;
	return (
		<li className="flex flex-wrap items-baseline gap-x-2 text-sm">
			{pase.nombre && (
				<span className="font-medium text-efe-marino">{pase.nombre}:</span>
			)}
			<span className="cifras text-efe-marino">{formatearFecha(fecha)}</span>
			<span className="text-efe-tinta-suave">
				{fecha && (pase.fechaReal ? "instalado" : "tentativo")}
				{pase.reprogramaciones > 0 &&
					`, reprogramado ${pase.reprogramaciones === 1 ? "1 vez" : `${pase.reprogramaciones} veces`}`}
			</span>
		</li>
	);
}
