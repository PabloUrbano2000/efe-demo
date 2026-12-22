// Gestión de usuarios (solo admin), como "Membri del team" de ALSI: crear con
// una contraseña generada que se muestra una sola vez, editar nombre, rol y
// estado, y resetear la contraseña. No se borran usuarios: se bloquean.

import { createServerFn } from "@tanstack/react-start";
import { and, asc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "#/db";
import { sesiones, usuarios } from "#/db/schema";
import { generarContrasena, hashContrasena } from "#/lib/contrasena";
import {
	ESTADOS_USUARIO,
	type EstadoUsuario,
	type Rol,
	usuarioSchema,
} from "#/lib/cuenta";
import { conSesion } from "./acceso";

export type FilaUsuario = {
	id: string;
	nombre: string;
	apellido: string;
	email: string;
	rol: Rol;
	estado: EstadoUsuario;
	creadoEn: string;
	// Sesiones abiertas ahora (navegadores donde entró y no ha salido).
	sesiones: number;
};

export const listarUsuarios = createServerFn({ method: "GET" }).handler(
	async (): Promise<{ yo: string; usuarios: FilaUsuario[] }> =>
		conSesion("admin", async (db, yo) => {
			const filas = await db
				.select({
					id: usuarios.id,
					nombre: usuarios.nombre,
					apellido: usuarios.apellido,
					email: usuarios.email,
					rol: usuarios.rol,
					estado: usuarios.estado,
					creadoEn: usuarios.creadoEn,
					// Columnas con su tabla escritas a mano: drizzle las deja sin calificar y
					// dentro de la subconsulta "id" sería el de sesiones.
					sesiones: sql<number>`(select count(*)::int from sesiones s where s.usuario_id = "usuarios"."id" and s.expira_en > now())`,
				})
				.from(usuarios)
				.orderBy(asc(usuarios.nombre), asc(usuarios.apellido));
			return {
				yo: yo.id,
				usuarios: filas.map((f) => ({
					...f,
					creadoEn: f.creadoEn.toISOString(),
				})),
			};
		}),
);

const EMAIL_USADO = "Ya hay un usuario con ese correo.";

export const crearUsuario = createServerFn({ method: "POST" })
	.validator(usuarioSchema)
	.handler(async ({ data }) =>
		conSesion("admin", async (db) => {
			const contrasena = generarContrasena();
			const creado = await db
				.insert(usuarios)
				.values({ ...data, contrasenaHash: await hashContrasena(contrasena) })
				.onConflictDoNothing({ target: usuarios.email })
				.returning({ id: usuarios.id });
			if (!creado.length) throw new Error(EMAIL_USADO);
			return { contrasena };
		}),
	);

const idSchema = z.object({ id: z.uuid() });

// Que siempre quede al menos un administrador activo.
async function quedaOtroAdmin(db: Database, id: string) {
	const [r] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(usuarios)
		.where(
			and(
				eq(usuarios.rol, "admin"),
				eq(usuarios.estado, "activo"),
				ne(usuarios.id, id),
			),
		);
	return (r?.n ?? 0) > 0;
}

export const actualizarUsuario = createServerFn({ method: "POST" })
	.validator(
		usuarioSchema.extend({
			...idSchema.shape,
			estado: z.enum(ESTADOS_USUARIO),
		}),
	)
	.handler(async ({ data }) =>
		conSesion("admin", async (db, yo) => {
			const { id, ...valores } = data;
			const pierdeAdmin =
				valores.rol !== "admin" || valores.estado !== "activo";
			if (id === yo.id && pierdeAdmin)
				throw new Error(
					"No puedes quitarte el rol de administrador ni bloquearte a ti mismo.",
				);
			if (pierdeAdmin && !(await quedaOtroAdmin(db, id))) {
				const [antes] = await db
					.select({ rol: usuarios.rol, estado: usuarios.estado })
					.from(usuarios)
					.where(eq(usuarios.id, id));
				if (antes?.rol === "admin" && antes.estado === "activo")
					throw new Error("Tiene que quedar al menos un administrador activo.");
			}
			const otro = await db
				.select({ id: usuarios.id })
				.from(usuarios)
				.where(and(eq(usuarios.email, valores.email), ne(usuarios.id, id)))
				.limit(1);
			if (otro.length) throw new Error(EMAIL_USADO);
			await db.transaction(async (tx) => {
				const r = await tx
					.update(usuarios)
					.set({ ...valores, actualizadoEn: sql`now()` })
					.where(eq(usuarios.id, id))
					.returning({ id: usuarios.id });
				if (!r.length) throw new Error("Ese usuario ya no existe.");
				// Bloquear cierra sus sesiones.
				if (valores.estado === "bloqueado")
					await tx.delete(sesiones).where(eq(sesiones.usuarioId, id));
			});
		}),
	);

// Genera una contraseña nueva (se muestra una vez) y cierra sus sesiones.
export const resetearContrasena = createServerFn({ method: "POST" })
	.validator(idSchema)
	.handler(async ({ data }) =>
		conSesion("admin", async (db, yo) => {
			if (data.id === yo.id)
				throw new Error("Tu propia contraseña se cambia en Mi perfil.");
			const contrasena = generarContrasena();
			await db.transaction(async (tx) => {
				const r = await tx
					.update(usuarios)
					.set({
						contrasenaHash: await hashContrasena(contrasena),
						actualizadoEn: sql`now()`,
					})
					.where(eq(usuarios.id, data.id))
					.returning({ id: usuarios.id });
				if (!r.length) throw new Error("Ese usuario ya no existe.");
				await tx.delete(sesiones).where(eq(sesiones.usuarioId, data.id));
			});
			return { contrasena };
		}),
	);
