// Gestión de usuarios (admin y la cuenta maestra), como "Membri del team" de
// ALSI: crear con una contraseña generada que se muestra una sola vez, editar
// nombre, usuario, correo, rol y estado, y resetear la contraseña. No se borran
// usuarios: se bloquean. La cuenta maestra (root) no se puede tocar desde otra
// cuenta: solo ella edita sus datos, y su rol y estado no cambian.

import { createServerFn } from "@tanstack/react-start";
import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "#/db";
import { sesiones, usuarios } from "#/db/schema";
import { generarContrasena, hashContrasena } from "#/lib/contrasena";
import {
	ESTADOS_USUARIO,
	type EstadoUsuario,
	type Rol,
	type Usuario,
	usuarioSchema,
} from "#/lib/cuenta";
import { conSesion } from "./acceso";

export type FilaUsuario = {
	id: string;
	nombre: string;
	apellido: string;
	usuario: string | null;
	email: string | null;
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
					usuario: usuarios.usuario,
					email: usuarios.email,
					rol: usuarios.rol,
					estado: usuarios.estado,
					creadoEn: usuarios.creadoEn,
					// Columnas con su tabla escritas a mano: drizzle las deja sin calificar y
					// dentro de la subconsulta "id" sería el de sesiones.
					sesiones: sql<number>`(select count(*)::int from sesiones s where s.usuario_id = "usuarios"."id" and s.expira_en > now())`,
				})
				.from(usuarios)
				// La cuenta maestra primero; después por nombre.
				.orderBy(
					sql`${usuarios.rol} <> 'root'`,
					asc(usuarios.nombre),
					asc(usuarios.apellido),
				);
			return {
				yo: yo.id,
				usuarios: filas.map((f) => ({
					...f,
					creadoEn: f.creadoEn.toISOString(),
				})),
			};
		}),
);

const USUARIO_USADO = "Ya hay alguien con ese nombre de usuario.";
const EMAIL_USADO = "Ya hay un usuario con ese correo.";

// Que el usuario y el correo no los tenga otra cuenta (`id`: la que se edita).
async function revisarDuplicados(
	db: Database,
	valores: { usuario: string; email: string | null },
	id?: string,
) {
	const otros = await db
		.select({ usuario: usuarios.usuario, email: usuarios.email })
		.from(usuarios)
		.where(
			and(
				id ? ne(usuarios.id, id) : undefined,
				valores.email
					? sql`(${usuarios.usuario} = ${valores.usuario} or ${usuarios.email} = ${valores.email})`
					: eq(usuarios.usuario, valores.usuario),
			),
		);
	if (otros.some((o) => o.usuario === valores.usuario))
		throw new Error(USUARIO_USADO);
	if (otros.length) throw new Error(EMAIL_USADO);
}

export const crearUsuario = createServerFn({ method: "POST" })
	.validator(usuarioSchema)
	.handler(async ({ data }) =>
		conSesion("admin", async (db) => {
			await revisarDuplicados(db, data);
			const contrasena = generarContrasena();
			const creado = await db
				.insert(usuarios)
				.values({ ...data, contrasenaHash: await hashContrasena(contrasena) })
				// Si otra persona lo creó recién, no se pisa.
				.onConflictDoNothing()
				.returning({ id: usuarios.id });
			if (!creado.length) throw new Error(USUARIO_USADO);
			return { contrasena };
		}),
	);

const idSchema = z.object({ id: z.uuid() });

// Que siempre quede al menos un administrador activo (la cuenta maestra cuenta).
async function quedaOtroAdmin(db: Database, id: string) {
	const [r] = await db
		.select({ n: sql<number>`count(*)::int` })
		.from(usuarios)
		.where(
			and(
				inArray(usuarios.rol, ["admin", "root"]),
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
			const { id, ...datos } = data;
			const [antes] = await db
				.select({ rol: usuarios.rol, estado: usuarios.estado })
				.from(usuarios)
				.where(eq(usuarios.id, id));
			if (!antes) throw new Error("Ese usuario ya no existe.");
			revisarMaestra(antes.rol, id, yo);
			// A la cuenta maestra no le cambian el rol ni el estado.
			const valores =
				antes.rol === "root"
					? { ...datos, rol: antes.rol, estado: antes.estado }
					: datos;
			const pierdeAdmin =
				valores.rol === "lector" || valores.estado !== "activo";
			if (id === yo.id && pierdeAdmin)
				throw new Error(
					"No puedes quitarte el rol de administrador ni bloquearte a ti mismo.",
				);
			if (
				pierdeAdmin &&
				antes.rol === "admin" &&
				antes.estado === "activo" &&
				!(await quedaOtroAdmin(db, id))
			)
				throw new Error("Tiene que quedar al menos un administrador activo.");
			await revisarDuplicados(db, valores, id);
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

// La cuenta maestra solo la toca ella misma.
function revisarMaestra(rol: Rol, id: string, yo: Usuario) {
	if (rol === "root" && id !== yo.id)
		throw new Error("La cuenta maestra solo se modifica entrando con ella.");
}

// Genera una contraseña nueva (se muestra una vez) y cierra sus sesiones.
export const resetearContrasena = createServerFn({ method: "POST" })
	.validator(idSchema)
	.handler(async ({ data }) =>
		conSesion("admin", async (db, yo) => {
			if (data.id === yo.id)
				throw new Error("Tu propia contraseña se cambia en Mi perfil.");
			const [antes] = await db
				.select({ rol: usuarios.rol })
				.from(usuarios)
				.where(eq(usuarios.id, data.id));
			if (!antes) throw new Error("Ese usuario ya no existe.");
			revisarMaestra(antes.rol, data.id, yo);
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
