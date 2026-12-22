import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { z } from "zod";
import {
	Campo,
	erroresPorCampo,
	mensajeError,
} from "#/components/reporteria/Cuenta";
import { emailSchema } from "#/lib/cuenta";
import { iniciarSesion, obtenerSesion } from "#/server/sesion";

// Solo rutas de este sitio ("/…", no "//otro-sitio").
const volverSchema = z
	.string()
	.regex(/^\/(?!\/)/)
	.optional()
	.catch(undefined);

const formSchema = z.object({
	email: emailSchema,
	contrasena: z.string().min(1, "Escribe tu contraseña."),
});

export const Route = createFileRoute("/login")({
	validateSearch: z.object({ volver: volverSchema }),
	loaderDeps: ({ search: { volver } }) => ({ volver }),
	loader: async ({ deps }) => {
		if (await obtenerSesion()) throw redirect({ href: deps.volver ?? "/" });
	},
	head: () => ({
		meta: [{ title: "Entrar | Solicitudes – Balas de plata" }],
	}),
	component: Login,
});

function Login() {
	const { volver } = Route.useSearch();
	const router = useRouter();
	const entrar = useServerFn(iniciarSesion);
	const [errores, setErrores] = useState<Record<string, string>>({});
	const [general, setGeneral] = useState("");
	const [ocupado, setOcupado] = useState(false);
	const [ver, setVer] = useState(false);
	const [bloqMayus, setBloqMayus] = useState(false);

	const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const f = new FormData(e.currentTarget);
		const r = formSchema.safeParse({
			email: f.get("email"),
			contrasena: f.get("contrasena"),
		});
		setGeneral("");
		if (!r.success) {
			setErrores(erroresPorCampo(r.error.issues));
			return;
		}
		setErrores({});
		setOcupado(true);
		try {
			await entrar({ data: r.data });
			await router.invalidate();
			await router.navigate({ href: volver ?? "/", replace: true });
		} catch (err) {
			setGeneral(mensajeError(err));
			setOcupado(false);
		}
	};

	// Bloq Mayús activado mientras se escribe la contraseña.
	const mayus = (e: React.KeyboardEvent<HTMLInputElement>) =>
		setBloqMayus(e.getModifierState("CapsLock"));

	return (
		<div className="rp cu-login">
			<main className="cu-l" id="contenido">
				<div className="rp-logo cu-l-logo">
					<img src="/efectibank.png" alt="Efectibank" width={149} height={28} />
				</div>
				<section className="cu-l-marca" aria-labelledby="l-titulo">
					<h1 className="cu-l-titulo" id="l-titulo">
						Solicitudes – Balas de plata
					</h1>
					<p className="cu-l-sub">
						El estado de cada solicitud, desde que llega a Sistemas hasta que
						está en producción.
					</p>
				</section>
				{/* Estados reales del Glosario; el punto amarillo lo recorre una vez. */}
				<ol className="cu-ruta" aria-label="Recorrido de una solicitud">
					<li>Enviado a Sistemas</li>
					<li>Desarrollo</li>
					<li>Pruebas UAT</li>
					<li>Producción</li>
				</ol>
				<form
					className="cu-l-form cu-form"
					method="post"
					onSubmit={enviar}
					noValidate
					aria-labelledby="l-entrar"
				>
					<h2 className="cu-l-h2" id="l-entrar">
						Entrar
					</h2>
					{general ? (
						<p className="cu-aviso err" role="alert">
							{general}
						</p>
					) : null}
					<Campo
						etiqueta="Correo"
						name="email"
						type="email"
						autoComplete="username"
						autoFocus
						error={errores.email}
					/>
					<div className="cu-campo">
						<label htmlFor="l-clave">Contraseña</label>
						<div className="cu-clave-in">
							<input
								id="l-clave"
								name="contrasena"
								type={ver ? "text" : "password"}
								autoComplete="current-password"
								aria-invalid={errores.contrasena ? true : undefined}
								aria-describedby={
									errores.contrasena
										? "l-clave-e"
										: bloqMayus
											? "l-clave-m"
											: undefined
								}
								onKeyUp={mayus}
								onKeyDown={mayus}
								onBlur={() => setBloqMayus(false)}
							/>
							<button
								type="button"
								className="cu-mostrar"
								aria-pressed={ver}
								aria-controls="l-clave"
								onClick={() => setVer((v) => !v)}
							>
								{ver ? "Ocultar" : "Mostrar"}
							</button>
						</div>
						{errores.contrasena ? (
							<p className="cu-err" id="l-clave-e">
								{errores.contrasena}
							</p>
						) : bloqMayus ? (
							<p className="cu-ayuda cu-mayus" id="l-clave-m">
								Bloq Mayús está activado.
							</p>
						) : null}
					</div>
					<button type="submit" className="cu-l-boton" disabled={ocupado}>
						{ocupado ? "Entrando…" : "Entrar"}
					</button>
					<p className="cu-ayuda">
						¿Sin usuario o sin contraseña? Pídeselo a un administrador.
					</p>
				</form>
			</main>
		</div>
	);
}
