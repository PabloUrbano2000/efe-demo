// Pestaña "Constructor de Reportes" (port de reportes.js de la web original):
// selector de reporte (predeterminados y Mis reportes), "+ Crear reporte" y la
// tabla. Los reportes guardados quedan en este navegador (localStorage), como en
// el original. El armado de consultas Y/O/Y NO del original está oculto allí,
// así que no se porta.

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
	COLS,
	type Col,
	columnasVisibles,
	esVacio,
	FECHAS_COLS,
	type Filtros,
	filtrosSchema,
	filtroTexto,
	fmt,
	lbl,
	sigOrden,
	WIDE,
} from "#/lib/balas";
import { type Detalle, type FilaDetalle, LIMITE } from "#/server/balas";
import { BarraH } from "./BarraH";
import type { Busqueda } from "./busqueda";
import { Encabezado } from "./Detalle";
import { EstadoConInfo } from "./EstadoConInfo";
import { EnlaceSol } from "./Ficha";

// --- Reportes predeterminados (no se editan ni se borran) -------------------------

type Predef = {
	t: string;
	d: string;
	heads: Partial<Record<Col, string>>;
	colf?: Filtros["colf"];
};

const PREDEF: Record<"produccion" | "iniciativas", Predef> = {
	produccion: {
		t: "Reportes Producción",
		d: "Solicitudes con fecha de producción (columna P) o fecha tentativa de producción (columna K). Se muestran con las columnas y fechas que tienes visibles en Detalle de solicitudes.",
		heads: {
			id_solicitud: "Solicitud",
			nombre_solicitud: "Nombre de la solicitud",
			area: "Área",
			negocio: "Negocio",
			usuario: "Usuario",
			estado: "Estado",
			fecha_tentativa_producción: "Fecha tentativa de producción",
			fecha_produccion: "Fecha de producción",
			flag_requiere_comunicacion: "flag_requiere_comunicacion",
			responsable_comunicacion: "responsable_comunicacion",
		},
		// Al abrirlo desde el menú, la segmentación muestra su regla: con fecha de
		// producción O con fecha tentativa.
		colf: {
			fecha_produccion: { op: "has" },
			fecha_tentativa_producción: { op: "has" },
		},
	},
	iniciativas: {
		t: "Reporte iniciativas",
		d: "Todas las solicitudes, con las columnas y fechas que tienes visibles en Detalle de solicitudes.",
		heads: {
			id_solicitud: "Solicitud",
			nombre_solicitud: "Nombre de la solicitud",
			dirigido: "Equipo",
			usuario: "Usuario",
			estado: "Estado",
			fecha_produccion: "Fecha de producción",
			fecha_tentativa_producción: "Fecha tentativa de producción",
		},
	},
};
const esPredef = (k: string): k is keyof typeof PREDEF =>
	Object.hasOwn(PREDEF, k);
const COLS_INICIO: Col[] = ["id_solicitud", "nombre_solicitud", "estado"];

// --- Reportes guardados en este navegador -----------------------------------------

const CLAVE = "bp-reportes";
const filtrosGuardados = filtrosSchema.pick({
	q: true,
	colf: true,
	fechaop: true,
	ord: true,
});
type FiltrosGuardados = z.infer<typeof filtrosGuardados>;
const guardadoSchema = z.object({
	id: z.string().min(1),
	nombre: z.string().min(1),
	creado: z.string().catch(""),
	base: z.string().catch(""),
	cols: z.array(z.string()).catch([]),
	filtros: filtrosGuardados.catch({ q: "", colf: {}, fechaop: "o", ord: "" }),
});
type Guardado = z.infer<typeof guardadoSchema>;

function leerGuardados(): Guardado[] {
	let crudo: unknown = [];
	try {
		crudo = JSON.parse(localStorage.getItem(CLAVE) ?? "[]");
	} catch {
		crudo = [];
	}
	if (!Array.isArray(crudo)) return [];
	return crudo
		.map((r) => guardadoSchema.safeParse(r))
		.flatMap((r) => (r.success ? [r.data] : []))
		.map((g) => ({
			...g,
			cols: g.cols.filter((c) => (COLS as readonly string[]).includes(c)),
		}))
		.sort((a, b) => b.creado.localeCompare(a.creado));
}

// null mientras no se lee el navegador (en el servidor y al hidratar).
export function useGuardados() {
	const [lista, setLista] = useState<Guardado[] | null>(null);
	useEffect(() => {
		setLista(leerGuardados());
		const alCambiar = (ev: StorageEvent) => {
			if (ev.key === CLAVE) setLista(leerGuardados());
		};
		window.addEventListener("storage", alCambiar);
		return () => window.removeEventListener("storage", alCambiar);
	}, []);
	const escribir = (cambio: (l: Guardado[]) => Guardado[]) => {
		const nueva = cambio(leerGuardados());
		localStorage.setItem(CLAVE, JSON.stringify(nueva));
		setLista(leerGuardados());
	};
	return { lista, escribir };
}

// --- Reporte en pantalla ------------------------------------------------------------

type Reporte =
	| { tipo: "predef"; key: keyof typeof PREDEF; t: string; d: string }
	| { tipo: "guardado"; key: string; t: string; d: string; row: Guardado }
	| { tipo: "falta"; key: string; t: string; d: string };

const fechaCorta = (iso: string) => {
	const d = new Date(iso);
	return Number.isNaN(d.getTime())
		? ""
		: d.toLocaleDateString("es-PE", {
				day: "numeric",
				month: "short",
				year: "numeric",
			});
};
const nombreSugerido = (t: string) =>
	`${t} (${new Date().toLocaleDateString("es-PE", { day: "numeric", month: "short" })})`;

function reporteDe(rep: string | undefined, lista: Guardado[] | null): Reporte {
	const k = !rep || rep === "pases" || rep === "nuevo" ? "produccion" : rep;
	if (esPredef(k)) return { tipo: "predef", key: k, ...PREDEF[k] };
	if (k.startsWith("g:")) {
		const g = lista?.find((x) => x.id === k.slice(2));
		if (g)
			return {
				tipo: "guardado",
				key: k,
				t: g.nombre,
				d: `Reporte guardado el ${fechaCorta(g.creado)}. Se abre con los filtros con los que lo guardaste; puedes ajustarlos en el panel de filtros.`,
				row: g,
			};
		return lista
			? {
					tipo: "falta",
					key: k,
					t: "Reporte no encontrado",
					d: "Este reporte ya no existe. Elige otro de la lista.",
				}
			: { tipo: "falta", key: k, t: "Cargando reporte…", d: "" };
	}
	return { tipo: "predef", key: "produccion", ...PREDEF.produccion };
}

const filtrosActuales = (f: Filtros): FiltrosGuardados => ({
	q: f.q,
	colf: f.colf,
	fechaop: f.fechaop,
	ord: f.ord,
});
const mismoFiltro = (a: FiltrosGuardados, b: FiltrosGuardados) =>
	JSON.stringify([a.q, a.colf, a.fechaop, a.ord]) ===
	JSON.stringify([b.q, b.colf, b.fechaop, b.ord]);

type Props = {
	datos: Detalle;
	filtros: Filtros;
	cols: string[] | undefined;
	rep: string | undefined;
	actualizar: (cambios: Partial<Busqueda>) => void;
	guardados: ReturnType<typeof useGuardados>;
};

// Reporte en pantalla con sus columnas y encabezados. Un reporte guardado se
// abre con sus columnas; los predeterminados muestran las columnas visibles de
// Detalle de solicitudes. También lo usa "Descargar Excel".
export function verReporte(
	rep: string | undefined,
	lista: Guardado[] | null,
	cols: string[] | undefined,
) {
	const reporte = reporteDe(rep, lista);
	const visibles = columnasVisibles(cols);
	const verCols: Col[] =
		reporte.tipo === "guardado"
			? reporte.row.cols.length
				? (reporte.row.cols as Col[])
				: COLS_INICIO
			: reporte.tipo === "falta"
				? []
				: visibles;
	const heads: Partial<Record<Col, string>> =
		reporte.tipo === "guardado" && esPredef(reporte.row.base)
			? PREDEF[reporte.row.base].heads
			: {};
	const titulo = (k: Col) =>
		reporte.tipo === "guardado" ? (heads[k] ?? lbl(k)) : lbl(k);
	return { reporte, visibles, verCols, titulo };
}

export function Constructor({
	datos,
	filtros,
	cols,
	rep,
	actualizar,
	guardados,
}: Props) {
	const { lista, escribir } = guardados;
	const { reporte, visibles, verCols, titulo } = verReporte(rep, lista, cols);
	const tabla = useRef<HTMLDivElement>(null);
	const [rapido, setRapido] = useState({ msg: "", key: "" });

	const partes = filtroTexto(filtros);
	const n = datos.filtradas;
	const conteo = verCols.length
		? `Mostrando ${fmt(Math.min(n, LIMITE))} de ${fmt(n)} registros` +
			(n > LIMITE ? " (el Excel descarga todos)" : "") +
			(partes.length ? ` · Filtros: ${partes.join(" · ")}` : "") +
			"."
		: "";

	// Guarda un reporte nuevo con los filtros de arriba y lo abre.
	const guardarNuevo = (nombre: string, colsNuevo: string[], base: string) => {
		const id = `r${Date.now().toString(36)}`;
		const row: Guardado = {
			id,
			nombre: nombre.slice(0, 80),
			cols: colsNuevo,
			filtros: filtrosActuales(filtros),
			base,
			creado: new Date().toISOString(),
		};
		try {
			escribir((l) => [...l, row]);
		} catch {
			setRapido({
				msg: "No se pudo guardar el reporte. Inténtalo de nuevo.",
				key: reporte.key,
			});
			return;
		}
		setRapido({
			msg: `Guardado en Mis reportes: “${row.nombre}”.`,
			key: `g:${id}`,
		});
		actualizar({ rep: `g:${id}` });
	};

	return (
		<section id="constructor" role="tabpanel" aria-labelledby="rb-dd">
			<div className="rb-shell">
				<Rail
					reporte={reporte}
					lista={lista}
					filas={n}
					visibles={visibles}
					actualizar={actualizar}
					crear={(nombre) => guardarNuevo(nombre, visibles, "")}
				/>
				<div className="rb-work">
					<Cabecera
						reporte={reporte}
						filtros={filtros}
						msg={rapido.key === reporte.key ? rapido.msg : ""}
						eliminar={(g) => {
							escribir((l) => l.filter((x) => x.id !== g.id));
							actualizar({ rep: "produccion" });
						}}
						guardarFiltros={(g) => {
							try {
								escribir((l) =>
									l.map((x) =>
										x.id === g.id
											? { ...x, filtros: filtrosActuales(filtros) }
											: x,
									),
								);
								setRapido({
									msg: `Filtros guardados en “${g.nombre}”.`,
									key: `g:${g.id}`,
								});
							} catch {
								setRapido({
									msg: "No se pudieron guardar los filtros. Inténtalo de nuevo.",
									key: `g:${g.id}`,
								});
							}
						}}
						guardarComoNuevo={(g) =>
							guardarNuevo(nombreSugerido(g.nombre), g.cols, g.base)
						}
					/>
					<p className="rp-cnt">{conteo}</p>
					<BarraH tabla={tabla} id="tw-reporte" />
					<div className="rp-tablewrap" id="tw-reporte" ref={tabla}>
						<table className="rp-table" id="tabla-reporte">
							<caption className="sr-only">
								{reporte.t}: {conteo}
							</caption>
							<thead>
								<tr>
									{verCols.map((k) => (
										<Encabezado
											key={k}
											k={k}
											texto={titulo(k)}
											ord={filtros.ord}
											onOrden={() =>
												actualizar({ ord: sigOrden(filtros.ord, k) })
											}
										/>
									))}
								</tr>
							</thead>
							<Cuerpo
								filas={datos.filas}
								cols={verCols}
								glosario={datos.glosario}
							/>
						</table>
					</div>
				</div>
			</div>
		</section>
	);
}

function Cuerpo({
	filas,
	cols,
	glosario,
}: {
	filas: FilaDetalle[];
	cols: Col[];
	glosario: Record<string, string>;
}) {
	if (!cols.length) return <tbody />;
	if (!filas.length)
		return (
			<tbody>
				<tr>
					<td className="vacio" colSpan={cols.length}>
						Ningún registro cumple este reporte con los filtros actuales.
					</td>
				</tr>
			</tbody>
		);
	return (
		<tbody>
			{filas.map((r) => (
				<tr key={r.fila}>
					{cols.map((k) => {
						const v = r[k] || "";
						if (k === "estado" && v)
							return (
								<td key={k}>
									<EstadoConInfo estado={v} descripcion={glosario[v.trim()]} />
								</td>
							);
						if (k === "id_solicitud" && !esVacio(v))
							return (
								<td key={k} className="id">
									<EnlaceSol sol={v.trim()} />
								</td>
							);
						return (
							<td
								key={k}
								className={
									k === "id_solicitud" ? "id" : WIDE.has(k) ? "w" : undefined
								}
							>
								{v}
							</td>
						);
					})}
				</tr>
			))}
		</tbody>
	);
}

// --- Selector de reporte, menú y "+ Crear reporte" ----------------------------------

function Rail({
	reporte,
	lista,
	filas,
	visibles,
	actualizar,
	crear,
}: {
	reporte: Reporte;
	lista: Guardado[] | null;
	filas: number;
	visibles: Col[];
	actualizar: Props["actualizar"];
	crear: (nombre: string) => void;
}) {
	const [menu, setMenu] = useState(false);
	const [creando, setCreando] = useState(false);
	const rail = useRef<HTMLElement>(null);
	const boton = useRef<HTMLButtonElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);

	// Cierra el menú al tocar fuera.
	useEffect(() => {
		if (!menu) return;
		const fuera = (ev: MouseEvent) => {
			if (!rail.current?.contains(ev.target as Node)) setMenu(false);
		};
		document.addEventListener("click", fuera);
		return () => document.removeEventListener("click", fuera);
	}, [menu]);
	// Al abrir, el foco va a la opción marcada.
	useEffect(() => {
		if (!menu) return;
		const m = menuRef.current;
		const f =
			m?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
			m?.querySelector<HTMLButtonElement>("button");
		f?.focus();
	}, [menu]);

	const elegir = (fn: () => void) => {
		setMenu(false);
		fn();
		boton.current?.focus();
	};
	const teclas = (ev: React.KeyboardEvent) => {
		const its = [
			...(menuRef.current?.querySelectorAll<HTMLButtonElement>(".rb-mi") ?? []),
		];
		const i = its.indexOf(document.activeElement as HTMLButtonElement);
		if (ev.key === "ArrowDown") {
			ev.preventDefault();
			(its[i + 1] ?? its[0])?.focus();
		} else if (ev.key === "ArrowUp") {
			ev.preventDefault();
			(its[i - 1] ?? its[its.length - 1])?.focus();
		} else if (ev.key === "Escape") {
			setMenu(false);
			boton.current?.focus();
		}
	};

	const opcion = (
		key: string,
		titulo: string,
		meta: string,
		fn: () => void,
	) => {
		const on = reporte.key === key;
		return (
			<button
				key={key}
				type="button"
				className={`rb-mi${on ? " on" : ""}`}
				role="menuitemradio"
				aria-checked={on}
				onClick={() => elegir(fn)}
			>
				<span className="rb-mi-ck">{on ? "✓" : ""}</span>
				<b>{titulo}</b>
				<span className="rb-mi-m">{meta}</span>
			</button>
		);
	};

	return (
		<nav
			className="rb-rail"
			id="lista-reportes"
			aria-label="Reportes"
			ref={rail}
		>
			<div className="rb-selbar">
				<button
					type="button"
					className="rb-dd"
					id="rb-dd"
					ref={boton}
					aria-haspopup="menu"
					aria-expanded={menu}
					onClick={() => {
						setMenu(!menu);
						setCreando(false);
					}}
				>
					<span className="rb-dd-k">Reporte</span>
					<span className="rb-dd-t">{reporte.t}</span>
					<span className="rb-dd-c" aria-hidden="true">
						{menu ? "▴" : "▾"}
					</span>
				</button>
				<button
					type="button"
					className={`rp-pill rb-crear-btn${creando ? " on" : ""}`}
					aria-expanded={creando}
					onClick={() => {
						setMenu(false);
						setCreando(!creando);
					}}
				>
					+ Crear reporte
				</button>
				{reporte.tipo === "predef" ? (
					<span
						className="rb-lock"
						title="Este reporte no se puede editar ni borrar"
					>
						Predeterminado
					</span>
				) : null}
			</div>
			{menu ? (
				<div
					className="rb-menu"
					role="menu"
					aria-label="Elegir reporte"
					ref={menuRef}
					tabIndex={-1}
					onKeyDown={teclas}
				>
					<p className="rb-mg">Predeterminados</p>
					{Object.entries(PREDEF).map(([key, r]) =>
						opcion(key, r.t, "Columnas de Detalle de solicitudes", () =>
							actualizar({
								rep: key,
								q: "",
								ord: "",
								fechaop: "o",
								colf: r.colf ?? {},
							}),
						),
					)}
					<p className="rb-mg">Mis reportes</p>
					{lista === null ? (
						<p className="rb-nota">Cargando tus reportes…</p>
					) : !lista.length ? (
						<p className="rb-nota">
							Aún no guardas reportes. Filtra en el panel de la derecha y pulsa
							“+ Crear reporte”.
						</p>
					) : (
						lista.map((g) =>
							opcion(
								`g:${g.id}`,
								g.nombre,
								`${g.cols.length} columnas · ${fechaCorta(g.creado)}`,
								() => actualizar({ rep: `g:${g.id}`, ...g.filtros }),
							),
						)
					)}
				</div>
			) : null}
			{creando ? (
				<FormCrear
					lista={lista ?? []}
					filas={filas}
					visibles={visibles}
					cerrar={() => setCreando(false)}
					guardar={(nombre) => {
						setCreando(false);
						crear(nombre);
					}}
				/>
			) : null}
		</nav>
	);
}

// Crear reporte: solo pide el nombre y guarda los filtros del panel con las
// columnas visibles del Detalle.
function FormCrear({
	lista,
	filas,
	visibles,
	cerrar,
	guardar,
}: {
	lista: Guardado[];
	filas: number;
	visibles: Col[];
	cerrar: () => void;
	guardar: (nombre: string) => void;
}) {
	const [nombre, setNombre] = useState("");
	const [err, setErr] = useState("");
	const input = useRef<HTMLInputElement>(null);
	useEffect(() => input.current?.focus(), []);

	const fOcultas = FECHAS_COLS.filter((c) => !visibles.includes(c)).length;
	// Nombres usados: los predeterminados y los reportes que ya guardaste.
	const usados = new Set(
		[
			...Object.values(PREDEF).map((r) => r.t),
			...lista.map((g) => g.nombre),
		].map((x) => x.trim().toLowerCase()),
	);
	const base = nombreSugerido("Reporte");
	let sug = base;
	for (let i = 2; usados.has(sug.toLowerCase()); i++) sug = `${base} ${i}`;

	return (
		<form
			className="rb-crear"
			aria-label="Crear reporte"
			onSubmit={(ev) => {
				ev.preventDefault();
				const n = nombre.trim() || sug;
				if (usados.has(n.toLowerCase())) {
					const predef = Object.values(PREDEF).some(
						(r) => r.t.toLowerCase() === n.toLowerCase(),
					);
					setErr(
						predef
							? "Ese nombre es de un reporte predeterminado. Escribe otro nombre."
							: "Ya tienes un reporte con ese nombre. Escribe otro nombre.",
					);
					input.current?.focus();
					return;
				}
				guardar(n);
			}}
		>
			<b>Crear reporte</b>
			<span>
				Se guardan solo tus filtros del panel ({fmt(filas)} registros), con las{" "}
				{visibles.length} columnas visibles del Detalle de solicitudes.
				{fOcultas
					? ` Las ${fOcultas === 1 ? "fecha que ocultaste no se guarda" : `${fOcultas} fechas que ocultaste no se guardan`} en el reporte.`
					: ""}
			</span>
			<label className="rb-crear-lbl">
				Nombre del reporte
				<input
					ref={input}
					type="text"
					id="rb-crear-nombre"
					maxLength={80}
					autoComplete="off"
					placeholder={sug}
					value={nombre}
					aria-invalid={err ? true : undefined}
					onChange={(ev) => {
						setNombre(ev.target.value);
						setErr("");
					}}
					onKeyDown={(ev) => {
						if (ev.key === "Escape") cerrar();
					}}
				/>
			</label>
			{err ? (
				<p className="rb-crear-err" role="alert">
					{err}
				</p>
			) : null}
			<div className="rb-crear-acts">
				<button type="submit" className="rp-pill rb-save">
					Guardar
				</button>
				<button type="button" className="rp-pill" onClick={cerrar}>
					Cancelar
				</button>
			</div>
		</form>
	);
}

// --- Cabecera del reporte con sus acciones ------------------------------------------

function Cabecera({
	reporte,
	filtros,
	msg,
	eliminar,
	guardarFiltros,
	guardarComoNuevo,
}: {
	reporte: Reporte;
	filtros: Filtros;
	msg: string;
	eliminar: (g: Guardado) => void;
	guardarFiltros: (g: Guardado) => void;
	guardarComoNuevo: (g: Guardado) => void;
}) {
	const [borrar, setBorrar] = useState("");
	const partes = filtroTexto(filtros);
	const filtrosTxt = partes.length
		? partes.join("; ")
		: "sin filtros (todas las filas)";
	const g = reporte.tipo === "guardado" ? reporte.row : null;
	const igual = g ? mismoFiltro(g.filtros, filtrosActuales(filtros)) : true;
	return (
		<div className="rb-cab" id="reporte-cabecera">
			<div className="rb-cab-tx">
				{reporte.tipo === "falta" ? (
					<h2 className="rp-h2">{reporte.t}</h2>
				) : null}
				{reporte.d ? <p className="rp-sub">{reporte.d}</p> : null}
			</div>
			{g ? (
				<>
					<div className="rb-acts">
						{borrar === g.id ? (
							<>
								<span className="rb-conf">
									¿Eliminar este reporte? No se puede deshacer.
								</span>
								<button
									type="button"
									className="rp-pill rb-danger"
									onClick={() => {
										setBorrar("");
										eliminar(g);
									}}
								>
									Eliminar
								</button>
								<button
									type="button"
									className="rp-pill"
									onClick={() => setBorrar("")}
								>
									Cancelar
								</button>
							</>
						) : (
							<button
								type="button"
								className="rp-pill rb-ghost"
								onClick={() => setBorrar(g.id)}
							>
								Eliminar
							</button>
						)}
					</div>
					<div className="rb-quick">
						<div className="rb-quick-tx">
							{igual ? (
								<>
									<b>Este reporte usa los filtros actuales</b>
									<span>
										Si cambias la segmentación, aquí podrás guardar los nuevos
										filtros. Filtros: {filtrosTxt}.
									</span>
								</>
							) : (
								<>
									<b>Cambiaste los filtros</b>
									<span>Nuevos filtros: {filtrosTxt}.</span>
								</>
							)}
						</div>
						<div className="rb-quick-acts">
							{igual ? null : (
								<>
									<button
										type="button"
										className="rp-pill rb-save"
										onClick={() => guardarFiltros(g)}
									>
										Guardar filtros en este reporte
									</button>
									<button
										type="button"
										className="rp-pill"
										onClick={() => guardarComoNuevo(g)}
									>
										Guardar como reporte nuevo
									</button>
								</>
							)}
						</div>
						<p className="rb-quick-msg" aria-live="polite">
							{msg}
						</p>
					</div>
				</>
			) : null}
		</div>
	);
}
