// Cuenta y usuarios: lo que comparten el navegador y el servidor (roles,
// validaciones de los formularios y mensajes). Sin acceso a la base.

import { z } from "zod";

// root: la cuenta maestra (usuario "admin"), una sola, creada por script.
// Gestiona a todos y nadie más puede editarla. admin: ve todo, carga el Excel y
// gestiona lectores y administradores. lector: solo lee.
export const ROLES = ["root", "admin", "lector"] as const;
export type Rol = (typeof ROLES)[number];
// Los que se pueden asignar desde la pantalla Usuarios.
export const ROLES_ASIGNABLES = ["admin", "lector"] as const;

// root también puede todo lo de admin.
export const esAdmin = (rol: Rol) => rol === "admin" || rol === "root";
export const ESTADOS_USUARIO = ["activo", "bloqueado"] as const;
export type EstadoUsuario = (typeof ESTADOS_USUARIO)[number];

export const NOMBRE_ROL: Record<Rol, string> = {
	root: "Cuenta maestra",
	admin: "Administrador",
	lector: "Lector",
};

export type Usuario = {
	id: string;
	nombre: string;
	apellido: string;
	usuario: string | null;
	email: string | null;
	rol: Rol;
};

export const SIN_PERMISO =
	"Tu usuario es de lectura: esto lo puede hacer un administrador.";

export const emailSchema = z
	.string()
	.trim()
	.toLowerCase()
	.pipe(z.email("Escribe un correo válido."));

// Nombre de usuario ("apodo"): con él se entra. Sin "@", así el login sabe si
// le escribieron un usuario o un correo.
export const usuarioNombreSchema = z
	.string()
	.trim()
	.toLowerCase()
	.min(3, "El usuario debe tener al menos 3 caracteres.")
	.max(40, "El usuario es demasiado largo.")
	.regex(
		/^[a-z0-9][a-z0-9._-]*$/,
		"Usa letras sin tilde, números, punto, guion o guion bajo; por ejemplo nestor.castillo.",
	);

// Sugerencia de usuario a partir del nombre: "Néstor Castillo" → nestor.castillo.
export const sugerirUsuario = (nombre: string, apellido: string) =>
	[nombre, apellido]
		.map((t) =>
			(t.trim().split(/\s+/)[0] ?? "")
				.normalize("NFD")
				.replace(/[\u0300-\u036f]/g, "")
				.toLowerCase()
				.replace(/[^a-z0-9]/g, ""),
		)
		.filter(Boolean)
		.join(".");

// Entrar con el usuario o con el correo.
export const credencialesSchema = z.object({
	identificador: z
		.string()
		.trim()
		.toLowerCase()
		.min(1, "Escribe tu usuario o tu correo.")
		.max(200),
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
	usuario: usuarioNombreSchema,
	// Opcional: si lo tiene, también puede entrar con él.
	email: z
		.string()
		.nullable()
		.transform((v) => v?.trim() || null)
		.pipe(emailSchema.nullable()),
	rol: z.enum(ROLES_ASIGNABLES),
});
