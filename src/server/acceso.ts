// Sesión en el servidor (no importar desde el navegador: usa la base y las
// cookies de la petición). La cookie httpOnly lleva un token aleatorio; la tabla
// `sesiones` guarda su SHA-256. Cerrar sesión, bloquear a alguien o resetear su
// contraseña borra sus sesiones y deja de valer en la siguiente petición.
//
// Todas las funciones de servidor que leen o escriben datos pasan por
// `conSesion(rol, …)`: sin sesión responden con un redirect a /login, y con un
// rol que no alcanza, con un error. Úsalo solo dentro de los handlers, así el
// compilador lo saca del código del navegador.

import { redirect } from "@tanstack/react-router";
import { deleteCookie, getCookie } from "@tanstack/react-start/server";
import { and, eq, gt, sql } from "drizzle-orm";
import { conDb, type Database } from "#/db";
import { sesiones, usuarios } from "#/db/schema";
import { hashToken } from "#/lib/contrasena";
import { esAdmin, type Rol, SIN_PERMISO, type Usuario } from "#/lib/cuenta";

export const COOKIE = "bp_sesion";
// Una sesión dura 12 horas; después hay que volver a entrar.
export const DURACION_S = 12 * 60 * 60;

const columnasUsuario = {
	id: usuarios.id,
	nombre: usuarios.nombre,
	apellido: usuarios.apellido,
	usuario: usuarios.usuario,
	email: usuarios.email,
	rol: usuarios.rol,
};

export async function leerSesion(db: Database): Promise<Usuario | null> {
	const token = getCookie(COOKIE);
	if (!token) return null;
	const [u] = await db
		.select(columnasUsuario)
		.from(sesiones)
		.innerJoin(usuarios, eq(usuarios.id, sesiones.usuarioId))
		.where(
			and(
				eq(sesiones.tokenHash, await hashToken(token)),
				gt(sesiones.expiraEn, sql`now()`),
				eq(usuarios.estado, "activo"),
			),
		)
		.limit(1);
	return u ?? null;
}

// Abre la base, exige una sesión válida con al menos `rol` y corre `fn`.
export function conSesion<T>(
	rol: Rol,
	fn: (db: Database, usuario: Usuario) => Promise<T>,
) {
	return conDb(async (db) => {
		const usuario = await leerSesion(db);
		if (!usuario) {
			deleteCookie(COOKIE, { path: "/" });
			throw redirect({ to: "/login" });
		}
		if (rol === "admin" && !esAdmin(usuario.rol)) throw new Error(SIN_PERMISO);
		return fn(db, usuario);
	});
}
