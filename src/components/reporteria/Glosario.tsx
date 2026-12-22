// Pestaña Glosario (copia de la vista "glo" del original): el recorrido de una
// solicitud por fases y qué significa cada estado según la hoja Glosario, con
// cuántos registros de Reqs_instalados_V1 están hoy en cada uno. Mismo marcado
// y clases (gl-*) que el original; la búsqueda (gq) y el estado resaltado al
// llegar (gsel) van en la URL.

import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { EST_COLOR, fmt } from "#/lib/balas";
import type { BusquedaGlosario } from "#/routes/_sesion/glosario";
import type { EstadoGlosario } from "#/server/balas";

// Fases que agrupan los estados de la hoja (comparación en minúsculas).
const FASES: [string, string[]][] = [
	["Ingreso", ["enviado a sistemas", "sin prioridad", "priorizado"]],
	["Pausa o cierre", ["devuelto", "stand by", "desestimado"]],
	["Construcción y pruebas", ["desarrollo", "pruebas qa", "pruebas uat"]],
	["Salida", ["atendido no productivo", "pre-producción", "producción"]],
];
const OTROS = "Otros estados del glosario";
const FASE_DE = new Map(FASES.flatMap(([f, es]) => es.map((e) => [e, f])));

const norm = (v: string) => v.trim().toLowerCase();
const registros = (n: number) => (n === 1 ? "registro" : "registros");

// "Ver N en Detalle": suma Estado = [clave] a los filtros del panel y abre Detalle.
function VerDetalle({ r }: { r: EstadoGlosario }) {
	return (
		<Link
			to="/"
			search={(prev) => {
				const { gq: _q, gsel: _s, ...resto } = prev as BusquedaGlosario;
				return { ...resto, colf: { ...resto.colf, estado: [r.clave] } };
			}}
			className="gl-ver"
			aria-label={`Ver los ${fmt(r.n)} registros en ${r.estado} en Detalle de solicitudes`}
		>
			Ver {fmt(r.n)} en Detalle
		</Link>
	);
}

export function Glosario({
	estados,
	gq,
	gsel,
	actualizar,
}: {
	estados: EstadoGlosario[];
	gq: string;
	gsel?: string;
	actualizar: (cambios: Partial<BusquedaGlosario>) => void;
}) {
	const [texto, setTexto] = useState(gq);
	const [resaltado, setResaltado] = useState(gsel ?? "");
	const zona = useRef<HTMLDivElement>(null);

	// Al llegar con gsel (desde el (i) de Detalle): se resalta, se lleva a la
	// vista y se quita de la URL; el resaltado dura hasta que se busque algo.
	useEffect(() => {
		if (!gsel) return;
		setResaltado(gsel);
		requestAnimationFrame(() =>
			zona.current
				?.querySelector(".gl-est.on")
				?.scrollIntoView({ block: "nearest" }),
		);
		actualizar({ gsel: undefined });
	}, [gsel, actualizar]);

	const buscar = (v: string) => {
		setTexto(v);
		setResaltado("");
		actualizar({ gq: v });
	};

	const q = texto.trim().toLowerCase();
	const coincide = (r: EstadoGlosario) =>
		!q || `${r.estado} ${r.descripcion}`.toLowerCase().includes(q);

	const grupos = FASES.map(([n]) => ({ n, items: [] as EstadoGlosario[] }));
	const otros = { n: OTROS, items: [] as EstadoGlosario[] };
	for (const r of estados.filter((x) => x.paso)) {
		const f = FASE_DE.get(norm(r.estado));
		(f ? grupos.find((g) => g.n === f) : otros)?.items.push(r);
	}
	if (otros.items.length) grupos.push(otros);
	const visibles = grupos
		.map((g) => ({ ...g, vis: g.items.filter(coincide) }))
		.filter((g) => g.vis.length);
	const extra = estados.filter((r) => !r.paso && r.n && coincide(r));
	const sinHoja = !estados.some((r) => r.paso);

	return (
		<section id="glosario" aria-labelledby="glo-t">
			<div>
				<h2 className="rp-h2" id="glo-t">
					Glosario de estados
				</h2>
				<p className="rp-sub">
					El recorrido de una solicitud y qué significa cada estado, según la
					hoja Glosario. El número es cuántos registros de Reqs_instalados_V1
					están hoy en ese estado.
				</p>
			</div>
			<input
				className="gl-q"
				id="glo-q"
				type="search"
				placeholder="Buscar un estado o una palabra de la descripción"
				aria-label="Buscar en el glosario"
				value={texto}
				onChange={(e) => buscar(e.target.value)}
			/>
			<div id="glosario-estados" ref={zona}>
				{sinHoja ? (
					<p className="rp-cnt">
						La hoja Glosario no tiene estados. Carga un Excel que tenga la hoja
						Glosario.
					</p>
				) : (
					<>
						<ol className="gl-flujo" aria-label="Fases del recorrido">
							{grupos
								.filter((g) => g !== otros && g.items.length)
								.map((g) => (
									<li key={g.n}>{g.n}</li>
								))}
						</ol>
						{visibles.length ? (
							<div className="gl-fases">
								{visibles.map((g) => (
									<section
										key={g.n}
										className="gl-fase"
										aria-label={`Fase ${g.n}`}
									>
										<h3 className="gl-fh">
											<span>{g.n}</span>
											<span className="gl-ft" title="Registros en esta fase">
												{fmt(g.items.reduce((s, r) => s + r.n, 0))}
											</span>
										</h3>
										{g.vis.map((r) => (
											<article
												key={r.clave}
												className={`gl-est${r.n ? "" : " cero"}${r.estado === resaltado ? " on" : ""}`}
												style={
													{
														"--c": EST_COLOR[r.estado] ?? "#7f97ab",
													} as React.CSSProperties
												}
											>
												<span className="gl-eo">
													{r.paso} de {r.total}
												</span>
												<div className="gl-et">
													<h4>{r.estado}</h4>
													<span
														className="gl-en"
														title={`${registros(r.n)} en Reqs_instalados_V1`}
													>
														{fmt(r.n)}
													</span>
												</div>
												<p className="gl-ed">
													{r.descripcion ||
														"El glosario no tiene descripción para este estado."}
												</p>
												{r.n ? <VerDetalle r={r} /> : null}
											</article>
										))}
									</section>
								))}
							</div>
						) : (
							<p className="rp-cnt">
								Ningún estado coincide con “{texto.trim()}”.{" "}
								<button
									type="button"
									className="rp-link"
									onClick={() => buscar("")}
								>
									Borrar búsqueda
								</button>
							</p>
						)}
					</>
				)}
				{extra.length && !q ? (
					<div className="gl-extra">
						{extra.map((r) => (
							<p key={r.clave}>
								<b>{r.estado}</b>
								{r.fuera
									? ` · está en Reqs_instalados_V1 pero no en la hoja Glosario · ${fmt(r.n)} ${registros(r.n)} `
									: ` · ${fmt(r.n)} registros con “-” o vacío en el Excel; el glosario no tiene descripción para “-” `}
								<VerDetalle r={r} />
							</p>
						))}
					</div>
				) : null}
			</div>
			<p className="gl-nota">
				Las fases agrupan los estados en el orden de la hoja Glosario. “Ver en
				Detalle” marca ese estado en el filtro Estado y se suma a los demás
				filtros del panel.
			</p>
		</section>
	);
}
