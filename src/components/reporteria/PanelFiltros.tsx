// Panel de filtros de la derecha: búsqueda y "Segmentación de datos" (port de
// segmentos.js de la web original). Cada segmentación guarda su selección en el
// parámetro colf de la URL; el servidor devuelve los valores con sus conteos.

import { Fragment, useEffect, useRef, useState } from "react";
import {
	atajos,
	type Colf,
	type Cond,
	type Filtros,
	fmt,
	SEG_FECHAS,
	SEG_FLAGS,
	SEGS,
	sTxt,
} from "#/lib/balas";
import type { Segmento } from "#/server/balas";

type Props = {
	filtros: Filtros;
	segmentos: Segmento[];
	filtradas: number;
	actualizar: (cambios: Partial<Filtros>) => void;
};

// Quita las condiciones vacías antes de guardar colf.
function limpiar(colf: Record<string, Cond | null | undefined>): Colf {
	const out: Colf = {};
	for (const [k, c] of Object.entries(colf))
		if (c != null && !(Array.isArray(c) && !c.length)) out[k] = c;
	return out;
}

export function PanelFiltros({
	filtros,
	segmentos,
	filtradas,
	actualizar,
}: Props) {
	return (
		<div className="rp-wrap" id="barra">
			<div className="rp-row">
				<Buscar q={filtros.q} onCambio={(q) => actualizar({ q })} />
			</div>
			<div className="rp-filters">
				{Object.keys(filtros.colf).length || filtros.q ? (
					<button
						type="button"
						className="rp-clear"
						onClick={() => actualizar({ q: "", colf: {} })}
					>
						Limpiar filtros
					</button>
				) : null}
			</div>
			<Segmentacion
				filtros={filtros}
				segmentos={segmentos}
				filtradas={filtradas}
				actualizar={actualizar}
			/>
		</div>
	);
}

// La búsqueda se aplica mientras se escribe, con una pausa corta para no pedir
// datos en cada tecla.
function Buscar({ q, onCambio }: { q: string; onCambio: (q: string) => void }) {
	const [valor, setValor] = useState(q);
	const enfocado = useRef(false);
	useEffect(() => {
		if (!enfocado.current) setValor(q);
	}, [q]);
	useEffect(() => {
		if (valor.trim() === q) return;
		const t = setTimeout(() => onCambio(valor.trim()), 250);
		return () => clearTimeout(t);
	}, [valor, q, onCambio]);
	return (
		<div className="rp-search">
			<label className="rp-lbl" htmlFor="f-q">
				Buscar
			</label>
			<input
				id="f-q"
				type="search"
				placeholder="Solicitud, nombre de la solicitud o equipo"
				value={valor}
				onChange={(e) => setValor(e.target.value)}
				onFocus={() => {
					enfocado.current = true;
				}}
				onBlur={() => {
					enfocado.current = false;
				}}
			/>
		</div>
	);
}

export const IconoBorrar = () => (
	<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
		<path
			d="M2 3h9l-3.6 4.3v3.9L5.6 12V7.3z"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.3"
			strokeLinejoin="round"
		/>
		<path
			d="m10.5 9.5 3.5 3.5m0-3.5-3.5 3.5"
			stroke="currentColor"
			strokeWidth="1.3"
			strokeLinecap="round"
		/>
	</svg>
);

function Segmentacion({ filtros, segmentos, filtradas, actualizar }: Props) {
	// Cada caja es un acordeón: se abre una a la vez.
	const [sec, setSec] = useState("dirigido");
	const colf = filtros.colf;
	const guardar = (c: Record<string, Cond | null | undefined>) =>
		actualizar({ colf: limpiar(c) });
	const borrar = (cols: readonly string[]) => () => {
		const c: Record<string, Cond | undefined> = { ...colf };
		for (const k of cols) delete c[k];
		guardar(c);
	};
	const seg = (col: string) =>
		segmentos.find((s) => s.col === col) ?? { col, larga: false, items: [] };
	const sel = (col: string) => {
		const c = colf[col];
		return Array.isArray(c) ? c : [];
	};
	const alternar = (col: string, k: string) => {
		const cur = sel(col).slice();
		const i = cur.indexOf(k);
		if (i >= 0) cur.splice(i, 1);
		else cur.push(k);
		guardar({ ...colf, [col]: cur });
	};

	const fechasActivas = SEG_FECHAS.filter(
		([c]) => colf[c] && !Array.isArray(colf[c]),
	).length;
	const nAct =
		[...SEGS, ...SEG_FLAGS].filter(([c]) => sel(c).length).length +
		(fechasActivas ? 1 : 0);

	const cabeza = (
		nombre: string,
		n: number,
		onBorrar: () => void,
		etiqueta: string,
		key: string,
		extra?: React.ReactNode,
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
				{extra}
				<button
					type="button"
					className="sg-x"
					aria-label={etiqueta}
					disabled={!n}
					onClick={onBorrar}
				>
					<IconoBorrar />
				</button>
			</div>
		);
	};
	const clase = (base: string, key: string, act: boolean) =>
		`${base}${act ? " act" : ""}${sec === key ? " abierto" : ""}`;

	const nCom =
		sel("flag_requiere_comunicacion").length + sel("flag_comite").length;

	return (
		<div className="sg" id="segmentacion">
			<div className="sg-head">
				<div className="sg-tit">
					<h2>Segmentación de datos</h2>
					<p>
						Toca un filtro para ver sus valores y marca uno o varios. Los
						filtros se combinan entre sí.
					</p>
				</div>
				<div className="sg-acts">
					{nAct ? (
						<button
							type="button"
							className="rp-link"
							onClick={borrar(
								[...SEGS, ...SEG_FLAGS, ...SEG_FECHAS].map(([k]) => k),
							)}
						>
							Borrar todas
						</button>
					) : null}
				</div>
			</div>
			<div className="sg-grid">
				{SEGS.map(([col, nombre]) => {
					const s = sel(col);
					return (
						<section
							key={col}
							className={clase("sg-box", col, s.length > 0)}
							aria-label={`Segmentación ${nombre}`}
						>
							{cabeza(
								nombre,
								s.length,
								borrar([col]),
								`Borrar selección de ${nombre}`,
								col,
							)}
							<Lista
								seg={seg(col)}
								nombre={nombre}
								sel={s}
								onAlternar={(k) => alternar(col, k)}
							/>
						</section>
					);
				})}
				<section
					className={clase("sg-box sg-flags", "flags", nCom > 0)}
					aria-label="Segmentación comunicación y comité"
				>
					{cabeza(
						"Comunicación y comité",
						nCom,
						borrar(SEG_FLAGS.map(([c]) => c)),
						"Borrar selección de comunicación y comité",
						"flags",
					)}
					{SEG_FLAGS.map(([col, nombre]) => (
						<Fragment key={col}>
							<p className="sg-sub">{nombre}</p>
							<Lista
								seg={seg(col)}
								nombre={nombre}
								sel={sel(col)}
								onAlternar={(k) => alternar(col, k)}
							/>
						</Fragment>
					))}
				</section>
				<Fechas
					colf={colf}
					fechaop={filtros.fechaop}
					activas={fechasActivas}
					filtradas={filtradas}
					clase={clase("sg-box sg-fechabox", "fechas", fechasActivas > 0)}
					cabeza={cabeza}
					guardar={guardar}
					borrar={borrar(SEG_FECHAS.map(([c]) => c))}
					onFechaop={(fechaop) => actualizar({ fechaop })}
				/>
			</div>
		</div>
	);
}

// Valores de una columna: botones que se marcan y desmarcan.
export function Lista({
	seg,
	nombre,
	sel,
	onAlternar,
	txt = (k) => sTxt(seg.col, k),
	unidad = "registros",
	buscarTxt = `Buscar entre ${seg.items.length} ${nombre.toLowerCase()}s`,
}: {
	seg: Segmento;
	nombre: string;
	sel: string[];
	onAlternar: (k: string) => void;
	txt?: (k: string) => string;
	unidad?: string;
	buscarTxt?: string;
}) {
	const [busca, setBusca] = useState("");
	const flag = seg.col.startsWith("flag_");
	const t = busca.trim().toLowerCase();
	const visibles = seg.items.filter(
		({ k, n }) =>
			!seg.larga || !t || `${txt(k)}${fmt(n)}`.toLowerCase().includes(t),
	);
	const lista = (
		// biome-ignore lint/a11y/useSemanticElements: mismo marcado que la web original (un fieldset cambia el diseño)
		<div
			className={`sg-list${flag ? " flag" : ""}${seg.larga ? " larga" : ""}`}
			role="group"
			aria-label={nombre}
		>
			{visibles.map(({ k, n }) => {
				const on = sel.includes(k);
				return (
					<button
						key={k}
						type="button"
						className={`sg-it${on ? " on" : ""}${!n && !on ? " off" : ""}`}
						aria-pressed={on}
						title={`${txt(k)}: ${n} ${unidad}`}
						onClick={() => onAlternar(k)}
					>
						<span className="sg-v">{txt(k)}</span>
						<span className="sg-n">{fmt(n)}</span>
					</button>
				);
			})}
		</div>
	);
	if (!seg.larga) return lista;
	return (
		<div className="sg-largo">
			<input
				type="search"
				className="sg-q"
				placeholder={buscarTxt}
				aria-label={`Buscar ${nombre.toLowerCase()}`}
				value={busca}
				onChange={(e) => setBusca(e.target.value)}
			/>
			{lista}
			<p className="sg-sinres" hidden={visibles.length > 0}>
				Ningún valor coincide con la búsqueda.
			</p>
		</div>
	);
}

// Fechas: una línea por fecha, cada una con su rango y sus atajos.
function Fechas({
	colf,
	fechaop,
	activas,
	filtradas,
	clase,
	cabeza,
	guardar,
	borrar,
	onFechaop,
}: {
	colf: Colf;
	fechaop: "o" | "y";
	activas: number;
	filtradas: number;
	clase: string;
	cabeza: (
		nombre: string,
		n: number,
		onBorrar: () => void,
		etiqueta: string,
		key: string,
		extra?: React.ReactNode,
	) => React.ReactNode;
	guardar: (c: Record<string, Cond | null | undefined>) => void;
	borrar: () => void;
	onFechaop: (v: "o" | "y") => void;
}) {
	const y = fechaop === "y";
	const lineas = SEG_FECHAS.map(([col, nombre, corto]) => {
		const c = colf[col];
		const cond = c && !Array.isArray(c) ? c : null;
		const ga = cond
			? ["between", "from", "eq"].includes(cond.op)
				? (cond.a ?? "")
				: ""
			: "";
		const gb = cond
			? cond.op === "between"
				? (cond.b ?? "")
				: ["to", "eq"].includes(cond.op)
					? (cond.a ?? "")
					: ""
			: "";
		return { col, nombre, corto, cond, ga, gb };
	});
	const union = (
		// biome-ignore lint/a11y/useSemanticElements: mismo marcado que la web original (un fieldset cambia el diseño)
		<span
			className={`sg-oy${activas === 2 ? "" : " off"}`}
			role="group"
			aria-label="Cómo combinar las dos fechas"
		>
			{(
				[
					["o", "O", "Mostrar si cumple cualquiera de las dos fechas"],
					["y", "Y", "Mostrar si cumple las dos fechas"],
				] as const
			).map(([v, t, ayuda]) => {
				const on = y ? v === "y" : v === "o";
				return (
					<button
						key={v}
						type="button"
						className={on ? "on" : ""}
						aria-label={ayuda}
						aria-pressed={on}
						title={
							activas === 2
								? ayuda
								: "Disponible cuando las dos fechas tienen rango"
						}
						onClick={() => {
							if (activas === 2) onFechaop(v);
						}}
					>
						{t}
					</button>
				);
			})}
		</span>
	);
	const hoy = atajos();
	const f = fmt(filtradas);
	const conRango = lineas.find((l) => l.cond);
	const nota = !activas
		? "Escribe un rango o elige un atajo en una o en las dos fechas."
		: activas === 2
			? y
				? `${f} registros cumplen las dos fechas.`
				: `${f} registros cumplen una de las dos fechas.`
			: `${f} registros con ${conRango?.corto.toLowerCase()} en el rango.`;

	return (
		<section className={clase} aria-label="Segmentación por fechas">
			{cabeza(
				"Fechas",
				activas,
				borrar,
				"Borrar rangos de fecha",
				"fechas",
				union,
			)}
			{lineas.map((l) => (
				<LineaFecha
					key={l.col}
					{...l}
					atajos={hoy}
					onGuardar={(a, b) => {
						let [x, z] = [a, b];
						if (x && z && x > z) [x, z] = [z, x];
						guardar({
							...colf,
							[l.col]:
								x && z
									? { op: "between", a: x, b: z }
									: x
										? { op: "from", a: x }
										: z
											? { op: "to", a: z }
											: null,
						});
					}}
				/>
			))}
			<p className="sg-res">{nota}</p>
		</section>
	);
}

function LineaFecha({
	nombre,
	corto,
	cond,
	ga,
	gb,
	atajos,
	onGuardar,
}: {
	nombre: string;
	corto: string;
	cond: Cond | null;
	ga: string;
	gb: string;
	atajos: [string, string, string][];
	onGuardar: (a: string, b: string) => void;
}) {
	const desde = useRef<HTMLInputElement>(null);
	const id = `sg-ck-${corto}`;
	const campo = (
		val: string,
		nom: string,
		fn: (v: string) => void,
		ref?: React.RefObject<HTMLInputElement | null>,
	) => (
		<input
			key={`${nom}-${val}`}
			ref={ref}
			type="date"
			className="sg-d"
			min="2000-01-01"
			max="2099-12-31"
			defaultValue={val}
			aria-label={`${nombre}: ${nom}`}
			onChange={(e) => {
				const i = e.currentTarget;
				if (i.value && !i.validity.valid) return;
				fn(i.value);
			}}
		/>
	);
	const elegido = atajos.findIndex(([, a, b]) => ga === a && gb === b);
	return (
		<div className={`sg-dl${cond ? " on" : ""}`}>
			<input
				type="checkbox"
				id={id}
				checked={!!cond}
				aria-label={`Filtrar por ${nombre.toLowerCase()}`}
				onChange={(e) => {
					if (e.target.checked) desde.current?.focus();
					else onGuardar("", "");
				}}
			/>
			<label className="sg-dn" htmlFor={id}>
				{corto}
			</label>
			{campo(ga, "desde", (v) => onGuardar(v, gb), desde)}
			<span className="sg-guion">a</span>
			{campo(gb, "hasta", (v) => onGuardar(ga, v))}
			<select
				className="sg-at"
				aria-label={`Atajos para ${nombre.toLowerCase()}`}
				value={elegido >= 0 ? String(elegido) : ""}
				onChange={(e) => {
					const at = atajos[+e.target.value];
					if (e.target.value !== "" && at) onGuardar(at[1], at[2]);
				}}
			>
				<option value="">Atajos</option>
				{atajos.map(([n], i) => (
					<option key={n} value={String(i)}>
						{n}
					</option>
				))}
			</select>
		</div>
	);
}
