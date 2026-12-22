// Pestaña "Tareas Solicitudes" (port de filtros.js de la web original): todas
// las filas de la hoja Tareas, tengan o no registro, con su vista, búsqueda y
// orden propios, y el panel "Filtros de tareas" a la derecha. Los filtros de
// solicitudes no se aplican aquí.

import { useEffect, useRef, useState } from "react";
import {
	atajos,
	esVacio,
	type FiltrosTareas,
	fmt,
	sigOrden,
	TS_COLS,
	TS_LBL,
	TS_SEGS,
	TS_W,
	tsElim,
	tsPend,
} from "#/lib/balas";
import type { Tareas as DatosTareas } from "#/server/balas";
import { BarraH } from "./BarraH";
import { Encabezado } from "./Detalle";
import { EnlaceSol } from "./Ficha";
import { IconoBorrar, Lista } from "./PanelFiltros";

type Props = {
	datos: DatosTareas;
	f: FiltrosTareas;
	actualizar: (cambios: Partial<FiltrosTareas>) => void;
};

export function Tareas({ datos, f, actualizar }: Props) {
	const tabla = useRef<HTMLDivElement>(null);
	const n = datos.nFiltros;
	const conteo = datos.total
		? `${fmt(datos.filas.length)} de ${fmt(datos.total)} tareas · ${fmt(datos.pend)} pendientes · ${fmt(datos.sin)} sin SOL` +
			(n
				? ` · ${n} ${n === 1 ? "filtro de tareas aplicado" : "filtros de tareas aplicados"}`
				: "") +
			". Las eliminadas se ven tachadas."
		: "La hoja Tareas no tiene tareas o no se encontró en el archivo.";
	const cols = datos.total ? TS_COLS : [];

	return (
		<section id="tareas-solicitudes" role="tabpanel" aria-labelledby="ts-t">
			<div>
				<h2 className="rp-h2" id="ts-t">
					Tareas Solicitudes
				</h2>
				<p className="rp-sub">
					Todas las filas de la hoja Tareas, tengan o no registro
					(id_solicitud_equipo), con todas sus columnas. Los filtros del panel
					de la derecha no se aplican aquí.
				</p>
			</div>
			<div className="ts-bar">
				{/* biome-ignore lint/a11y/useSemanticElements: mismo marcado que la web original (un fieldset cambia el diseño) */}
				<div className="rp-seg" role="group" aria-label="Qué tareas ver">
					{datos.vistas.map((v) => (
						<button
							key={v.k}
							type="button"
							className={f.tv === v.k ? "on" : ""}
							aria-pressed={f.tv === v.k}
							onClick={() => actualizar({ tv: v.k })}
						>
							{v.t}
							<span className="n">{fmt(v.n)}</span>
						</button>
					))}
				</div>
				<BuscarTareas q={f.tq} onCambio={(tq) => actualizar({ tq })} />
			</div>
			<p className="rp-cnt">{conteo}</p>
			<BarraH tabla={tabla} id="tw-tareas" />
			<div className="rp-tablewrap" id="tw-tareas" ref={tabla}>
				<table className="rp-table" id="tabla-tareas">
					<caption className="sr-only">Tareas Solicitudes: {conteo}</caption>
					<thead>
						<tr>
							{cols.map((k) => (
								<Encabezado
									key={k}
									k={k}
									texto={TS_LBL[k]}
									ord={f.tord}
									onOrden={() => actualizar({ tord: sigOrden(f.tord, k) })}
								/>
							))}
						</tr>
					</thead>
					<tbody>
						{!cols.length ? null : !datos.filas.length ? (
							<tr>
								<td className="vacio" colSpan={cols.length}>
									Ninguna tarea coincide. Cambia la vista, borra la búsqueda o
									usa “Borrar todas” en el panel de la derecha.
								</td>
							</tr>
						) : (
							datos.filas.map((r) => (
								<tr key={r.fila} className={tsElim(r) ? "ts-elim" : undefined}>
									{cols.map((k) => {
										const v = r[k] || "";
										if (k === "solicitud")
											return esVacio(v) ? (
												<td key={k}>
													<span className="ts-sinsol">Tareas sin SOL</span>
												</td>
											) : (
												<td key={k} className="id">
													<EnlaceSol sol={v.trim()} />
												</td>
											);
										if (k === "id_tarea" || k === "id_solicitud_equipo")
											return (
												<td key={k} className={v ? "cod" : "vacio"}>
													{v || "—"}
												</td>
											);
										if (k === "estado_tarea_solicitud")
											return (
												<td key={k}>
													<span
														className={`rp-tst ${tsPend(r) ? "pend" : "ok"}`}
													>
														{v || "Sin estado"}
													</span>
												</td>
											);
										return (
											<td key={k} className={TS_W.has(k) ? "w" : undefined}>
												{v}
											</td>
										);
									})}
								</tr>
							))
						)}
					</tbody>
				</table>
			</div>
		</section>
	);
}

// La búsqueda se aplica mientras se escribe, con una pausa corta.
function BuscarTareas({
	q,
	onCambio,
}: {
	q: string;
	onCambio: (q: string) => void;
}) {
	const [valor, setValor] = useState(q);
	const enfocado = useRef(false);
	useEffect(() => {
		if (!enfocado.current) setValor(q);
	}, [q]);
	useEffect(() => {
		if (valor === q) return;
		const t = setTimeout(() => onCambio(valor), 250);
		return () => clearTimeout(t);
	}, [valor, q, onCambio]);
	return (
		<input
			className="ts-q"
			id="ts-q"
			type="search"
			placeholder="Buscar en cualquier columna"
			aria-label="Buscar tareas"
			value={valor}
			onChange={(e) => setValor(e.target.value)}
			onFocus={() => {
				enfocado.current = true;
			}}
			onBlur={() => {
				enfocado.current = false;
			}}
		/>
	);
}

// Panel "Filtros de tareas": Equipo, Estado, Responsable y Fecha fin.
export function PanelTareas({ datos, f, actualizar }: Props) {
	const [sec, setSec] = useState("equipo");
	const actF = f.tsin || !!f.tfa || !!f.tfb;
	const nAct = datos.nFiltros;
	const fijarTf = (c: string, sel: string[]) => {
		const tf = { ...f.tf };
		if (sel.length) tf[c] = sel;
		else delete tf[c];
		actualizar({ tf });
	};
	const fecha = (a: string, b: string) => {
		const [x, y] = a && b && a > b ? [b, a] : [a, b];
		actualizar({ tfa: x, tfb: y, tsin: false });
	};

	const cabeza = (
		key: string,
		nombre: string,
		n: number,
		borrar: () => void,
	) => {
		const abierto = sec === key;
		return (
			<div className="sg-bh">
				<h3>
					<button
						type="button"
						className="sg-tg"
						aria-expanded={abierto}
						onClick={() => setSec(abierto ? "" : key)}
					>
						<span className="sg-tn">{nombre}</span>
						{n ? (
							<span className="sg-cnt">
								{n}
								<span className="sr-only"> elegidos</span>
							</span>
						) : null}
						<span className="sg-chev">{abierto ? "▾" : "▸"}</span>
					</button>
				</h3>
				<button
					type="button"
					className="sg-x"
					disabled={!n}
					title={
						n ? `Borrar selección de ${nombre}` : `Sin selección en ${nombre}`
					}
					aria-label={`Borrar selección de ${nombre}`}
					onClick={borrar}
				>
					<IconoBorrar />
				</button>
			</div>
		);
	};
	const clase = (key: string, act: boolean) =>
		`sg-box${sec === key ? " abierto" : ""}${act ? " act" : ""}`;
	const hoy = atajos();
	const elegido = hoy.findIndex(([, a, b]) => f.tfa === a && f.tfb === b);

	return (
		<div className="rp-wrap" id="ts-panel">
			<div className="sg" id="ts-segmentacion">
				<div className="sg-head">
					<div className="sg-tit">
						<h2>Filtros de tareas</h2>
						<p>
							Solo para esta pestaña. Toca un filtro para ver sus valores y
							marca uno o varios.
						</p>
					</div>
					<div className="sg-acts">
						{nAct ? (
							<button
								type="button"
								className="rp-link"
								onClick={() =>
									actualizar({ tf: {}, tfa: "", tfb: "", tsin: false })
								}
							>
								Borrar todas
							</button>
						) : null}
					</div>
				</div>
				<div className="sg-grid">
					{TS_SEGS.map(([c, nombre, vacioTxt]) => {
						const sel = f.tf[c] ?? [];
						const seg = datos.segmentos.find((s) => s.col === c) ?? {
							col: c,
							larga: false,
							items: [],
						};
						return (
							<section
								key={c}
								className={clase(c, sel.length > 0)}
								aria-label={`Filtro ${nombre}`}
							>
								{cabeza(c, nombre, sel.length, () => fijarTf(c, []))}
								<Lista
									seg={seg}
									nombre={nombre}
									sel={sel}
									txt={(k) => (k === "__vacio" ? vacioTxt : k)}
									unidad="tareas"
									buscarTxt={`Buscar entre ${seg.items.length} valores`}
									onAlternar={(k) =>
										fijarTf(
											c,
											sel.includes(k)
												? sel.filter((x) => x !== k)
												: [...sel, k],
										)
									}
								/>
							</section>
						);
					})}
					<section
						className={clase("fecha", actF)}
						aria-label="Filtro Fecha fin"
					>
						{cabeza("fecha", "Fecha fin", actF ? 1 : 0, () =>
							actualizar({ tfa: "", tfb: "", tsin: false }),
						)}
						<div className={`sg-dl${f.tfa || f.tfb ? " on" : ""}`}>
							<CampoFecha
								valor={f.tfa}
								nombre="desde"
								desactivado={f.tsin}
								onCambio={(v) => fecha(v, f.tfb)}
							/>
							<span className="sg-guion">a</span>
							<CampoFecha
								valor={f.tfb}
								nombre="hasta"
								desactivado={f.tsin}
								onCambio={(v) => fecha(f.tfa, v)}
							/>
							<select
								className="sg-at"
								disabled={f.tsin}
								aria-label="Atajos para fecha fin"
								value={elegido >= 0 ? String(elegido) : ""}
								onChange={(e) => {
									const at = hoy[+e.target.value];
									if (e.target.value !== "" && at) fecha(at[1], at[2]);
								}}
							>
								<option value="">Atajos</option>
								{hoy.map(([nom], i) => (
									<option key={nom} value={String(i)}>
										{nom}
									</option>
								))}
							</select>
						</div>
						<label className="sg-ck">
							<input
								type="checkbox"
								checked={f.tsin}
								onChange={(e) =>
									actualizar({ tfa: "", tfb: "", tsin: e.target.checked })
								}
							/>
							<span>Solo sin fecha fin ({fmt(datos.nSinFecha)})</span>
						</label>
						<p className="sg-res">
							{actF
								? `${fmt(datos.filas.length)} tareas cumplen la fecha.`
								: "Elige un rango, un atajo o marca “Solo sin fecha fin”."}
						</p>
					</section>
				</div>
			</div>
		</div>
	);
}

function CampoFecha({
	valor,
	nombre,
	desactivado,
	onCambio,
}: {
	valor: string;
	nombre: string;
	desactivado: boolean;
	onCambio: (v: string) => void;
}) {
	return (
		<input
			key={`${nombre}-${valor}`}
			type="date"
			className="sg-d"
			min="2000-01-01"
			max="2099-12-31"
			defaultValue={valor}
			disabled={desactivado}
			aria-label={`Fecha fin: ${nombre}`}
			onChange={(e) => {
				const i = e.currentTarget;
				if (i.value && !i.validity.valid) return;
				onCambio(i.value);
			}}
		/>
	);
}
