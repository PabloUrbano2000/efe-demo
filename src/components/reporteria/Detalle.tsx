// Pestaña "Detalle de solicitudes" (port de filtros.js de la web original):
// titular, columnas visibles, fechas en el reporte y la tabla con sus tareas.

import { Fragment, useEffect, useRef, useState } from "react";
import {
	COLS,
	type Col,
	columnasVisibles,
	esVacio,
	FECHAS_COLS,
	type Filtros,
	fCorto,
	filtroTexto,
	fmt,
	lbl,
	sigOrden,
	type TareaVista,
	VISTAS,
	WIDE,
} from "#/lib/balas";
import {
	type Detalle as DatosDetalle,
	type FilaDetalle,
	LIMITE,
} from "#/server/balas";
import { BarraH } from "./BarraH";
import { EstadoConInfo } from "./EstadoConInfo";
import { EnlaceSol } from "./Ficha";

type Props = {
	datos: DatosDetalle;
	filtros: Filtros;
	cols: string[] | undefined;
	actualizar: (cambios: Partial<Filtros>) => void;
	setCols: (cols: string[]) => void;
};

export function Detalle({ datos, filtros, cols, actualizar, setCols }: Props) {
	const visibles = columnasVisibles(cols);
	const tabla = useRef<HTMLDivElement>(null);
	const partes = filtroTexto(filtros);
	const n = datos.filtradas;
	const conteo =
		`Mostrando ${fmt(Math.min(n, LIMITE))} de ${fmt(n)} registros` +
		(n > LIMITE ? " (el Excel descarga todos)" : "") +
		` · ${fmt(datos.hoja)} en la hoja` +
		(partes.length ? ` · Filtros: ${partes.join(" · ")}` : "") +
		".";

	return (
		<section id="detalle" role="tabpanel">
			<div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
				<div>
					<h2 className="rp-h2">Detalle de solicitudes</h2>
					<p className="rp-sub">
						Todas las columnas de la hoja Reqs_instalados_V1, con los filtros
						del panel de la derecha.
					</p>
				</div>
				<p className="rp-lead" id="titular">
					Con los filtros actuales hay <b>{fmt(datos.unicas)}</b> solicitudes (
					<b>{fmt(datos.filtradas)}</b> registros por equipo):{" "}
					<b>{fmt(datos.prd)}</b> en Producción, <b>{fmt(datos.pre)}</b> en
					Pre-Producción y <b>{fmt(datos.sin)}</b> sin estado.
				</p>
				<Columnas conteo={conteo} visibles={visibles} setCols={setCols} />
				<FechasReporte
					visibles={visibles}
					filtros={filtros}
					setCols={setCols}
				/>
				<BarraH tabla={tabla} id="tw-detalle" />
				<div className="rp-tablewrap" id="tw-detalle" ref={tabla}>
					<table className="rp-table">
						<caption className="sr-only">
							Detalle de solicitudes: {conteo}
						</caption>
						<thead>
							<tr>
								{visibles.map((k) => (
									<Encabezado
										key={k}
										k={k}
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
							cols={visibles}
							glosario={datos.glosario}
						/>
					</table>
				</div>
			</div>
		</section>
	);
}

export function Encabezado({
	k,
	ord,
	onOrden,
	texto,
}: {
	k: string;
	ord: string;
	onOrden: () => void;
	texto?: string;
}) {
	const est = ord === k ? "ascending" : ord === `-${k}` ? "descending" : "none";
	return (
		<th
			scope="col"
			className="ord"
			tabIndex={0}
			aria-sort={est}
			title={
				est === "none"
					? "Ordenar por esta columna"
					: est === "ascending"
						? "Ordenado de menor a mayor. Clic para invertir"
						: "Ordenado de mayor a menor. Clic para volver al orden del Excel"
			}
			onClick={onOrden}
			onKeyDown={(e) => {
				if (e.key === "Enter" || e.key === " ") {
					e.preventDefault();
					onOrden();
				}
			}}
		>
			{texto ?? lbl(k)}
			<span className="ord-ar" aria-hidden="true">
				{est === "ascending" ? "▲" : est === "descending" ? "▼" : "↕"}
			</span>
		</th>
	);
}

const tTxt = (info: { n: number; pend: number }) =>
	info.pend
		? `${info.pend} de ${info.n} pendiente${info.pend > 1 ? "s" : ""}`
		: `${info.n} concluida${info.n > 1 ? "s" : ""}`;

function Cuerpo({
	filas,
	cols,
	glosario,
}: {
	filas: FilaDetalle[];
	cols: Col[];
	glosario: Record<string, string>;
}) {
	const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
	if (!filas.length)
		return (
			<tbody>
				<tr>
					<td className="vacio" colSpan={cols.length}>
						Ninguna solicitud cumple estos filtros. Usa “Limpiar filtros” para
						ver todas.
					</td>
				</tr>
			</tbody>
		);
	const alternar = (fila: string) =>
		setAbiertas((s) => {
			const n = new Set(s);
			if (n.has(fila)) n.delete(fila);
			else n.add(fila);
			return n;
		});
	return (
		<tbody>
			{filas.map((r) => {
				const abierta = abiertas.has(r.fila);
				return (
					<Fragment key={r.fila}>
						<tr>
							{cols.map((k) => (
								<Celda
									key={k}
									k={k}
									r={r}
									abierta={abierta}
									onTareas={() => alternar(r.fila)}
									glosario={glosario}
								/>
							))}
						</tr>
						{cols.includes("tareas") && abierta && r.info ? (
							<tr className="rp-subtr">
								<td colSpan={cols.length}>
									<TablaTareas items={r.info.items} />
								</td>
							</tr>
						) : null}
					</Fragment>
				);
			})}
		</tbody>
	);
}

function Celda({
	k,
	r,
	abierta,
	onTareas,
	glosario,
}: {
	k: Col;
	r: FilaDetalle;
	abierta: boolean;
	onTareas: () => void;
	glosario: Record<string, string>;
}) {
	if (k === "tareas") {
		const info = r.info;
		if (!info)
			return (
				<td>
					<span className="rp-tar none">Sin tareas</span>
				</td>
			);
		return (
			<td>
				<button
					type="button"
					className={`rp-tar ${info.pend ? "pend" : "ok"}`}
					aria-expanded={abierta}
					aria-label={`${abierta ? "Ocultar" : "Ver"} tareas de la solicitud ${r.id_solicitud}: ${tTxt(info)}`}
					onClick={onTareas}
				>
					<span className="chev">{abierta ? "▾" : "▸"}</span>
					<span>{tTxt(info)}</span>
					{info.alerta ? (
						<span
							className="warn"
							title="Hay una tarea con datos que no coinciden con este registro"
						>
							!
						</span>
					) : null}
				</button>
			</td>
		);
	}
	const v = r[k] || "";
	if (k === "estado" && v)
		return (
			<td>
				<EstadoConInfo estado={v} descripcion={glosario[v.trim()]} />
			</td>
		);
	if (k === "id_solicitud" && !esVacio(v))
		return (
			<td className="id">
				<EnlaceSol sol={v.trim()} />
			</td>
		);
	return (
		<td className={k === "id_solicitud" ? "id" : WIDE.has(k) ? "w" : undefined}>
			{v}
		</td>
	);
}

export function TablaTareas({
	items,
	conSol = false,
}: {
	items: TareaVista[];
	conSol?: boolean;
}) {
	const cab = conSol
		? [
				"ID tarea",
				"Solicitud",
				"Nombre / proyecto",
				"Equipo",
				"Tarea",
				"Estado",
				"Fecha fin",
				"Responsable",
				"Comentarios",
			]
		: [
				"ID tarea",
				"Tarea",
				"Estado",
				"Fecha fin",
				"Responsable",
				"Comentarios",
			];
	return (
		<table className="rp-subt">
			<thead>
				<tr>
					{cab.map((h) => (
						<th key={h} scope="col">
							{h}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{items.map((t) => (
					<tr key={t.id_tarea}>
						<td className="id">{t.id_tarea || "—"}</td>
						{conSol ? (
							<>
								<td>
									{t.solicitud && !/^-+$/.test(t.solicitud) ? t.solicitud : "—"}
								</td>
								<td>{t.nombre_solicitud || "—"}</td>
								<td>{t.equipo || "Sin equipo"}</td>
							</>
						) : null}
						<td>
							{t.tarea || "—"}
							{t.aviso ? (
								<span
									className={`rp-aviso${t.aviso === "Sin equipo" ? " suave" : ""}`}
								>
									{t.aviso}
								</span>
							) : null}
						</td>
						<td>
							<span className={`rp-tst ${t.pend ? "pend" : "ok"}`}>
								{t.estado_tarea_solicitud || "Sin estado"}
							</span>
						</td>
						<td>{t.fecha_fin_tarea || "—"}</td>
						<td>{t.Responsable || "—"}</td>
						<td>{t.Comentarios || ""}</td>
					</tr>
				))}
			</tbody>
		</table>
	);
}

// "Columnas visibles": vistas predefinidas y casillas por columna.
function Columnas({
	conteo,
	visibles,
	setCols,
}: {
	conteo: string;
	visibles: Col[];
	setCols: (cols: string[]) => void;
}) {
	const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
	const caja = useRef<HTMLDivElement>(null);
	const pop = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!pos) return;
		const fuera = (e: MouseEvent) => {
			if (!pop.current?.contains(e.target as Node)) setPos(null);
		};
		const esc = (e: KeyboardEvent) => {
			if (e.key === "Escape") setPos(null);
		};
		document.addEventListener("click", fuera);
		document.addEventListener("keydown", esc);
		return () => {
			document.removeEventListener("click", fuera);
			document.removeEventListener("keydown", esc);
		};
	}, [pos]);
	const on = new Set(visibles);
	const ancho = caja.current?.clientWidth ?? 800;
	return (
		<div className="rp-colsbar" id="columnas-detalle" ref={caja}>
			<p className="rp-cnt">{conteo}</p>
			<button
				type="button"
				className="rp-pill"
				id="cols-open"
				aria-haspopup="true"
				aria-expanded={!!pos}
				onClick={(e) => {
					e.stopPropagation();
					const b = e.currentTarget;
					setPos(
						pos
							? null
							: { left: b.offsetLeft, top: b.offsetTop + b.offsetHeight + 6 },
					);
				}}
			>
				<span className="k">Columnas visibles:</span>
				<span>
					{visibles.length} de {COLS.length}
				</span>
			</button>
			<div
				className="rp-pop"
				ref={pop}
				style={
					pos
						? {
								left: Math.max(0, Math.min(pos.left, ancho - 300)),
								top: pos.top,
							}
						: undefined
				}
			>
				{pos ? (
					<>
						<h4>Vistas</h4>
						<div className="rp-opts">
							{VISTAS.map((v) => (
								<button
									key={v.t}
									type="button"
									className="rp-opt"
									style={{
										border: 0,
										background: "none",
										width: "100%",
										textAlign: "left",
										font: "inherit",
										fontSize: 13,
										color: "inherit",
									}}
									onClick={() => setCols(v.c ? [...v.c] : [...COLS])}
								>
									{v.t}
								</button>
							))}
						</div>
						<h4>Columnas</h4>
						<div className="rp-opts">
							{COLS.map((c) => (
								<label key={c} className="rp-opt">
									<input
										type="checkbox"
										checked={on.has(c)}
										onChange={(e) => {
											const s = new Set<string>(visibles);
											if (e.target.checked) s.add(c);
											else s.delete(c);
											const next = COLS.filter((k) => s.has(k));
											setCols(next.length ? next : [c]);
										}}
									/>
									<span>{lbl(c)}</span>
								</label>
							))}
						</div>
					</>
				) : null}
			</div>
		</div>
	);
}

// "Fechas en el reporte": muestra u oculta las columnas de fecha.
function FechasReporte({
	visibles,
	filtros,
	setCols,
}: {
	visibles: Col[];
	filtros: Filtros;
	setCols: (cols: string[]) => void;
}) {
	const vis = new Set<string>(visibles);
	const onF = FECHAS_COLS.filter((c) => vis.has(c));
	const setFechas = (keep: Set<string>) => {
		const s = new Set<string>(visibles);
		for (const c of FECHAS_COLS) {
			if (keep.has(c)) s.add(c);
			else s.delete(c);
		}
		const next = COLS.filter((k) => s.has(k));
		setCols(next.length ? next : ["id_solicitud"]);
	};
	const ocultas = Object.entries(filtros.colf)
		.filter(
			([c, v]) =>
				c.startsWith("fecha") &&
				(Array.isArray(v) ? v.length : true) &&
				!vis.has(c),
		)
		.map(([c]) => fCorto(c));
	return (
		// biome-ignore lint/a11y/useSemanticElements: mismo marcado que la web original (un fieldset cambia el diseño)
		<div
			className="rp-fechas"
			id="fechas-reporte"
			role="group"
			aria-label="Fechas en el reporte"
		>
			<span className="k">Fechas en el reporte:</span>
			{FECHAS_COLS.map((c) => {
				const on = vis.has(c);
				return (
					<button
						key={c}
						type="button"
						className={`rp-fch${on ? " on" : ""}`}
						aria-pressed={on}
						title={`${on ? "Ocultar" : "Mostrar"} “${lbl(c)}” en la tabla y en el Excel`}
						onClick={() => {
							const s = new Set<string>(onF);
							if (on) s.delete(c);
							else s.add(c);
							setFechas(s);
						}}
					>
						{fCorto(c)}
					</button>
				);
			})}
			<span className="pre">
				<span className="k2">Atajos:</span>
				{(
					[
						["Hitos clave", ["fecha_tentativa_producción", "fecha_produccion"]],
						["Ciclo completo", FECHAS_COLS],
						["Ninguna", []],
					] as [string, readonly string[]][]
				).map(([t, cs]) => {
					const sel = cs.length === onF.length && cs.every((k) => vis.has(k));
					return (
						<button
							key={t}
							type="button"
							className={`rp-link${sel ? " sel" : ""}`}
							aria-pressed={sel}
							onClick={() => setFechas(new Set(cs))}
						>
							{t}
						</button>
					);
				})}
			</span>
			{ocultas.length ? (
				<p className="nota">
					El filtro de {ocultas.join(" y ")} sigue aplicado aunque la columna
					esté oculta.
				</p>
			) : null}
		</div>
	);
}
