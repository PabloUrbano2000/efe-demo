// Crea la cuenta maestra: usuario "admin", rol root, sin correo. Puede todo,
// gestiona a todos los usuarios y nadie más la puede modificar. Hay una sola:
// si ya existe, no hace nada. La contraseña se genera al azar y se muestra una
// sola vez; si se pierde, se asigna otra con db:contrasena.
// Uso: npm run db:root
//   (contra un stage: npm run db:stage -- production db:root)

import { config } from "dotenv";
import { Client } from "pg";
import { generarContrasena, hashContrasena } from "#/lib/contrasena";

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env.local o .env.");

const USUARIO = "admin";

const c = new Client({ connectionString: url });
await c.connect();
try {
	const { rows } = await c.query<{ usuario: string | null; rol: string }>(
		"select usuario, rol::text from usuarios where rol = 'root' or usuario = $1",
		[USUARIO],
	);
	const existente = rows[0];
	if (existente) {
		console.error(
			existente.rol === "root"
				? `La cuenta maestra ya existe (usuario ${existente.usuario ?? "sin usuario"}). Si perdiste su contraseña: npm run db:contrasena -- ${existente.usuario ?? "<usuario>"}`
				: `Ya hay una cuenta con el usuario ${USUARIO} que no es la maestra; cámbiale el usuario en la pantalla Usuarios y vuelve a correr este script.`,
		);
		process.exitCode = 1;
	} else {
		const contrasena = generarContrasena(20);
		await c.query(
			`insert into usuarios (usuario, nombre, apellido, rol, contrasena_hash)
			 values ($1, 'Cuenta', 'maestra', 'root', $2)`,
			[USUARIO, await hashContrasena(contrasena)],
		);
		console.log(
			`Creada la cuenta maestra: usuario ${USUARIO}.\nContraseña (se muestra solo esta vez; guárdala en un gestor de contraseñas):\n\n  ${contrasena}\n`,
		);
	}
} finally {
	await c.end();
}
