import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import {
	Campo,
	erroresPorCampo,
	MarcoCuenta,
	mensajeError,
} from "#/components/reporteria/Cuenta";
import { cambioSchema, NOMBRE_ROL, type Rol } from "#/lib/cuenta";
import { cambiarContrasena } from "#/server/sesion";

const QUE_PUEDE: Record<Rol, string> = {
	root: "puede todo y gestiona a todos los usuarios",
	admin: "ve todo, carga el Excel y gestiona usuarios",
	lector: "ve las pestañas, la ficha y descarga Excel",
};

export const Route = createFileRoute("/_sesion/perfil")({
	head: () => ({
		meta: [{ title: "Mi perfil | Solicitudes – Balas de plata" }],
	}),
	component: Perfil,
});

const sesionApi = getRouteApi("/_sesion");

function Perfil() {
	const { usuario: u } = sesionApi.useLoaderData();
	const cambiar = useServerFn(cambiarContrasena);
	const [errores, setErrores] = useState<Record<string, string>>({});
	const [aviso, setAviso] = useState<{ t: string; err?: boolean } | null>(null);
	const [ocupado, setOcupado] = useState(false);

	const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const form = e.currentTarget;
		const f = new FormData(form);
		const r = cambioSchema.safeParse({
			actual: f.get("actual"),
			nueva: f.get("nueva"),
			repetir: f.get("repetir"),
		});
		setAviso(null);
		if (!r.success) {
			setErrores(erroresPorCampo(r.error.issues));
			return;
		}
		setErrores({});
		setOcupado(true);
		try {
			await cambiar({ data: r.data });
			form.reset();
			setAviso({
				t: "Listo: cambiaste tu contraseña. Se cerraron tus sesiones en otros navegadores; en este sigues dentro.",
			});
		} catch (err) {
			setAviso({ t: mensajeError(err), err: true });
		} finally {
			setOcupado(false);
		}
	};

	return (
		<MarcoCuenta subtitulo="Tu cuenta.">
			<div className="cu-cols">
				<section className="rp-card cu-card" aria-labelledby="perfil-t">
					<h2 className="rp-h2" id="perfil-t">
						Mi perfil
					</h2>
					<dl className="cu-datos">
						<dt>Nombre</dt>
						<dd>
							{u.nombre} {u.apellido}
						</dd>
						<dt>Usuario</dt>
						<dd>
							{u.usuario ?? <span className="cu-ayuda">Sin usuario</span>}
						</dd>
						<dt>Correo</dt>
						<dd>{u.email ?? <span className="cu-ayuda">Sin correo</span>}</dd>
						<dt>Rol</dt>
						<dd>
							{NOMBRE_ROL[u.rol]}
							<span className="cu-ayuda">{` · ${QUE_PUEDE[u.rol]}`}</span>
						</dd>
					</dl>
					<p className="cu-ayuda">
						{u.rol === "root"
							? "Tu nombre, usuario y correo los cambias en Usuarios."
							: "Para cambiar tu nombre, usuario, correo o rol, habla con un administrador."}
					</p>
				</section>
				<form
					className="rp-card cu-card cu-form"
					method="post"
					onSubmit={enviar}
					noValidate
					aria-labelledby="clave-t"
				>
					<h2 className="rp-h2" id="clave-t">
						Cambiar contraseña
					</h2>
					{aviso ? (
						<p
							className={`cu-aviso${aviso.err ? " err" : " ok"}`}
							role={aviso.err ? "alert" : "status"}
						>
							{aviso.t}
						</p>
					) : null}
					<Campo
						etiqueta="Contraseña actual"
						name="actual"
						type="password"
						autoComplete="current-password"
						error={errores.actual}
					/>
					<Campo
						etiqueta="Contraseña nueva"
						name="nueva"
						type="password"
						autoComplete="new-password"
						error={errores.nueva}
						ayuda="Al menos 10 caracteres."
					/>
					<Campo
						etiqueta="Repite la contraseña nueva"
						name="repetir"
						type="password"
						autoComplete="new-password"
						error={errores.repetir}
					/>
					<button type="submit" className="rp-pill cu-prim" disabled={ocupado}>
						{ocupado ? "Guardando…" : "Cambiar contraseña"}
					</button>
				</form>
			</div>
		</MarcoCuenta>
	);
}
