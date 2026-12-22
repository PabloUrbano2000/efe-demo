// Crea un usuario desde la terminal (sirve para el primer administrador, antes
// de que haya alguien que pueda entrar a la pantalla Usuarios). La contraseña
// se genera y se muestra una sola vez; se cambia después en Mi perfil. Para
// usar una contraseña dada, pásala en la variable CONTRASENA (no como
// argumento, así no queda en el historial de la terminal ni en la lista de
// procesos); en ese caso no se muestra.
// Uso: npm run db:usuario -- <correo> <nombre> <apellido> [admin|lector]
//   (contra un stage: npm run db:stage -- production db:usuario -- correo Nombre Apellido admin)

import { config } from "dotenv";
import { Client } from "pg";
import { z } from "zod";
import { generarContrasena, hashContrasena } from "#/lib/contrasena";

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env.local o .env.");

const args = z
	.tuple([
		z.string().trim().toLowerCase().pipe(z.email("El correo no es válido.")),
		z.string().trim().min(1, "Falta el nombre."),
		z.string().trim().min(1, "Falta el apellido."),
		z.enum(["admin", "lector"]).default("admin"),
	])
	.safeParse(process.argv.slice(2));
if (!args.success) {
	console.error(
		`${args.error.issues.map((i) => i.message).join("\n")}\nUso: npm run db:usuario -- <correo> <nombre> <apellido> [admin|lector]`,
	);
	process.exit(1);
}
const [email, nombre, apellido, rol] = args.data;

const c = new Client({ connectionString: url });
await c.connect();
try {
	const dada = process.env.CONTRASENA;
	if (dada !== undefined && dada.length < 8) {
		console.error(
			"La contraseña de CONTRASENA debe tener al menos 8 caracteres.",
		);
		process.exit(1);
	}
	const contrasena = dada ?? generarContrasena();
	const { rowCount } = await c.query(
		`insert into usuarios (email, nombre, apellido, rol, contrasena_hash)
		 values ($1, $2, $3, $4, $5) on conflict (email) do nothing`,
		[email, nombre, apellido, rol, await hashContrasena(contrasena)],
	);
	if (!rowCount) {
		console.error(
			`Ya existe un usuario con el correo ${email}. Para darle otra contraseña, usa "Resetear contraseña" en la pantalla Usuarios.`,
		);
		process.exitCode = 1;
	} else {
		console.log(
			dada
				? `Creado ${nombre} ${apellido} <${email}> como ${rol}, con la contraseña de CONTRASENA. Cámbiala en Mi perfil al entrar.`
				: `Creado ${nombre} ${apellido} <${email}> como ${rol}.\nContraseña (se muestra solo esta vez; cámbiala en Mi perfil):\n\n  ${contrasena}\n`,
		);
	}
} finally {
	await c.end();
}
