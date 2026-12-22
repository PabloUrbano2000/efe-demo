// Ficha de una solicitud: lo único que se agrega a la web original. Se abre
// como panel lateral sobre la pestaña (parámetro "sol" de la URL) al tocar el
// número de solicitud en una tabla, y se cierra con ✕, Escape o Atrás.

import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
	EST_COLOR,
	esVacio,
	FICHA_COMUNES,
	type TareaVista,
} from "#/lib/balas";
import { type Ficha as DatosFicha, obtenerFicha } from "#/server/balas";

const ETIQUETA: Record<(typeof FICHA_COMUNES)[number], string> = {
	nombre_solicitud: "Nombre",
	usuario: "Usuario",
	area: "Área",
	negocio: "Negocio",
	proyecto: "Proyecto",
	resumen_solicitud: "Resumen",
};

// Recorrido de cada registro, en el orden en que ocurre.
const HITOS = [
	["fecha_ultimo_ingreso", "Ingreso"],
	["fecha_inicio_desarrollo", "Inicio desarrollo"],
	["fecha_fin_desarrollo", "Fin desarrollo"],
	["fecha_fin_qa", "Fin QA"],
	["fecha_fin_uat", "Fin UAT"],
	["fecha_produccion", "Producción"],
] as const;

const valor = (v: string) => (esVacio(v) ? "—" : v);
const siNo = (v: string) =>
	/^s[ií]$/i.test(v) ? "Sí" : /^no$/i.test(v) ? "No" : "Sin dato";
const plural = (n: number, uno: string, varios: string) =>
	`${n} ${n === 1 ? uno : varios}`;

// Número de solicitud que abre su ficha (mismo estilo que la celda original).
export function EnlaceSol({ sol }: { sol: string }) {
	return (
		<Link
			to="."
			search={(prev) => ({ ...prev, sol })}
			resetScroll={false}
			className="fx-enlace"
			title={`Ver la ficha de la solicitud ${sol}`}
		>
			{sol}
		</Link>
	);
}

// Abre la ficha de la solicitud del parámetro "sol", si hay. "version" cambia
// al cargar otro archivo, para volver a pedirla.
export function FichaAbierta({ version }: { version: string }) {
	const { sol } = useSearch({ strict: false }) as { sol?: string };
	const [estado, setEstado] = useState<{
		sol: string;
		ficha?: DatosFicha;
		error?: boolean;
	} | null>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: "version" no se lee; al cambiar (otro archivo cargado) vuelve a pedir la ficha.
	useEffect(() => {
		if (!sol) return setEstado(null);
		let vigente = true;
		setEstado((e) => (e?.sol === sol && e.ficha ? e : { sol }));
		obtenerFicha({ data: sol })
			.then((ficha) => vigente && setEstado({ sol, ficha }))
			.catch(() => vigente && setEstado({ sol, error: true }));
		return () => {
			vigente = false;
		};
	}, [sol, version]);
	if (!sol || !estado) return null;
	return <Ficha sol={sol} ficha={estado.ficha} error={estado.error} />;
}

function Ficha({
	sol,
	ficha,
	error,
}: {
	sol: string;
	ficha?: DatosFicha;
	error?: boolean;
}) {
	const navigate = useNavigate();
	const dialogo = useRef<HTMLDialogElement>(null);
	const cerrar = () =>
		navigate({
			to: ".",
			search: (prev) => ({ ...prev, sol: undefined }),
			resetScroll: false,
		});

	useEffect(() => {
		const d = dialogo.current;
		if (d && !d.open) d.showModal();
	}, []);

	const regs = ficha?.registros ?? [];
	const sueltas = ficha?.sueltas ?? [];
	const tareas =
		regs.reduce((s, r) => s + r.listaTareas.length, 0) + sueltas.length;
	const pend =
		regs.reduce((s, r) => s + r.pend, 0) + sueltas.filter((t) => t.pend).length;
	const estados = new Map<string, number>();
	for (const r of regs) {
		const e = esVacio(r.estado) ? "sin estado" : `en ${r.estado}`;
		estados.set(e, (estados.get(e) ?? 0) + 1);
	}
	const comun = ficha?.comunes ?? {};
	const titulo = comun.nombre_solicitud;
	const comunes = FICHA_COMUNES.filter(
		(c) => c !== "nombre_solicitud" && comun[c] !== undefined,
	);
	const propios = FICHA_COMUNES.filter((c) => comun[c] === undefined);

	return (
		<dialog
			ref={dialogo}
			className="fx"
			aria-labelledby="fx-t"
			onCancel={(e) => {
				e.preventDefault();
				cerrar();
			}}
			onClick={(e) => {
				// Tocar fuera del panel (el fondo) lo cierra.
				if (e.target === e.currentTarget) cerrar();
			}}
			onKeyDown={() => {}}
		>
			<div className="fx-panel">
				<header className="fx-cab">
					<div className="fx-cab-tx">
						<p className="fx-k">Solicitud</p>
						<h2 id="fx-t" className="fx-num">
							{sol}
						</h2>
						{titulo && !esVacio(titulo) ? (
							<p className="fx-nom">{titulo}</p>
						) : null}
					</div>
					<button
						type="button"
						className="fx-x"
						aria-label="Cerrar la ficha"
						onClick={cerrar}
					>
						✕
					</button>
				</header>

				<div className="fx-cuerpo">
					{error ? (
						<p className="fx-lead" role="alert">
							No se pudo cargar la ficha. Ciérrala y vuelve a intentarlo.
						</p>
					) : !ficha ? (
						<p className="fx-lead" aria-live="polite">
							Cargando la ficha…
						</p>
					) : !regs.length && !sueltas.length ? (
						<p className="fx-lead">
							No hay ninguna solicitud {sol} en el archivo cargado.
						</p>
					) : (
						<>
							{comunes.length ? (
								<dl className="fx-datos">
									{comunes.map((c) => (
										<div key={c}>
											<dt>{ETIQUETA[c]}</dt>
											<dd>{valor(comun[c] ?? "")}</dd>
										</div>
									))}
								</dl>
							) : null}
							<p className="fx-lead">
								{regs.length ? (
									<>
										<b>{plural(regs.length, "registro", "registros")}</b> por
										equipo:{" "}
										{[...estados].map(([e, n]) => `${n} ${e}`).join(", ")}
									</>
								) : (
									"Sin registros en Reqs_instalados_V1"
								)}
								{" · "}
								{tareas ? (
									<>
										<b>{plural(tareas, "tarea", "tareas")}</b>
										{pend
											? `, ${plural(pend, "pendiente", "pendientes")}`
											: tareas === 1
												? ", concluida"
												: ", todas concluidas"}
									</>
								) : (
									"sin tareas"
								)}
								.
							</p>

							{regs.map((r) => (
								<section
									key={r.fila}
									className="fx-reg"
									aria-label={`Equipo ${valor(r.dirigido)}`}
								>
									<div className="fx-reg-cab">
										<h3>{esVacio(r.dirigido) ? "Sin equipo" : r.dirigido}</h3>
										{r.estado && !esVacio(r.estado) ? (
											<span
												className="rp-st"
												style={
													{
														"--c": EST_COLOR[r.estado] ?? "#a9b6c2",
													} as React.CSSProperties
												}
											>
												{r.estado}
											</span>
										) : (
											<span className="fx-sinest">Sin estado</span>
										)}
										<span className="fx-cod">{r.id_solicitud_equipo}</span>
									</div>

									{propios.length ? (
										<dl className="fx-datos chico">
											{propios.map((c) => (
												<div key={c}>
													<dt>{ETIQUETA[c]}</dt>
													<dd>{valor(r[c])}</dd>
												</div>
											))}
										</dl>
									) : null}

									<ol className="fx-hitos" aria-label="Fechas del registro">
										{HITOS.map(([c, nombre]) => {
											const f = esVacio(r[c]) ? "" : r[c];
											return (
												<li key={c} className={f ? "on" : undefined}>
													<span className="fx-dot" aria-hidden="true" />
													<span className="fx-hn">{nombre}</span>
													<span className="fx-hf">{f || "—"}</span>
												</li>
											);
										})}
									</ol>
									<p className="fx-tent">
										Fecha tentativa de producción:{" "}
										<b>{valor(r.fecha_tentativa_producción)}</b>
									</p>

									<dl className="fx-datos chico">
										<div>
											<dt>Requiere comunicación</dt>
											<dd>{siNo(r.flag_requiere_comunicacion)}</dd>
										</div>
										<div>
											<dt>Responsable de comunicación</dt>
											<dd>{valor(r.responsable_comunicacion)}</dd>
										</div>
										<div>
											<dt>Comité</dt>
											<dd>{siNo(r.flag_comite)}</dd>
										</div>
									</dl>

									{!esVacio(r.Comentario) ? (
										<blockquote className="fx-com">{r.Comentario}</blockquote>
									) : null}

									<Tareas
										titulo="Tareas"
										items={r.listaTareas}
										vacio="Este equipo no tiene tareas."
									/>
								</section>
							))}

							{sueltas.length ? (
								<section className="fx-reg" aria-label="Tareas sin registro">
									<Tareas
										titulo="Tareas sin registro"
										nota="Tienen esta solicitud, pero no están ligadas a ninguno de sus registros."
										items={sueltas}
										conEquipo
									/>
								</section>
							) : null}
						</>
					)}
				</div>
			</div>
		</dialog>
	);
}

function Tareas({
	titulo,
	nota,
	items,
	vacio,
	conEquipo = false,
}: {
	titulo: string;
	nota?: string;
	items: TareaVista[];
	vacio?: string;
	conEquipo?: boolean;
}) {
	const pend = items.filter((t) => t.pend).length;
	return (
		<div className="fx-tareas">
			<h4>
				{titulo}
				{items.length ? (
					<span>
						{" "}
						·{" "}
						{pend
							? `${pend} de ${items.length} ${pend === 1 ? "pendiente" : "pendientes"}`
							: plural(items.length, "concluida", "concluidas")}
					</span>
				) : null}
			</h4>
			{nota ? <p className="fx-nota">{nota}</p> : null}
			{!items.length ? (
				<p className="fx-nota">{vacio}</p>
			) : (
				<ul>
					{items.map((t) => (
						<li key={t.id_tarea}>
							<div className="fx-t1">
								<span className={`rp-tst ${t.pend ? "pend" : "ok"}`}>
									{t.estado_tarea_solicitud || "Sin estado"}
								</span>
								<b>{t.tarea || "Sin descripción"}</b>
							</div>
							<p className="fx-t2">
								{t.id_tarea}
								{conEquipo ? ` · ${t.equipo || "Sin equipo"}` : ""}
								{t.fecha_fin_tarea ? ` · fin ${t.fecha_fin_tarea}` : ""}
								{t.Responsable && !esVacio(t.Responsable)
									? ` · ${t.Responsable}`
									: ""}
							</p>
							{t.Comentarios && !esVacio(t.Comentarios) ? (
								<p className="fx-t3">{t.Comentarios}</p>
							) : null}
							{t.aviso ? <p className="fx-aviso">{t.aviso}</p> : null}
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
