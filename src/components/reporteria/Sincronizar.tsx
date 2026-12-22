// Modal de "Cargar Archivo": muestra qué cambiaría el Excel respecto de lo que
// ya está en la base (registros y tareas nuevos y campos que se actualizan) y lo
// aplica solo si se confirma. Es una sincronización manual: nada cambia hasta
// "Aplicar cambios", y nunca se elimina nada; lo que está en la base y no en el
// archivo solo se informa.

import { useEffect, useRef, useState } from "react";
import { fmt } from "#/lib/balas";
import type { Observacion } from "#/lib/excel-balas";
import type {
	Comparacion,
	cargarExcel,
	DifTabla,
	FilaCambio,
} from "#/server/sincronizar";

export type Revision = {
	archivo: Omit<Parameters<typeof cargarExcel>[0]["data"], "version">;
	comparacion: Comparacion;
	observaciones: Observacion[];
	conTareas: boolean;
};

const n = (x: number, uno: string, varios: string) =>
	`${fmt(x)} ${x === 1 ? uno : varios}`;

export function Sincronizar({
	revision,
	onAplicar,
	onCancelar,
}: {
	revision: Revision;
	onAplicar: () => Promise<void>;
	onCancelar: () => void;
}) {
	const { comparacion: c, observaciones } = revision;
	const dialogo = useRef<HTMLDialogElement>(null);
	const [aplicando, setAplicando] = useState(false);
	const [error, setError] = useState("");
	// Otra persona cargó un archivo: esta comparación ya no vale.
	const [vencida, setVencida] = useState(false);

	useEffect(() => {
		const d = dialogo.current;
		if (d && !d.open) d.showModal();
	}, []);

	const faltanLis = c.listas.faltan.length;

	const aplicar = async () => {
		setAplicando(true);
		setError("");
		try {
			await onAplicar();
		} catch (e) {
			const m = e instanceof Error ? e.message : "";
			if (m.startsWith("Otra persona")) setVencida(true);
			setError(
				m.startsWith("Otra persona")
					? m
					: "No se pudieron aplicar los cambios. No se modificó nada; vuelve a intentarlo.",
			);
			setAplicando(false);
		}
	};

	return (
		<dialog
			ref={dialogo}
			className="sx"
			aria-labelledby="sx-t"
			aria-describedby="sx-d"
			onCancel={(e) => {
				e.preventDefault();
				if (!aplicando) onCancelar();
			}}
		>
			<div className="sx-panel">
				<header className="fx-cab">
					<div className="fx-cab-tx">
						<p className="fx-k">Cargar Archivo</p>
						<h2 id="sx-t" className="sx-t">
							Revisa los cambios antes de cargar
						</h2>
						<p className="fx-nom">{c.archivo}</p>
					</div>
					<button
						type="button"
						className="fx-x"
						aria-label="Cancelar la carga"
						disabled={aplicando}
						onClick={onCancelar}
					>
						✕
					</button>
				</header>

				<div className="sx-cuerpo">
					<p id="sx-d" className="fx-lead">
						{c.vacia ? (
							<>
								La base está vacía: se cargará todo el archivo,{" "}
								<b>{n(c.registros.nuevos.length, "registro", "registros")}</b> y{" "}
								<b>{n(c.tareas.nuevos.length, "tarea", "tareas")}</b>.
							</>
						) : !c.hayCambios ? (
							<>
								El archivo es <b>igual</b> a lo que ya está cargado: no hay
								registros ni tareas que agregar o actualizar. Si confirmas, solo
								queda registrado como el último archivo cargado.
							</>
						) : (
							<>
								Comparado con lo que ya está cargado. Nada cambia hasta que
								pulses <b>Aplicar cambios</b>.
							</>
						)}
					</p>

					<div className="sx-cifras">
						<Cifras titulo="Registros" d={c.registros} />
						<Cifras titulo="Tareas" d={c.tareas} fem />
						<div className="sx-cifra">
							<h3>Listas</h3>
							<ul>
								<li>
									<b>{fmt(c.listas.nuevos.length)}</b>{" "}
									{c.listas.nuevos.length === 1
										? "valor nuevo"
										: "valores nuevos"}
								</li>
								<li>
									<b>{fmt(faltanLis)}</b> solo en la base
								</li>
							</ul>
						</div>
						{c.glosario ? (
							<div className="sx-cifra">
								<h3>Glosario</h3>
								<ul>
									<li
										className={c.glosario.nuevos.length ? "nuevo" : undefined}
									>
										<b>{fmt(c.glosario.nuevos.length)}</b>{" "}
										{c.glosario.nuevos.length === 1
											? "estado nuevo"
											: "estados nuevos"}
									</li>
									<li
										className={
											c.glosario.cambiados.length ? "cambia" : undefined
										}
									>
										<b>{fmt(c.glosario.cambiados.length)}</b> con cambios
									</li>
									<li>
										<b>{fmt(c.glosario.iguales)}</b> sin cambios
									</li>
									<li>
										<b>{fmt(c.glosario.faltan.length)}</b> solo en la base
									</li>
								</ul>
							</div>
						) : null}
					</div>

					{!c.vacia ? (
						<>
							<Campos
								titulo="Campos de registros que se actualizan"
								d={c.registros}
							/>
							<Campos
								titulo="Campos de tareas que se actualizan"
								d={c.tareas}
							/>
						</>
					) : null}

					<Seccion
						titulo="Registros nuevos"
						filas={c.registros.nuevos}
						vacia={c.vacia}
					/>
					<Seccion
						titulo="Registros con cambios"
						filas={c.registros.cambiados}
					/>
					<Seccion
						titulo="Registros que pasan a eliminado"
						filas={c.registros.eliminados}
						nota="Tienen flag_eliminado = Sí en el Excel: cambian de estado, no se borran."
					/>
					<Seccion
						titulo="Registros que se reactivan"
						filas={c.registros.reactivados}
						nota="Tenían flag_eliminado = Sí y en el Excel ya no."
					/>
					<Seccion
						titulo="Registros que solo están en la base"
						filas={c.registros.faltan}
						nota="Ya no están en el Excel (pueden haberse limpiado del archivo) y se mantienen en la base tal como están. Para dar de baja uno, márcalo en el Excel con flag_eliminado = Sí."
					/>
					<Seccion
						titulo="Tareas nuevas"
						filas={c.tareas.nuevos}
						vacia={c.vacia}
					/>
					<Seccion titulo="Tareas con cambios" filas={c.tareas.cambiados} />
					<Seccion
						titulo="Tareas que pasan a eliminado"
						filas={c.tareas.eliminados}
						nota="Tienen flag_eliminado = Sí en el Excel: cambian de estado, no se borran."
					/>
					<Seccion
						titulo="Tareas que se reactivan"
						filas={c.tareas.reactivados}
						nota="Tenían flag_eliminado = Sí y en el Excel ya no."
					/>
					<Seccion
						titulo="Tareas que solo están en la base"
						filas={c.tareas.faltan}
						nota="Ya no están en el Excel (pueden haberse limpiado del archivo) y se mantienen en la base tal como están. Para dar de baja uno, márcalo en el Excel con flag_eliminado = Sí."
					/>
					{c.glosario ? (
						<>
							<Seccion
								titulo="Estados nuevos del glosario"
								filas={c.glosario.nuevos}
							/>
							<Seccion
								titulo="Estados del glosario con cambios"
								filas={c.glosario.cambiados}
							/>
							<Seccion
								titulo="Estados del glosario que solo están en la base"
								filas={c.glosario.faltan}
								nota="Ya no están en la hoja Glosario y se mantienen en la base tal como están."
							/>
						</>
					) : null}
					{!c.vacia && c.listas.nuevos.length + faltanLis ? (
						<details className="sx-sec">
							<summary>
								Valores de listas{" "}
								<span>
									· {fmt(c.listas.nuevos.length)} nuevos, {fmt(faltanLis)} solo
									en la base
								</span>
							</summary>
							<ul className="sx-lista">
								{c.listas.nuevos.map((k) => (
									<li key={`n${k}`}>
										<span className="sx-tag nuevo">Nuevo</span> {k}
									</li>
								))}
								{c.listas.faltan.map((k) => (
									<li key={`f${k}`}>
										<span className="sx-tag falta">Solo en la base</span> {k}
									</li>
								))}
							</ul>
						</details>
					) : null}
					{observaciones.length ? (
						<details className="sx-sec">
							<summary>
								Observaciones del archivo{" "}
								<span>
									· {fmt(observaciones.length)}, lo que no entra tal cual
								</span>
							</summary>
							<ul className="sx-lista">
								{observaciones.map((o) => (
									<li key={`${o.hoja}${o.fila}${o.texto}`}>
										<b>
											{o.hoja}
											{o.fila ? ` fila ${o.fila}` : ""}:
										</b>{" "}
										{o.texto}
									</li>
								))}
							</ul>
						</details>
					) : null}
					{!revision.conTareas ? (
						<p className="fx-aviso">
							Este archivo no tiene la hoja Tareas: las tareas cargadas no se
							tocan.
						</p>
					) : null}
				</div>

				<footer className="sx-pie">
					{error ? (
						<p className="sx-error" role="alert">
							{error}
						</p>
					) : null}
					<div className="sx-botones">
						<button
							type="button"
							className="rp-pill sx-cancelar"
							disabled={aplicando}
							onClick={onCancelar}
						>
							Cancelar
						</button>
						<button
							type="button"
							className="rp-pill rp-cargar"
							disabled={aplicando || vencida}
							onClick={aplicar}
						>
							{aplicando
								? "Aplicando…"
								: c.hayCambios
									? "Aplicar cambios"
									: "Registrar la carga"}
						</button>
					</div>
				</footer>
			</div>
		</dialog>
	);
}

function Cifras({
	titulo,
	d,
	fem = false,
}: {
	titulo: string;
	d: DifTabla;
	fem?: boolean;
}) {
	return (
		<div className="sx-cifra">
			<h3>{titulo}</h3>
			<ul>
				<li className={d.nuevos.length ? "nuevo" : undefined}>
					<b>{fmt(d.nuevos.length)}</b>{" "}
					{fem
						? d.nuevos.length === 1
							? "nueva"
							: "nuevas"
						: d.nuevos.length === 1
							? "nuevo"
							: "nuevos"}
				</li>
				<li className={d.cambiados.length ? "cambia" : undefined}>
					<b>{fmt(d.cambiados.length)}</b> con cambios
				</li>
				{d.eliminados.length ? (
					<li className="elim">
						<b>{fmt(d.eliminados.length)}</b>{" "}
						{d.eliminados.length === 1 ? "pasa" : "pasan"} a eliminado
					</li>
				) : null}
				{d.reactivados.length ? (
					<li className="cambia">
						<b>{fmt(d.reactivados.length)}</b>{" "}
						{d.reactivados.length === 1 ? "se reactiva" : "se reactivan"}
					</li>
				) : null}
				<li>
					<b>{fmt(d.iguales)}</b> sin cambios
				</li>
				<li>
					<b>{fmt(d.faltan.length)}</b> solo en la base
				</li>
			</ul>
		</div>
	);
}

function Campos({ titulo, d }: { titulo: string; d: DifTabla }) {
	if (!d.porCampo.length) return null;
	return (
		<div className="sx-campos">
			<h3>{titulo}</h3>
			<ul>
				{d.porCampo.map((x) => (
					<li key={x.campo}>
						{x.campo} <b>{fmt(x.n)}</b>
					</li>
				))}
			</ul>
		</div>
	);
}

// Lista desplegable; las filas se dibujan solo al abrirla (puede haber miles).
function Seccion({
	titulo,
	filas,
	nota,
	vacia = false,
}: {
	titulo: string;
	filas: FilaCambio[];
	nota?: string;
	vacia?: boolean;
}) {
	const [abierta, setAbierta] = useState(false);
	if (!filas.length || vacia) return null;
	const conCampos = filas.some((f) => f.campos.length);
	return (
		<details
			className="sx-sec"
			onToggle={(e) => setAbierta(e.currentTarget.open)}
		>
			<summary>
				{titulo} <span>· {fmt(filas.length)}</span>
			</summary>
			{abierta ? (
				<div className="sx-sec-in">
					{nota ? <p className="fx-nota">{nota}</p> : null}
					{conCampos ? (
						filas.map((f) => (
							<div key={f.id} className="sx-fila">
								<p className="sx-fila-t">
									<b>{f.id}</b>{" "}
									{f.eliminado ? (
										<span className="sx-tag falta">Eliminado</span>
									) : null}{" "}
									<span className="sx-det">{f.detalle}</span>
								</p>
								<table className="rp-subt sx-dif">
									<thead>
										<tr>
											<th scope="col">Campo</th>
											<th scope="col">Antes</th>
											<th scope="col">Después</th>
										</tr>
									</thead>
									<tbody>
										{f.campos.map((x) => (
											<tr key={x.campo}>
												<th scope="row">{x.campo}</th>
												<td className="antes">{x.antes}</td>
												<td className="despues">{x.despues}</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						))
					) : (
						<ul className="sx-lista">
							{filas.map((f) => (
								<li key={f.id}>
									<b>{f.id}</b>{" "}
									{f.eliminado ? (
										<span className="sx-tag falta">Eliminado</span>
									) : null}{" "}
									<span className="sx-det">{f.detalle}</span>
								</li>
							))}
						</ul>
					)}
				</div>
			) : null}
		</details>
	);
}
