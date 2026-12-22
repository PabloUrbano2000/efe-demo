// Crea un usuario desde la terminal. La contraseña se genera y se muestra una
// sola vez; se cambia después en Mi perfil. Para usar una contraseña dada,
// pásala en la variable CONTRASENA (no como argumento, así no queda en el
// historial de la terminal ni en la lista de procesos); en ese caso no se
// muestra. Para la cuenta maestra (usuario "admin") está db:root.
// Uso: npm run db:usuario -- <usuario> <nombre> <apellido> [admin|lector] [correo]
//   (contra un stage: npm run db:stage -- production db:usuario -- nestor.castillo Néstor Castillo admin)

import { config } from "dotenv";
import { Client } from "pg";
import { z } from "zod";
import { generarContrasena, hashContrasena } from "#/lib/contrasena";
import { usuarioNombreSchema } from "#/lib/cuenta";

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env.local o .env.");

const USO =
	"Uso: npm run db:usuario -- <usuario> <nombre> <apellido> [admin|lector] [correo]";

const args = z
	.tuple([
		usuarioNombreSchema,
		z.string().trim().min(1, "Falta el nombre."),
		z.string().trim().min(1, "Falta el apellido."),
		z.enum(["admin", "lector"]).default("lector"),
		z
			.string()
			.trim()
			.toLowerCase()
			.pipe(z.email("El correo no es válido."))
			.optional(),
	])
	.safeParse(process.argv.slice(2));
if (!args.success) {
	console.error(
		`${args.error.issues.map((i) => i.message).join("\n")}\n${USO}`,
	);
	process.exit(1);
}
const [usuario, nombre, apellido, rol, email = null] = args.data;

const dada = process.env.CONTRASENA;
if (dada !== undefined && dada.length < 8) {
	console.error(
		"La contraseña de CONTRASENA debe tener al menos 8 caracteres.",
	);
	process.exit(1);
}

const c = new Client({ connectionString: url });
await c.connect();
try {
	const contrasena = dada ?? generarContrasena();
	const { rowCount } = await c.query(
		`insert into usuarios (usuario, email, nombre, apellido, rol, contrasena_hash)
		 values ($1, $2, $3, $4, $5, $6) on conflict do nothing`,
		[usuario, email, nombre, apellido, rol, await hashContrasena(contrasena)],
	);
	if (!rowCount) {
		console.error(
			`Ya hay alguien con el usuario ${usuario}${email ? ` o el correo ${email}` : ""}. Para darle otra contraseña: npm run db:contrasena -- ${usuario}`,
		);
		process.exitCode = 1;
	} else {
		const quien = `${nombre} ${apellido} (${usuario}${email ? `, ${email}` : ""})`;
		console.log(
			dada
				? `Creado ${quien} como ${rol}, con la contraseña de CONTRASENA. Cámbiala en Mi perfil al entrar.`
				: `Creado ${quien} como ${rol}.\nContraseña (se muestra solo esta vez; cámbiala en Mi perfil):\n\n  ${contrasena}\n`,
		);
	}
} finally {
	await c.end();
}
