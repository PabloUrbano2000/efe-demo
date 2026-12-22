// Piezas de la cuenta: menú del usuario en el encabezado (Mi perfil, Usuarios
// para el admin, Cerrar sesión), el marco de las pantallas de cuenta (mismo
// encabezado que la reportería, sin panel de filtros) y los campos de los
// formularios. Clases cu-* en reporteria-app.css, con los colores del original.

import { getRouteApi, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useId, useRef } from "react";
import { esAdmin, NOMBRE_ROL } from "#/lib/cuenta";
import { cerrarSesion } from "#/server/sesion";
import { PESTANAS, sinDefectos } from "./Marco";

const sesionApi = getRouteApi("/_sesion");

const iniciales = (n: string, a: string) =>
	`${n.trim()[0] ?? ""}${a.trim()[0] ?? ""}`.toUpperCase();

export function MenuUsuario() {
	const { usuario: u } = sesionApi.useLoaderData();
	const router = useRouter();
	const salir = useServerFn(cerrarSesion);
	const id = useId();
	const boton = useRef<HTMLButtonElement>(null);
	const caja = useRef<HTMLDivElement>(null);

	// Al abrir, se alinea con el borde derecho del botón.
	const ubicar = (e: React.ToggleEvent<HTMLDivElement>) => {
		const b = boton.current?.getBoundingClientRect();
		const c = caja.current;
		if (e.newState !== "open" || !b || !c) return;
		c.style.top = `${b.bottom + 8}px`;
		c.style.right = `${Math.max(8, window.innerWidth - b.right)}px`;
	};
	const cerrar = () => caja.current?.hidePopover();

	return (
		<div className="cu-menu">
			<button
				type="button"
				className="cu-yo"
				ref={boton}
				popoverTarget={id}
				aria-label={`Tu cuenta: ${u.nombre} ${u.apellido}`}
			>
				<span className="cu-ini" aria-hidden="true">
					{iniciales(u.nombre, u.apellido)}
				</span>
				<span className="cu-nom">{u.nombre}</span>
			</button>
			<div
				id={id}
				popover="auto"
				className="cu-pop"
				ref={caja}
				onBeforeToggle={ubicar}
			>
				<div className="cu-quien">
					<b>
						{u.nombre} {u.apellido}
					</b>
					<span className="cu-dato">{u.usuario ?? u.email}</span>
					<span className="cu-rol">{NOMBRE_ROL[u.rol]}</span>
				</div>
				<Link to="/perfil" className="cu-op" onClick={cerrar}>
					Mi perfil y contraseña
				</Link>
				{esAdmin(u.rol) ? (
					<Link to="/usuarios" className="cu-op" onClick={cerrar}>
						Usuarios
					</Link>
				) : null}
				<button
					type="button"
					className="cu-op cu-salir"
					onClick={async () => {
						cerrar();
						await salir();
						await router.navigate({ to: "/login" });
						await router.invalidate();
					}}
				>
					Cerrar sesión
				</button>
			</div>
		</div>
	);
}

// Encabezado de la reportería (logo, título, pestañas) para Mi perfil y
// Usuarios, que no son pestañas del original.
export function MarcoCuenta({
	subtitulo,
	children,
}: {
	subtitulo: string;
	children: React.ReactNode;
}) {
	return (
		<div className="rp">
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
						<span className="rp-src" />
						<MenuUsuario />
					</div>
					<div className="rp-title">
						<div>
							<h1>Solicitudes – Balas de plata</h1>
							<p>{subtitulo}</p>
						</div>
					</div>
					<div className="rp-tabsrow">
						<nav className="rp-tabs" id="pestanas" aria-label="Pestañas">
							{PESTANAS.map((p) => (
								<Link
									key={p.id}
									to={p.to}
									search={sinDefectos}
									className="rp-pill"
								>
									{p.t}
								</Link>
							))}
						</nav>
					</div>
				</div>
			</header>
			<main className="cu-main" id="contenido">
				<div className="rp-wrap">{children}</div>
			</main>
		</div>
	);
}

export function Campo({
	etiqueta,
	error,
	ayuda,
	...input
}: {
	etiqueta: string;
	error?: string;
	ayuda?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
	const id = useId();
	const desc = error ? `${id}-e` : ayuda ? `${id}-a` : undefined;
	return (
		<div className="cu-campo">
			<label htmlFor={id}>{etiqueta}</label>
			<input
				id={id}
				aria-invalid={error ? true : undefined}
				aria-describedby={desc}
				{...input}
			/>
			{error ? (
				<p className="cu-err" id={`${id}-e`}>
					{error}
				</p>
			) : ayuda ? (
				<p className="cu-ayuda" id={`${id}-a`}>
					{ayuda}
				</p>
			) : null}
		</div>
	);
}

// Errores de un safeParse de Zod, por campo (el primero de cada uno).
export function erroresPorCampo(
	issues: { path: PropertyKey[]; message: string }[],
) {
	const r: Record<string, string> = {};
	for (const i of issues) {
		const k = String(i.path[0] ?? "");
		r[k] ??= i.message;
	}
	return r;
}

export const mensajeError = (e: unknown) =>
	e instanceof Error && e.message
		? e.message
		: "No se pudo completar. Vuelve a intentarlo.";
