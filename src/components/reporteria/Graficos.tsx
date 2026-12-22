// Gráficos del Resumen ejecutivo (port de graficos.js de la web original): las
// mismas escalas de d3, medidas y colores, dibujados como SVG en React. Se
// dibujan en el navegador, cuando se conoce el ancho disponible.

import { scaleBand, scaleLinear } from "d3-scale";
import { useEffect, useRef, useState } from "react";
import { EST_COLOR, fmt } from "#/lib/balas";

const COLORES = [
	"#196efd",
	"#00a36c",
	"#f2a600",
	"#b14ac9",
	"#0071ce",
	"#5b7082",
];
const MESES = [
	"ene",
	"feb",
	"mar",
	"abr",
	"may",
	"jun",
	"jul",
	"ago",
	"sep",
	"oct",
	"nov",
	"dic",
];

// Ancho de un texto del gráfico (12px Poppins), como getComputedTextLength().
let lienzo: CanvasRenderingContext2D | null = null;
function anchoTexto(t: string, peso = 400) {
	lienzo ??= document.createElement("canvas").getContext("2d");
	if (!lienzo) return t.length * 7;
	lienzo.font = `${peso} 12px Poppins, system-ui, sans-serif`;
	return lienzo.measureText(t).width;
}

// Ancho del contenedor; 0 hasta montar (y hasta que cargue la fuente).
function useAncho() {
	const ref = useRef<HTMLDivElement>(null);
	const [ancho, setAncho] = useState(0);
	useEffect(() => {
		const el = ref.current;
		if (!el) return;
		const medir = () => setAncho(el.clientWidth);
		const ro = new ResizeObserver(medir);
		ro.observe(el);
		document.fonts?.ready.then(medir);
		medir();
		return () => ro.disconnect();
	}, []);
	return { ref, ancho };
}

type Tip = { x: number; y: number; t: string } | null;

function useTip(ref: React.RefObject<HTMLDivElement | null>) {
	const [tip, setTip] = useState<Tip>(null);
	const mostrar = (ev: React.PointerEvent, t: string) => {
		const el = ref.current;
		if (!el) return;
		const r = el.getBoundingClientRect();
		const mx = ev.clientX - r.left;
		const my = ev.clientY - r.top;
		const tw = anchoTexto(t) + 22;
		setTip({
			x: Math.max(0, Math.min(mx + 12, el.clientWidth - tw)),
			y: my - 36,
			t,
		});
	};
	const nodo = tip ? (
		<div className="bp-tip" style={{ left: tip.x, top: tip.y }}>
			{tip.t}
		</div>
	) : null;
	return { mostrar, ocultar: () => setTip(null), nodo };
}

function Vacio({ texto }: { texto: string }) {
	return <p className="bp-count">{texto}</p>;
}

// Barras horizontales simples (proyectos, solicitantes).
export function BarrasH({
	filas,
	color,
	vacio,
}: {
	filas: { etiqueta: string; n: number }[];
	color: string;
	vacio: string;
}) {
	const { ref, ancho } = useAncho();
	const { mostrar, ocultar, nodo } = useTip(ref);
	const W = ancho || 600;
	const bar = 22;
	const gap = 8;
	const left = Math.min(
		W * 0.45,
		Math.ceil(
			Math.max(0, ...filas.map((r) => anchoTextoSeguro(r.etiqueta))) || 60,
		) + 12,
	);
	const H = filas.length * (bar + gap);
	const x = scaleLinear()
		.domain([0, Math.max(0, ...filas.map((r) => r.n)) || 1])
		.range([0, Math.max(40, W - left - 50)]);
	return (
		<div className="bp-chart" ref={ref}>
			{!filas.length ? (
				<Vacio texto={vacio} />
			) : ancho ? (
				<svg
					role="img"
					viewBox={`0 0 ${W} ${H}`}
					height={H}
					aria-label={filas.map((r) => `${r.etiqueta}: ${r.n}`).join(", ")}
				>
					{filas.map((r, i) => (
						<g key={r.etiqueta} transform={`translate(0,${i * (bar + gap)})`}>
							<text x={left - 8} y={bar / 2} dy="0.35em" textAnchor="end">
								{r.etiqueta}
							</text>
							<rect
								x={left}
								height={bar}
								rx={4}
								width={Math.max(2, x(r.n))}
								style={{ fill: color }}
								onPointerMove={(ev) =>
									mostrar(ev, `${r.etiqueta}: ${fmt(r.n)}`)
								}
								onPointerLeave={ocultar}
							/>
							<text
								className="val"
								x={left + x(r.n) + 6}
								y={bar / 2}
								dy="0.35em"
							>
								{fmt(r.n)}
							</text>
						</g>
					))}
				</svg>
			) : null}
			{nodo}
		</div>
	);
}

// Antes de montar no hay canvas: el ancho se calcula al dibujar.
const anchoTextoSeguro = (t: string) =>
	typeof document === "undefined" ? t.length * 7 : anchoTexto(t);

// Columnas de pases a producción por mes; el último mes va en ámbar.
export function GraficoMes({ filas }: { filas: { mes: string; n: number }[] }) {
	const { ref, ancho } = useAncho();
	const { mostrar, ocultar, nodo } = useTip(ref);
	const W = ancho || 700;
	const H = 220;
	const m = { t: 20, r: 8, b: 28, l: 8 };
	const fmtM = (k: string) => {
		const [y, mo] = k.split("-");
		return (
			MESES[+mo - 1] +
			(mo === "01" || k === filas[0]?.mes ? ` ${y.slice(2)}` : "")
		);
	};
	const x = scaleBand()
		.domain(filas.map((r) => r.mes))
		.range([m.l, W - m.r])
		.padding(0.25);
	const y = scaleLinear()
		.domain([0, Math.max(0, ...filas.map((r) => r.n)) || 1])
		.nice()
		.range([H - m.b, m.t]);
	const cada = W < 520 ? 4 : W < 800 ? 2 : 1;
	const bw = x.bandwidth();
	return (
		<div className="bp-chart" ref={ref}>
			{!filas.length ? (
				<Vacio texto="Ninguna fila de la vista tiene fecha_produccion con día, mes y año." />
			) : ancho ? (
				<svg
					viewBox={`0 0 ${W} ${H}`}
					height={H}
					role="img"
					aria-label="Columnas de pases a producción por mes"
				>
					<line
						x1={m.l}
						x2={W - m.r}
						y1={H - m.b}
						y2={H - m.b}
						style={{ stroke: "var(--cds-chart-axis)" }}
					/>
					{filas.map((r, i) => (
						<rect
							key={r.mes}
							x={x(r.mes)}
							width={bw}
							y={y(r.n)}
							height={H - m.b - y(r.n)}
							rx={3}
							style={{ fill: i === filas.length - 1 ? "#f2a600" : "#00a36c" }}
							onPointerMove={(ev) =>
								mostrar(ev, `${fmtM(r.mes)}: ${fmt(r.n)} pases`)
							}
							onPointerLeave={ocultar}
						/>
					))}
					{filas
						.filter((_, i) => i % cada === 0)
						.map((r) => (
							<text
								key={r.mes}
								className="lbl"
								x={(x(r.mes) ?? 0) + bw / 2}
								y={H - 8}
								textAnchor="middle"
							>
								{fmtM(r.mes)}
							</text>
						))}
					{bw > 16
						? filas
								.filter((r) => r.n)
								.map((r) => (
									<text
										key={r.mes}
										className="val"
										x={(x(r.mes) ?? 0) + bw / 2}
										y={y(r.n) - 4}
										textAnchor="middle"
									>
										{r.n}
									</text>
								))
						: null}
				</svg>
			) : null}
			{nodo}
		</div>
	);
}

// Barras apiladas de registros por equipo y estado, con su leyenda.
export function GraficoEquipo({
	filas,
}: {
	filas: { dirigido: string; estado: string; n: number }[];
}) {
	const { ref, ancho } = useAncho();
	const { mostrar, ocultar, nodo } = useTip(ref);
	const estados = [
		"Producción",
		"Pre-Producción",
		"Sin estado",
		"Desestimado",
		...new Set(filas.map((r) => r.estado)),
	].filter(
		(v, i, a) => a.indexOf(v) === i && filas.some((r) => r.estado === v),
	);
	const totales = new Map<string, number>();
	for (const r of filas)
		totales.set(r.dirigido, (totales.get(r.dirigido) ?? 0) + r.n);
	const equipos = [...totales].sort((a, b) => b[1] - a[1]).map(([eq]) => eq);
	const porClave = new Map(
		filas.map((r) => [`${r.dirigido}|${r.estado}`, r.n]),
	);
	const apiladas = equipos.map((eq) => {
		let x0 = 0;
		const segs = estados.map((e) => {
			const n = porClave.get(`${eq}|${e}`) ?? 0;
			const s = { e, n, x0 };
			x0 += n;
			return s;
		});
		return { eq, segs, total: x0 };
	});
	const color = (e: string, i: number) =>
		EST_COLOR[e] ?? COLORES[i % COLORES.length];
	const W = ancho || 600;
	const bar = 24;
	const gap = 10;
	const left =
		Math.ceil(Math.max(0, ...equipos.map(anchoTextoSeguro)) || 60) + 12;
	const H = equipos.length * (bar + gap);
	const x = scaleLinear()
		.domain([0, Math.max(0, ...apiladas.map((s) => s.total))])
		.range([0, Math.max(40, W - left - 50)]);
	return (
		<div className="bp-chart" ref={ref}>
			{!filas.length ? (
				<Vacio texto="Sin registros en la vista actual." />
			) : ancho ? (
				<>
					<div className="bp-legend">
						{estados.map((e, i) => (
							<span key={e}>
								<i style={{ background: color(e, i) }} />
								<span>{e}</span>
							</span>
						))}
					</div>
					<svg
						role="img"
						aria-label="Barras apiladas de registros por equipo y estado"
						viewBox={`0 0 ${W} ${H}`}
						height={H}
					>
						{apiladas.map((s, i) => (
							<g
								key={s.eq}
								className="r"
								transform={`translate(0,${i * (bar + gap)})`}
							>
								<text x={left - 8} y={bar / 2} dy="0.35em" textAnchor="end">
									{s.eq}
								</text>
								<text
									className="val"
									x={left + x(s.total) + 6}
									y={bar / 2}
									dy="0.35em"
								>
									{fmt(s.total)}
								</text>
								{s.segs
									.filter((sg) => sg.n > 0)
									.map((sg) => (
										<rect
											key={sg.e}
											x={left + x(sg.x0)}
											height={bar}
											width={Math.max(1, x(sg.n))}
											style={{ fill: color(sg.e, estados.indexOf(sg.e)) }}
											onPointerMove={(ev) =>
												mostrar(ev, `${s.eq} · ${sg.e}: ${fmt(sg.n)}`)
											}
											onPointerLeave={ocultar}
										/>
									))}
							</g>
						))}
					</svg>
				</>
			) : null}
			{nodo}
		</div>
	);
}
