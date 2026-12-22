// Marco de la reportería: encabezado (logo, archivo cargado, Cargar Archivo,
// Descargar Excel, pestañas) y el panel de filtros a la derecha. Copia la
// estructura y las clases de la web original para que se vea igual.

import { getRouteApi, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	type Filtros,
	filtroTexto,
	fmt,
	nFiltros,
	tareasPorDefecto,
} from "#/lib/balas";
import { esAdmin, SIN_PERMISO } from "#/lib/cuenta";
import type { FuenteLibro } from "#/lib/excel/descargar";
import type { Carga, Marco as DatosMarco } from "#/server/balas";
import {
	type Aplicado,
	cargarExcel,
	compararExcel,
} from "#/server/sincronizar";
import { porDefecto } from "./busqueda";
import { MenuUsuario } from "./Cuenta";
import { FichaAbierta } from "./Ficha";
import { PanelFiltros } from "./PanelFiltros";
import { type Revision, Sincronizar } from "./Sincronizar";

const sesionApi = getRouteApi("/_sesion");

// Al cambiar de pestaña se conserva la URL (filtros, reporte, filtros de
// tareas) sin los parámetros que tienen su valor por defecto.
const DEFECTOS: Record<string, unknown> = {
	...porDefecto,
	...tareasPorDefecto,
};
export const sinDefectos = (prev: Record<string, unknown>) =>
	Object.fromEntries(
		Object.entries(prev).filter(
			([k, v]) =>
				v !== undefined &&
				k !== "sol" &&
				// La búsqueda y el resaltado del Glosario son solo de esa pestaña.
				k !== "gq" &&
				k !== "gsel" &&
				!(k in DEFECTOS && JSON.stringify(v) === JSON.stringify(DEFECTOS[k])),
		),
	);

export type Pestana =
	| "detalle"
	| "resumen"
	| "constructor"
	| "tareas"
	| "glosario";

export const PESTANAS: { id: Pestana; to: string; t: string }[] = [
	{ id: "detalle", to: "/", t: "Detalle de solicitudes" },
	{ id: "resumen", to: "/resumen", t: "Resumen ejecutivo" },
	{ id: "constructor", to: "/constructor", t: "Constructor de Reportes" },
	{ id: "tareas", to: "/tareas", t: "Tareas Solicitudes" },
	{ id: "glosario", to: "/glosario", t: "Glosario" },
];

const ZONA = "America/Lima";
function fuenteTxt(c: Carga) {
	const f = new Date(c.cargadoEn);
	const dia = f.toLocaleDateString("es-PE", {
		day: "numeric",
		month: "short",
		year: "numeric",
		timeZone: ZONA,
	});
	const hora = f.toLocaleTimeString("es-PE", {
		hour: "2-digit",
		minute: "2-digit",
		timeZone: ZONA,
	});
	return `, cargado el ${dia} a las ${hora}`;
}

const IcoSubir = () => (
	<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
		<path
			d="M8 11V3m0 0L5 6m3-3 3 3M3 12.5h10"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.6"
			strokeLinecap="round"
			strokeLinejoin="round"
		/>
	</svg>
);

// Lee el Excel en el navegador y pide al servidor la comparación con la base;
// el modal Sincronizar muestra los cambios y los aplica si se confirma.
function useCargarArchivo() {
	const router = useRouter();
	const [msg, setMsg] = useState<{ t: string; err?: boolean } | null>(null);
	const [ocupado, setOcupado] = useState(false);
	const [revision, setRevision] = useState<Revision | null>(null);
	// useServerFn: si la sesión venció, el servidor responde con un redirect a
	// /login y así el router lo sigue.
	const comparar = useServerFn(compararExcel);
	const aplicarExcel = useServerFn(cargarExcel);
	const cargar = useCallback(
		async (file: File | undefined) => {
			if (!file) return;
			if (!/\.(xlsx|xlsm)$/i.test(file.name)) {
				setMsg({
					t: `“${file.name}” no es un Excel .xlsx. Si es un .xls antiguo, ábrelo en Excel y guárdalo como .xlsx.`,
					err: true,
				});
				return;
			}
			setMsg({ t: `Leyendo “${file.name}”…` });
			setOcupado(true);
			try {
				const { abrirExcel, leerLibroBalas } = await import(
					"#/lib/excel-balas"
				);
				let libro: ReturnType<typeof leerLibroBalas>;
				try {
					libro = leerLibroBalas(await abrirExcel(await file.arrayBuffer()));
				} catch (e) {
					const m = e instanceof Error ? e.message : "";
					setMsg({
						t: m.startsWith("El archivo no tiene")
							? m
							: `“${file.name}” no se pudo abrir como Excel .xlsx. Ábrelo en Excel y guárdalo de nuevo como .xlsx.`,
						err: true,
					});
					return;
				}
				const archivo = {
					archivo: file.name,
					registros: libro.registros,
					tareas: libro.tareas,
					listas: libro.listas,
					conGlosario: libro.conGlosario,
					glosario: libro.glosario,
				};
				setMsg({ t: `Comparando “${file.name}” con lo que ya está cargado…` });
				const comparacion = await comparar({ data: archivo });
				setMsg(null);
				setRevision({
					archivo,
					comparacion,
					observaciones: libro.observaciones,
					conTareas: libro.conTareas,
				});
			} catch (e) {
				console.error(e);
				setMsg({
					t:
						e instanceof Error && e.message === SIN_PERMISO
							? SIN_PERMISO
							: `No se pudo leer “${file.name}”. Revisa que sea el Excel de balas de plata y vuelve a intentarlo.`,
					err: true,
				});
			} finally {
				setOcupado(false);
			}
		},
		[comparar],
	);
	const aplicar = useCallback(async () => {
		if (!revision) return;
		const c = await aplicarExcel({
			data: {
				...revision.archivo,
				version: revision.comparacion.version,
			},
		});
		await router.invalidate();
		setRevision(null);
		setMsg({
			t: textoAplicado(c, revision.archivo.archivo, revision.conTareas),
			err: !revision.conTareas,
		});
	}, [revision, router, aplicarExcel]);
	const cancelar = useCallback(() => {
		setRevision(null);
		setMsg({ t: "Carga cancelada: no se cambió nada." });
	}, []);
	return { cargar, msg, ocupado, revision, aplicar, cancelar };
}

function textoAplicado(c: Aplicado, archivo: string, conTareas: boolean) {
	const partes = [
		c.nuevos &&
			`${fmt(c.nuevos)} ${c.nuevos === 1 ? "registro nuevo" : "registros nuevos"}`,
		c.actualizados &&
			`${fmt(c.actualizados)} ${c.actualizados === 1 ? "actualizado" : "actualizados"}`,
		c.eliminados &&
			`${fmt(c.eliminados)} ${c.eliminados === 1 ? "pasa" : "pasan"} a eliminado`,
		c.reactivados &&
			`${fmt(c.reactivados)} ${c.reactivados === 1 ? "reactivado" : "reactivados"}`,
		c.tareasNuevas +
			c.tareasActualizadas +
			c.tareasEliminadas +
			c.tareasReactivadas &&
			`tareas: ${[
				c.tareasNuevas &&
					`${c.tareasNuevas} ${c.tareasNuevas === 1 ? "nueva" : "nuevas"}`,
				c.tareasActualizadas &&
					`${c.tareasActualizadas} ${c.tareasActualizadas === 1 ? "actualizada" : "actualizadas"}`,
				c.tareasEliminadas &&
					`${c.tareasEliminadas} ${c.tareasEliminadas === 1 ? "pasa" : "pasan"} a eliminado`,
				c.tareasReactivadas &&
					`${c.tareasReactivadas} ${c.tareasReactivadas === 1 ? "reactivada" : "reactivadas"}`,
			]
				.filter(Boolean)
				.join(", ")}`,
		c.glosarioNuevos + c.glosarioActualizados &&
			`glosario: ${[
				c.glosarioNuevos &&
					`${c.glosarioNuevos} ${c.glosarioNuevos === 1 ? "estado nuevo" : "estados nuevos"}`,
				c.glosarioActualizados &&
					`${c.glosarioActualizados} ${c.glosarioActualizados === 1 ? "actualizado" : "actualizados"}`,
			]
				.filter(Boolean)
				.join(", ")}`,
	].filter(Boolean);
	return (
		`Listo: “${archivo}” cargado${partes.length ? ` (${partes.join("; ")})` : ", sin cambios"}.` +
		(conTareas ? "" : " Este archivo no tiene la hoja Tareas.")
	);
}

// En celular el panel es una hoja que sube desde abajo y empieza cerrada; en
// escritorio se recuerda si la persona lo ocultó.
function usePanel() {
	const [abierto, setAbierto] = useState<boolean | null>(null);
	const [movil, setMovil] = useState(false);
	useEffect(() => {
		const mq = window.matchMedia("(max-width: 999px)");
		const pref = () => {
			try {
				return localStorage.getItem("bp-filtros");
			} catch {
				return null;
			}
		};
		const aplicar = () => {
			setMovil(mq.matches);
			setAbierto(mq.matches ? false : pref() !== "0");
		};
		aplicar();
		mq.addEventListener("change", aplicar);
		return () => mq.removeEventListener("change", aplicar);
	}, []);
	const alternar = () => {
		const nuevo = !abierto;
		setAbierto(nuevo);
		if (!movil)
			try {
				localStorage.setItem("bp-filtros", nuevo ? "1" : "0");
			} catch {
				/* sin almacenamiento */
			}
	};
	return { abierto, movil, alternar, cerrar: () => setAbierto(false) };
}

export function Marco({
	pestana,
	datos,
	filtros,
	actualizar,
	lateral,
	fuenteExcel,
	sinPanel = false,
	children,
}: {
	pestana: Pestana;
	// Con "lateral" (pestaña Tareas) el panel muestra sus propios filtros y no
	// necesita la segmentación de solicitudes.
	datos: Pick<DatosMarco, "carga" | "hoja"> & Partial<DatosMarco>;
	filtros: Filtros;
	actualizar: (cambios: Partial<Filtros>) => void;
	lateral?: { etiqueta: string; contenido: React.ReactNode };
	// Lo que baja "Descargar Excel" en esta pestaña.
	fuenteExcel?: () => Promise<FuenteLibro>;
	// Sin panel de filtros ni "Descargar Excel" (pestaña Glosario).
	sinPanel?: boolean;
	children: React.ReactNode;
}) {
	const { cargar, msg, ocupado, revision, aplicar, cancelar } =
		useCargarArchivo();
	// Solo un admin carga el Excel; el lector no ve el botón ni puede arrastrarlo.
	const { usuario } = sesionApi.useLoaderData();
	const admin = esAdmin(usuario.rol);
	const panel = usePanel();
	const input = useRef<HTMLInputElement>(null);
	const raiz = useRef<HTMLDivElement>(null);
	const hoja = useRef<HTMLElement>(null);
	const toggle = useRef<HTMLButtonElement>(null);
	const [dlMsg, setDlMsg] = useState("");
	const [dlOcupado, setDlOcupado] = useState(false);
	const descargar = async () => {
		setDlOcupado(true);
		setDlMsg("Preparando el reporte…");
		try {
			const [src, { descargarLibro }] = await Promise.all([
				fuenteExcel ? fuenteExcel() : Promise.reject(new Error("sin fuente")),
				import("#/lib/excel/descargar"),
			]);
			setDlMsg(
				descargarLibro(src, {
					filtros: filtroTexto(filtros),
					archivo: datos.carga?.archivo ?? null,
				}),
			);
		} catch {
			setDlMsg("No se pudo generar el Excel.");
		} finally {
			setDlOcupado(false);
		}
	};
	const vacio = datos.hoja === 0;

	// Arrastrar el Excel a cualquier parte de la página
	useEffect(() => {
		if (!admin) return;
		let cnt = 0;
		const hayArchivo = (e: DragEvent) =>
			[...(e.dataTransfer?.types ?? [])].includes("Files");
		const entra = (e: DragEvent) => {
			if (hayArchivo(e)) {
				cnt++;
				raiz.current?.classList.add("bp-drop");
			}
		};
		const sale = () => {
			cnt = Math.max(0, cnt - 1);
			if (!cnt) raiz.current?.classList.remove("bp-drop");
		};
		const sobre = (e: DragEvent) => {
			if (hayArchivo(e)) e.preventDefault();
		};
		const suelta = (e: DragEvent) => {
			e.preventDefault();
			cnt = 0;
			raiz.current?.classList.remove("bp-drop");
			cargar(e.dataTransfer?.files?.[0]);
		};
		window.addEventListener("dragenter", entra);
		window.addEventListener("dragleave", sale);
		window.addEventListener("dragover", sobre);
		window.addEventListener("drop", suelta);
		return () => {
			window.removeEventListener("dragenter", entra);
			window.removeEventListener("dragleave", sale);
			window.removeEventListener("dragover", sobre);
			window.removeEventListener("drop", suelta);
		};
	}, [cargar, admin]);

	// Escape cierra la hoja de filtros en celular
	const { movil, abierto, cerrar } = panel;
	useEffect(() => {
		const esc = (e: KeyboardEvent) => {
			if (e.key === "Escape" && movil && abierto) {
				cerrar();
				toggle.current?.focus();
			}
		};
		document.addEventListener("keydown", esc);
		return () => document.removeEventListener("keydown", esc);
	}, [movil, abierto, cerrar]);

	const n = nFiltros(filtros);
	// Antes de hidratar (abierto === null) se asume escritorio: panel abierto.
	const textoToggle =
		panel.abierto !== false
			? panel.movil
				? "Cerrar filtros"
				: "Ocultar filtros"
			: `Filtros${n ? ` (${n})` : ""}`;
	// Antes de saber si es celular, el CSS de reporteria-app.css oculta la hoja.
	const shell = `rp-shell${sinPanel || panel.abierto === false ? " sin-filtros" : ""}${!sinPanel && panel.abierto === null ? " ft-auto" : ""}`;

	const botonCargar = (clase: string) => (
		<button
			type="button"
			className={clase}
			disabled={ocupado}
			onClick={() => input.current?.click()}
		>
			<IcoSubir />
			Cargar Archivo
		</button>
	);

	return (
		<div className={`rp${vacio ? " bp-vacio" : ""}`} ref={raiz}>
			<header className="rp-head" id="encabezado">
				<div className="rp-wrap">
					<div className="rp-top">
						<div className="rp-logo">
							<img
								src="/efectibank.png"
								alt="Efectibank"
								width={149}
								height={28}
							/>
						</div>
						<span className="rp-src">
							{datos.carga ? (
								<>
									<b>{datos.carga.archivo}</b>
									{fuenteTxt(datos.carga)} · {fmt(datos.hoja)} registros
								</>
							) : (
								"Sin archivo cargado"
							)}
						</span>
						<MenuUsuario />
					</div>
					<div className="rp-title">
						<div>
							<h1>Solicitudes – Balas de plata</h1>
							<p>
								{n
									? `${n} ${n === 1 ? "filtro aplicado" : "filtros aplicados"} sobre toda la hoja.`
									: "Toda la hoja, sin filtros."}
							</p>
						</div>
						<div className="rp-dl">
							<div className="rp-dl-btns">
								{admin ? botonCargar("rp-pill rp-cargar") : null}
								<input
									type="file"
									ref={input}
									accept=".xlsx,.xlsm,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
									hidden
									onChange={(e) => {
										const f = e.target.files?.[0];
										e.target.value = "";
										cargar(f);
									}}
								/>
								{sinPanel ? null : (
									<button
										type="button"
										className="rp-pill"
										id="descargar"
										disabled={dlOcupado}
										onClick={descargar}
									>
										<svg
											width="16"
											height="16"
											viewBox="0 0 16 16"
											aria-hidden="true"
										>
											<path
												d="M8 2v8m0 0L5 7m3 3 3-3M3 12.5h10"
												fill="none"
												stroke="currentColor"
												strokeWidth="1.6"
												strokeLinecap="round"
												strokeLinejoin="round"
											/>
										</svg>
										Descargar Excel
									</button>
								)}
							</div>
							<small
								id="carga-msg"
								aria-live="polite"
								className={msg?.err ? "err" : undefined}
							>
								{msg?.t ?? ""}
							</small>
							<small id="dl-msg" aria-live="polite">
								{dlMsg}
							</small>
						</div>
					</div>
					<div className="rp-tabsrow">
						<nav className="rp-tabs" id="pestanas" aria-label="Pestañas">
							{PESTANAS.map((p) => (
								<Link
									key={p.id}
									to={p.to}
									search={sinDefectos}
									aria-current={p.id === pestana ? "page" : undefined}
									className={`rp-pill${p.id === pestana ? " on" : ""}`}
								>
									{p.t}
								</Link>
							))}
						</nav>
						{sinPanel ? null : (
							<button
								type="button"
								className="rp-pill rp-ftog"
								id="filtros-toggle"
								ref={toggle}
								aria-controls="filtros"
								aria-expanded={panel.abierto !== false}
								onClick={() => {
									panel.alternar();
									if (!panel.abierto && panel.movil)
										requestAnimationFrame(() => hoja.current?.focus());
								}}
							>
								<svg
									width="16"
									height="16"
									viewBox="0 0 16 16"
									aria-hidden="true"
								>
									<path
										d="M2.5 3.5h11l-4.2 5v4l-2.6 1.2V8.5z"
										fill="none"
										stroke="currentColor"
										strokeWidth="1.5"
										strokeLinejoin="round"
									/>
								</svg>
								<span>{textoToggle}</span>
							</button>
						)}
					</div>
				</div>
			</header>
			<div className={shell} id="cuerpo">
				{sinPanel ? null : (
					<section
						className="rp-bar rp-side"
						id="filtros"
						aria-label={lateral?.etiqueta ?? "Filtros"}
						tabIndex={-1}
						ref={hoja}
					>
						{lateral ? (
							lateral.contenido
						) : (
							<PanelFiltros
								filtros={filtros}
								segmentos={datos.segmentos ?? []}
								filtradas={datos.filtradas ?? 0}
								actualizar={actualizar}
							/>
						)}
						<div className="rp-side-foot">
							<button
								type="button"
								className="rp-pill rp-primary"
								onClick={() => {
									panel.cerrar();
									toggle.current?.focus();
								}}
							>
								Ver resultados
							</button>
						</div>
					</section>
				)}
				<main className="rp-main" id="contenido">
					<div className="rp-wrap">
						{vacio ? (
							<SinArchivo
								boton={
									admin ? botonCargar("rp-pill rp-primary rp-vacio-btn") : null
								}
								msg={msg}
							/>
						) : (
							children
						)}
					</div>
				</main>
			</div>
			<FichaAbierta version={datos.carga?.cargadoEn ?? ""} />
			{revision ? (
				<Sincronizar
					revision={revision}
					onAplicar={aplicar}
					onCancelar={cancelar}
				/>
			) : null}
		</div>
	);
}

function SinArchivo({
	boton,
	msg,
}: {
	boton: React.ReactNode;
	msg: { t: string; err?: boolean } | null;
}) {
	return (
		<section id="sin-archivo" className="rp-vacio" aria-labelledby="vacio-t">
			<div className="rp-vacio-card">
				<div className="rp-vacio-ico" aria-hidden="true">
					<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
						<rect
							x="7"
							y="4"
							width="26"
							height="32"
							rx="4"
							fill="#fff"
							stroke="#002849"
							strokeWidth="2"
						/>
						<path
							d="M13 14h14M13 20h14M13 26h9"
							stroke="#002849"
							strokeWidth="2"
							strokeLinecap="round"
						/>
						<circle cx="31" cy="31" r="7" fill="#fcd700" />
						<path
							d="M31 34.5v-7m0 0-3 3m3-3 3 3"
							stroke="#002849"
							strokeWidth="1.8"
							fill="none"
							strokeLinecap="round"
							strokeLinejoin="round"
						/>
					</svg>
				</div>
				{boton ? (
					<>
						<h2 id="vacio-t">Carga el Excel de solicitudes para empezar</h2>
						<p>
							Usa el archivo de balas de plata (.xlsx). El dashboard lee la hoja{" "}
							<b>Reqs_instalados_V1</b> para las solicitudes y la hoja{" "}
							<b>Tareas</b> para las tareas, enlazadas por{" "}
							<b>id_solicitud_equipo</b>.
						</p>
						{boton}
						<p className="rp-vacio-sub">
							También puedes arrastrar el archivo a esta página.
						</p>
					</>
				) : (
					<>
						<h2 id="vacio-t">Todavía no hay un Excel cargado</h2>
						<p>
							Un administrador tiene que cargar el archivo de balas de plata.
							Cuando lo haga, aquí vas a ver las solicitudes.
						</p>
					</>
				)}
				<p
					className={`rp-vacio-msg${msg?.err ? " err" : ""}`}
					aria-live="polite"
				>
					{msg?.t ?? ""}
				</p>
			</div>
		</section>
	);
}
