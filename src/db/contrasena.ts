// Asigna una contraseña a un usuario que ya existe (como `password:hash` de
// ALSI, pero la guarda directo en la base en vez de mostrar el hash para
// pegarlo). La pide dos veces sin mostrarla y cierra las sesiones abiertas de
// ese usuario. Sin terminal interactiva, se toma de la variable CONTRASENA.
// Uso: npm run db:contrasena -- <usuario o correo>
//   (contra un stage: npm run db:stage -- production db:contrasena -- admin)

import { config } from "dotenv";
import { Client } from "pg";
import { hashContrasena } from "#/lib/contrasena";

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL;
if (!url) throw new Error("Falta DATABASE_URL en .env.local o .env.");

const MINIMO = 8;

// Usuario (nestor.castillo) o correo, como en el login.
const quien = process.argv[2]?.trim().toLowerCase();
if (!quien) {
	console.error("Uso: npm run db:contrasena -- <usuario o correo>");
	process.exit(1);
}

// Lee una línea sin mostrar lo que se escribe (Ctrl+C cancela).
function leerOculto(etiqueta: string) {
	return new Promise<string>((resolve, reject) => {
		let texto = "";
		// Sin eco antes de mostrar la pregunta, para que nada de lo que se
		// escriba alcance a verse.
		process.stdin.setRawMode(true);
		process.stdin.setEncoding("utf8");
		process.stdin.resume();
		process.stdout.write(etiqueta);
		const fin = () => {
			process.stdin.setRawMode(false);
			process.stdin.pause();
			process.stdin.off("data", alEscribir);
		};
		const alEscribir = (trozo: string) => {
			for (const c of trozo) {
				if (c === "\u0003") {
					fin();
					process.stdout.write("\n");
					reject(new Error("Cancelado: no se cambió nada."));
					return;
				}
				if (c === "\r" || c === "\n") {
					fin();
					process.stdout.write("\n");
					resolve(texto);
					return;
				}
				if (c === "\u007f" || c === "\b") texto = texto.slice(0, -1);
				else texto += c;
			}
		};
		process.stdin.on("data", alEscribir);
	});
}

async function pedirContrasena() {
	if (process.env.CONTRASENA !== undefined) return process.env.CONTRASENA;
	if (!process.stdin.isTTY) {
		console.error(
			"No hay una terminal para escribir la contraseña: pásala en la variable CONTRASENA.",
		);
		process.exit(1);
	}
	const una = await leerOculto("Contraseña nueva: ");
	const otra = await leerOculto("Repítela: ");
	if (una !== otra) {
		console.error("Las dos contraseñas no coinciden: no se cambió nada.");
		process.exit(1);
	}
	return una;
}

const c = new Client({ connectionString: url });
await c.connect();
try {
	const { rows } = await c.query<{ id: string; estado: string }>(
		`select id, estado from usuarios where ${quien.includes("@") ? "email" : "usuario"} = $1`,
		[quien],
	);
	const u = rows[0];
	if (!u) {
		console.error(
			`No hay nadie con el ${quien.includes("@") ? "correo" : "usuario"} ${quien}. Para crearlo: npm run db:usuario -- <usuario> <Nombre> <Apellido> [admin|lector] [correo]`,
		);
		process.exitCode = 1;
	} else {
		const contrasena = await pedirContrasena().catch((e: Error) => {
			console.error(e.message);
			process.exit(1);
		});
		if (contrasena.length < MINIMO) {
			console.error(
				`La contraseña debe tener al menos ${MINIMO} caracteres: no se cambió nada.`,
			);
			process.exit(1);
		}
		await c.query("begin");
		await c.query(
			"update usuarios set contrasena_hash = $1, actualizado_en = now() where id = $2",
			[await hashContrasena(contrasena), u.id],
		);
		const { rowCount } = await c.query(
			"delete from sesiones where usuario_id = $1",
			[u.id],
		);
		await c.query("commit");
		console.log(
			`Contraseña de ${quien} cambiada. Se cerraron ${rowCount ?? 0} sesiones abiertas.${u.estado === "bloqueado" ? " Ojo: el usuario está bloqueado; actívalo en Usuarios para que pueda entrar." : ""}`,
		);
	}
} finally {
	await c.end();
}
