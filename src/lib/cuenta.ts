// Cuenta y usuarios: lo que comparten el navegador y el servidor (roles,
// validaciones de los formularios y mensajes). Sin acceso a la base.

import { z } from "zod";

export const ROLES = ["admin", "lector"] as const;
export type Rol = (typeof ROLES)[number];
export const ESTADOS_USUARIO = ["activo", "bloqueado"] as const;
export type EstadoUsuario = (typeof ESTADOS_USUARIO)[number];

export const NOMBRE_ROL: Record<Rol, string> = {
	admin: "Administrador",
	lector: "Lector",
};

export type Usuario = {
	id: string;
	nombre: string;
	apellido: string;
	email: string;
	rol: Rol;
};

export const SIN_PERMISO =
	"Tu usuario es de lectura: esto lo puede hacer un administrador.";

export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.pipe(z.email("Escribe un correo válido."));

export const credencialesSchema = z.object({
	email: emailSchema,
	contrasena: z.string().min(1, "Escribe tu contraseña.").max(200),
});

export const cambioSchema = z
	.object({
		actual: z.string().min(1, "Escribe tu contraseña actual.").max(200),
		nueva: z
			.string()
			.min(10, "La contraseña nueva debe tener al menos 10 caracteres.")
			.max(200, "La contraseña nueva es demasiado larga."),
		repetir: z.string(),
	})
	.refine((d) => d.nueva === d.repetir, {
		path: ["repetir"],
		message: "Las dos contraseñas nuevas no coinciden.",
	})
	.refine((d) => d.nueva !== d.actual, {
		path: ["nueva"],
		message: "La contraseña nueva debe ser distinta de la actual.",
	});

const nombre = (que: string) =>
	z
		.string()
		.trim()
		.min(1, `Escribe el ${que}.`)
		.max(60, `El ${que} es demasiado largo.`);

export const usuarioSchema = z.object({
	nombre: nombre("nombre"),
	apellido: nombre("apellido"),
	email: emailSchema,
	rol: z.enum(ROLES),
});
