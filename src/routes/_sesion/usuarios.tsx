import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import {
	Campo,
	erroresPorCampo,
	MarcoCuenta,
	mensajeError,
} from "#/components/reporteria/Cuenta";
import { isoDMY } from "#/lib/balas";
import {
	NOMBRE_ROL,
	ROLES_ASIGNABLES,
	SIN_PERMISO,
	sugerirUsuario,
	usuarioSchema,
} from "#/lib/cuenta";
import {
	actualizarUsuario,
	crearUsuario,
	type FilaUsuario,
	listarUsuarios,
	resetearContrasena,
} from "#/server/usuarios";

export const Route = createFileRoute("/_sesion/usuarios")({
	loader: async () => {
		try {
			return await listarUsuarios();
		} catch (e) {
			// Un lector que llega aquí por la URL vuelve al Detalle.
			if (e instanceof Error && e.message === SIN_PERMISO)
				throw redirect({ to: "/" });
			throw e;
		}
	},
	head: () => ({
		meta: [{ title: "Usuarios | Solicitudes – Balas de plata" }],
	}),
	component: Usuarios,
});

type Abierto =
	| { tipo: "crear" }
	| { tipo: "editar"; u: FilaUsuario }
	| { tipo: "resetear"; u: FilaUsuario }
	| { tipo: "clave"; nombre: string; contrasena: string; nuevo: boolean };

const nombreDe = (u: Pick<FilaUsuario, "nombre" | "apellido">) =>
	`${u.nombre} ${u.apellido}`;

function Usuarios() {
	const { yo, usuarios } = Route.useLoaderData();
	const [abierto, setAbierto] = useState<Abierto | null>(null);
	const activos = usuarios.filter((u) => u.estado === "activo").length;

	return (
		<MarcoCuenta subtitulo="Gestión de usuarios.">
			<section className="cu-usuarios" aria-labelledby="usuarios-t">
				<div className="cu-cab">
					<div>
						<h2 className="rp-h2" id="usuarios-t">
							Usuarios
						</h2>
						<p className="rp-sub">
							Quién puede entrar al dashboard, con su usuario o su correo.{" "}
							<b>Administrador</b>: ve todo, carga el Excel y gestiona usuarios.{" "}
							<b>Lector</b>: ve las pestañas, la ficha y descarga Excel. La{" "}
							<b>cuenta maestra</b> (usuario admin) puede todo y solo se
							modifica entrando con ella.
						</p>
					</div>
					<button
						type="button"
						className="rp-pill cu-prim"
						onClick={() => setAbierto({ tipo: "crear" })}
					>
						+ Nuevo usuario
					</button>
				</div>
				<div className="rp-tablewrap">
					<table className="rp-table">
						<caption className="sr-only">
							{usuarios.length} usuarios, {activos} activos
						</caption>
						<thead>
							<tr>
								<th scope="col">Nombre</th>
								<th scope="col">Usuario</th>
								<th scope="col">Correo</th>
								<th scope="col">Rol</th>
								<th scope="col">Estado</th>
								<th scope="col">Sesiones abiertas</th>
								<th scope="col">Creado</th>
								<th scope="col">
									<span className="sr-only">Acciones</span>
								</th>
							</tr>
						</thead>
						<tbody>
							{usuarios.map((u) => (
								<tr key={u.id}>
									<td>
										{nombreDe(u)}
										{u.id === yo ? <span className="cu-tu"> (tú)</span> : null}
									</td>
									<td>
										{u.usuario ?? <span className="cu-tu">Sin usuario</span>}
									</td>
									<td>{u.email ?? <span className="cu-tu">—</span>}</td>
									<td>{NOMBRE_ROL[u.rol]}</td>
									<td>
										<span className={`cu-estado ${u.estado}`}>
											{u.estado === "activo" ? "Activo" : "Bloqueado"}
										</span>
									</td>
									<td>{u.sesiones}</td>
									<td>{isoDMY(u.creadoEn.slice(0, 10))}</td>
									<td className="cu-acc">
										{/* A la cuenta maestra solo la edita ella misma. */}
										{u.rol === "root" && u.id !== yo ? null : (
											<span className="cu-acc-btns">
												<button
													type="button"
													className="rp-link"
													onClick={() => setAbierto({ tipo: "editar", u })}
												>
													Editar
												</button>
												{u.id !== yo ? (
													<button
														type="button"
														className="rp-link"
														onClick={() => setAbierto({ tipo: "resetear", u })}
													>
														Resetear contraseña
													</button>
												) : null}
											</span>
										)}
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</section>
			{abierto?.tipo === "crear" || abierto?.tipo === "editar" ? (
				<FormUsuario
					u={abierto.tipo === "editar" ? abierto.u : null}
					esYo={abierto.tipo === "editar" && abierto.u.id === yo}
					onCerrar={() => setAbierto(null)}
					onCreado={(nombre, contrasena) =>
						setAbierto({ tipo: "clave", nombre, contrasena, nuevo: true })
					}
				/>
			) : abierto?.tipo === "resetear" ? (
				<Resetear
					u={abierto.u}
					onCerrar={() => setAbierto(null)}
					onHecho={(contrasena) =>
						setAbierto({
							tipo: "clave",
							nombre: nombreDe(abierto.u),
							contrasena,
							nuevo: false,
						})
					}
				/>
			) : abierto?.tipo === "clave" ? (
				<Clave {...abierto} onCerrar={() => setAbierto(null)} />
			) : null}
		</MarcoCuenta>
	);
}

// <dialog> modal: Escape o "Cancelar" lo cierran.
function Dialogo({
	titulo,
	onCerrar,
	children,
}: {
	titulo: string;
	onCerrar: () => void;
	children: React.ReactNode;
}) {
	const ref = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		ref.current?.showModal();
	}, []);
	return (
		<dialog
			ref={ref}
			className="cu-dlg"
			aria-labelledby="dlg-t"
			onCancel={(e) => {
				e.preventDefault();
				onCerrar();
			}}
		>
			<h2 className="rp-h2" id="dlg-t">
				{titulo}
			</h2>
			{children}
		</dialog>
	);
}

function FormUsuario({
	u,
	esYo,
	onCerrar,
	onCreado,
}: {
	u: FilaUsuario | null;
	esYo: boolean;
	onCerrar: () => void;
	onCreado: (nombre: string, contrasena: string) => void;
}) {
	const router = useRouter();
	const crear = useServerFn(crearUsuario);
	const actualizar = useServerFn(actualizarUsuario);
	const [errores, setErrores] = useState<Record<string, string>>({});
	const [general, setGeneral] = useState("");
	const [ocupado, setOcupado] = useState(false);
	const maestra = u?.rol === "root";
	// Al crear, el usuario se sugiere con el nombre (Néstor Castillo →
	// nestor.castillo) hasta que se escribe a mano.
	const [usuario, setUsuario] = useState(u?.usuario ?? "");
	const [aMano, setAMano] = useState(Boolean(u));
	const sugerir = (e: React.FormEvent<HTMLFormElement>) => {
		if (aMano) return;
		const f = new FormData(e.currentTarget);
		setUsuario(
			sugerirUsuario(
				String(f.get("nombre") ?? ""),
				String(f.get("apellido") ?? ""),
			),
		);
	};

	const enviar = async (e: React.FormEvent<HTMLFormElement>) => {
		e.preventDefault();
		const f = new FormData(e.currentTarget);
		const r = usuarioSchema.safeParse({
			nombre: f.get("nombre"),
			apellido: f.get("apellido"),
			usuario: f.get("usuario"),
			email: f.get("email"),
			// El rol de la cuenta maestra no se elige: el servidor lo conserva.
			rol: maestra ? "admin" : (f.get("rol") ?? u?.rol),
		});
		setGeneral("");
		if (!r.success) {
			setErrores(erroresPorCampo(r.error.issues));
			return;
		}
		setErrores({});
		setOcupado(true);
		try {
			if (u) {
				await actualizar({
					data: {
						...r.data,
						id: u.id,
						estado: f.get("estado") === "bloqueado" ? "bloqueado" : "activo",
					},
				});
				await router.invalidate({ sync: true });
				onCerrar();
			} else {
				const { contrasena } = await crear({ data: r.data });
				await router.invalidate({ sync: true });
				onCreado(nombreDe(r.data), contrasena);
			}
		} catch (err) {
			setGeneral(mensajeError(err));
			setOcupado(false);
		}
	};

	return (
		<Dialogo
			titulo={u ? `Editar a ${nombreDe(u)}` : "Nuevo usuario"}
			onCerrar={onCerrar}
		>
			<form className="cu-form" onSubmit={enviar} onInput={sugerir} noValidate>
				{general ? (
					<p className="cu-aviso err" role="alert">
						{general}
					</p>
				) : null}
				<div className="cu-par">
					<Campo
						etiqueta="Nombre"
						name="nombre"
						defaultValue={u?.nombre}
						autoComplete="off"
						error={errores.nombre}
					/>
					<Campo
						etiqueta="Apellido"
						name="apellido"
						defaultValue={u?.apellido}
						autoComplete="off"
						error={errores.apellido}
					/>
				</div>
				<Campo
					etiqueta="Usuario"
					name="usuario"
					value={usuario}
					onChange={(e) => {
						setAMano(true);
						setUsuario(e.currentTarget.value);
					}}
					autoComplete="off"
					autoCapitalize="none"
					spellCheck={false}
					error={errores.usuario}
					ayuda="Con él entra; por ejemplo nestor.castillo."
				/>
				<Campo
					etiqueta="Correo (opcional)"
					name="email"
					type="email"
					defaultValue={u?.email ?? ""}
					autoComplete="off"
					error={errores.email}
					ayuda="Si lo tiene, también puede entrar con él."
				/>
				<div className="cu-par">
					<div className="cu-campo">
						<label htmlFor="u-rol">Rol</label>
						<select
							id="u-rol"
							name="rol"
							defaultValue={u?.rol ?? "lector"}
							disabled={esYo || maestra}
						>
							{maestra ? (
								<option value="root">{NOMBRE_ROL.root}</option>
							) : (
								ROLES_ASIGNABLES.map((r) => (
									<option key={r} value={r}>
										{NOMBRE_ROL[r]}
									</option>
								))
							)}
						</select>
					</div>
					{u ? (
						<div className="cu-campo">
							<label htmlFor="u-estado">Estado</label>
							<select
								id="u-estado"
								name="estado"
								defaultValue={u.estado}
								disabled={esYo}
							>
								<option value="activo">Activo</option>
								<option value="bloqueado">Bloqueado (no puede entrar)</option>
							</select>
						</div>
					) : null}
				</div>
				{maestra ? (
					<p className="cu-ayuda">
						La cuenta maestra no cambia de rol ni se bloquea.
					</p>
				) : esYo ? (
					<p className="cu-ayuda">
						No puedes cambiar tu propio rol ni bloquearte.
					</p>
				) : u ? (
					<p className="cu-ayuda">
						Bloquear cierra sus sesiones abiertas. Los usuarios no se borran: se
						bloquean.
					</p>
				) : (
					<p className="cu-ayuda">
						Al crearlo se genera una contraseña que verás una sola vez.
					</p>
				)}
				{/* Un select deshabilitado no se envía: el valor va oculto. */}
				{esYo && u ? (
					<>
						<input type="hidden" name="rol" value={u.rol} />
						<input type="hidden" name="estado" value={u.estado} />
					</>
				) : null}
				<div className="cu-botones">
					<button type="button" className="rp-pill" onClick={onCerrar}>
						Cancelar
					</button>
					<button type="submit" className="rp-pill cu-prim" disabled={ocupado}>
						{ocupado ? "Guardando…" : u ? "Guardar cambios" : "Crear usuario"}
					</button>
				</div>
			</form>
		</Dialogo>
	);
}

function Resetear({
	u,
	onCerrar,
	onHecho,
}: {
	u: FilaUsuario;
	onCerrar: () => void;
	onHecho: (contrasena: string) => void;
}) {
	const router = useRouter();
	const resetear = useServerFn(resetearContrasena);
	const [general, setGeneral] = useState("");
	const [ocupado, setOcupado] = useState(false);
	return (
		<Dialogo titulo="Resetear contraseña" onCerrar={onCerrar}>
			<div className="cu-form">
				{general ? (
					<p className="cu-aviso err" role="alert">
						{general}
					</p>
				) : null}
				<p className="cu-txt">
					Se genera una contraseña nueva para <b>{nombreDe(u)}</b> y se cierran
					sus sesiones abiertas. La actual deja de servir.
				</p>
				<div className="cu-botones">
					<button type="button" className="rp-pill" onClick={onCerrar}>
						Cancelar
					</button>
					<button
						type="button"
						className="rp-pill cu-prim"
						disabled={ocupado}
						onClick={async () => {
							setOcupado(true);
							try {
								const { contrasena } = await resetear({ data: { id: u.id } });
								await router.invalidate({ sync: true });
								onHecho(contrasena);
							} catch (err) {
								setGeneral(mensajeError(err));
								setOcupado(false);
							}
						}}
					>
						{ocupado ? "Generando…" : "Generar contraseña nueva"}
					</button>
				</div>
			</div>
		</Dialogo>
	);
}

// La contraseña generada, una sola vez.
function Clave({
	nombre,
	contrasena,
	nuevo,
	onCerrar,
}: {
	nombre: string;
	contrasena: string;
	nuevo: boolean;
	onCerrar: () => void;
}) {
	const [copiada, setCopiada] = useState(false);
	return (
		<Dialogo
			titulo={nuevo ? "Usuario creado" : "Contraseña nueva"}
			onCerrar={onCerrar}
		>
			<div className="cu-form">
				<p className="cu-txt">
					Contraseña de <b>{nombre}</b>. Cópiala ahora:{" "}
					<b>no se vuelve a mostrar</b>. Entrégasela por un canal privado; podrá
					cambiarla en Mi perfil.
				</p>
				<div className="cu-clave">
					<code>{contrasena}</code>
					<button
						type="button"
						className="rp-pill"
						onClick={async () => {
							await navigator.clipboard.writeText(contrasena);
							setCopiada(true);
						}}
					>
						{copiada ? "Copiada" : "Copiar"}
					</button>
				</div>
				<div className="cu-botones">
					<button type="button" className="rp-pill cu-prim" onClick={onCerrar}>
						Listo
					</button>
				</div>
			</div>
		</Dialogo>
	);
}
