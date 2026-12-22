// Pestaña "Resumen ejecutivo": estado de hoy y los cuatro gráficos, con los
// mismos textos y tarjetas de la web original.

import { EST_COLOR, fmt, pct } from "#/lib/balas";
import type { Resumen as DatosResumen } from "#/server/balas";
import { BarrasH, GraficoEquipo, GraficoMes } from "./Graficos";

const colorEstado = (e: string) => EST_COLOR[e] ?? "#9aa6b2";

export function Resumen({ datos }: { datos: DatosResumen }) {
	const prd = datos.porEstado.find((r) => r.estado === "Producción");
	const total = datos.porEstado.reduce((s, r) => s + r.n, 0) || 1;
	return (
		<section id="resumen" aria-labelledby="resumen-t">
			<h2 id="resumen-t" className="sr-only">
				Resumen ejecutivo
			</h2>
			<div className="rp-card pad" id="estado-hoy">
				<p className="rp-lead">
					De <b>{fmt(datos.unicas)}</b> solicitudes en la vista, el{" "}
					<b>{pct(prd?.pct ?? 0)}</b> de los registros ya está en Producción.
				</p>
				<p className="rp-lbl" style={{ marginTop: 14 }}>
					{fmt(datos.filtradas)} registros por estado de hoy
				</p>
				<div className="rp-stack">
					{datos.porEstado
						.filter((r) => r.n)
						.map((r) => (
							<span
								key={r.estado}
								title={`${r.estado}: ${r.n}`}
								style={{
									width: `${(r.n / total) * 100}%`,
									background: colorEstado(r.estado),
								}}
							/>
						))}
				</div>
				<div className="rp-legend">
					{datos.porEstado.map((r) => (
						<div key={r.estado}>
							<i style={{ background: colorEstado(r.estado) }} />
							{r.estado}
							<b>
								{fmt(r.n)}
								<small>{pct(r.pct)}</small>
							</b>
						</div>
					))}
				</div>
			</div>
			<div className="rp-card pad" id="grafico-mes">
				<h2 className="rp-h2">Pases a producción por mes</h2>
				<p className="rp-sub">
					Registros con fecha de producción, últimos 24 meses con datos.
				</p>
				<GraficoMes filas={datos.porMes} />
			</div>
			<div className="rp-grid">
				<div className="rp-card pad" id="grafico-equipo">
					<h2 className="rp-h2">Registros por equipo y estado</h2>
					<p className="rp-sub">Cada barra suma los registros del equipo.</p>
					<GraficoEquipo filas={datos.porDirigido} />
				</div>
				<div className="rp-card pad" id="grafico-proyecto">
					<h2 className="rp-h2">Registros por proyecto</h2>
					<p className="rp-sub">Solo filas con proyecto asignado.</p>
					<BarrasH
						filas={datos.porProyecto.map((r) => ({
							etiqueta: r.proyecto,
							n: r.n,
						}))}
						color="#0071ce"
						vacio="Ninguna fila de la vista tiene proyecto asignado."
					/>
				</div>
			</div>
			<div className="rp-card pad" id="grafico-usuarios">
				<h2 className="rp-h2">Top 10 solicitantes</h2>
				<p className="rp-sub">Registros por usuario en la vista actual.</p>
				<BarrasH
					filas={datos.topUsuarios.map((r) => ({
						etiqueta: r.usuario,
						n: r.n,
					}))}
					color="#002849"
					vacio="Sin usuarios en la vista actual."
				/>
			</div>
		</section>
	);
}
