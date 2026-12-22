// Entrar, salir, la sesión actual y cambiar la contraseña propia. Solo
// funciones de servidor: lo que usan los formularios está en #/lib/cuenta y la
// comprobación de la sesión en ./acceso.

import { createServerFn } from "@tanstack/react-start";
import {
	deleteCookie,
	getCookie,
	setCookie,
} from "@tanstack/react-start/server";
import { and, eq, lte, ne, or, sql } from "drizzle-orm";
import { conDb } from "#/db";
import { sesiones, usuarios } from "#/db/schema";
import {
	hashContrasena,
	hashToken,
	nuevoToken,
	verificarContrasena,
} from "#/lib/contrasena";
import { cambioSchema, credencialesSchema, type Usuario } from "#/lib/cuenta";
import { COOKIE, conSesion, DURACION_S, leerSesion } from "./acceso";

export const obtenerSesion = createServerFn({ method: "GET" }).handler(
	async (): Promise<Usuario | null> => conDb(leerSesion),
);

const CREDENCIALES_MAL = "El usuario o la contraseña no son correctos.";
// Para que un usuario que no existe tarde lo mismo que una contraseña errada.
const HASH_FALSO =
	"pbkdf2-sha256$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

export const iniciarSesion = createServerFn({ method: "POST" })
	.validator(credencialesSchema)
	.handler(async ({ data }) =>
		conDb(async (db) => {
			const [u] = await db
				.select({
					id: usuarios.id,
					hash: usuarios.contrasenaHash,
					estado: usuarios.estado,
				})
				.from(usuarios)
				// Con "@" es un correo; si no, el nombre de usuario (nestor.castillo).
				.where(
					data.identificador.includes("@")
						? eq(usuarios.email, data.identificador)
						: eq(usuarios.usuario, data.identificador),
				)
				.limit(1);
			const ok = await verificarContrasena(
				data.contrasena,
				u?.hash ?? HASH_FALSO,
			);
			if (!u || !ok) throw new Error(CREDENCIALES_MAL);
			if (u.estado !== "activo")
				throw new Error(
					"Tu usuario está bloqueado. Pídele a un administrador que lo active.",
				);
			const token = nuevoToken();
			await db
				.delete(sesiones)
				.where(
					and(eq(sesiones.usuarioId, u.id), lte(sesiones.expiraEn, sql`now()`)),
				);
			await db.insert(sesiones).values({
				usuarioId: u.id,
				tokenHash: await hashToken(token),
				expiraEn: new Date(Date.now() + DURACION_S * 1000),
			});
			setCookie(COOKIE, token, {
				httpOnly: true,
				secure: import.meta.env.PROD,
				sameSite: "lax",
				path: "/",
				maxAge: DURACION_S,
			});
		}),
	);

export const cerrarSesion = createServerFn({ method: "POST" }).handler(
	async () => {
		const token = getCookie(COOKIE);
		deleteCookie(COOKIE, { path: "/" });
		if (!token) return;
		const th = await hashToken(token);
		await conDb((db) => db.delete(sesiones).where(eq(sesiones.tokenHash, th)));
	},
);

// Cambia la contraseña propia (admin y lector). Cierra las demás sesiones del
// usuario y mantiene la de este navegador.
export const cambiarContrasena = createServerFn({ method: "POST" })
	.validator(cambioSchema)
	.handler(async ({ data }) =>
		conSesion("lector", async (db, yo) => {
			const [u] = await db
				.select({ hash: usuarios.contrasenaHash })
				.from(usuarios)
				.where(eq(usuarios.id, yo.id));
			if (!u || !(await verificarContrasena(data.actual, u.hash)))
				throw new Error("La contraseña actual no es correcta.");
			const actual = await hashToken(getCookie(COOKIE) ?? "");
			await db.transaction(async (tx) => {
				await tx
					.update(usuarios)
					.set({
						contrasenaHash: await hashContrasena(data.nueva),
						actualizadoEn: sql`now()`,
					})
					.where(eq(usuarios.id, yo.id));
				await tx
					.delete(sesiones)
					.where(
						and(
							eq(sesiones.usuarioId, yo.id),
							or(
								ne(sesiones.tokenHash, actual),
								lte(sesiones.expiraEn, sql`now()`),
							),
						),
					);
			});
		}),
	);
