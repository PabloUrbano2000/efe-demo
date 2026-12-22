// Contraseñas y tokens con Web Crypto (nativo en Workers y en Node). No se usa
// bcrypt en JavaScript: en el plan gratuito de Workers una petición tiene unos
// 10 ms de CPU y bcryptjs tarda cientos. PBKDF2 corre en código nativo; Workers
// acepta como máximo 100.000 iteraciones.
// Formato guardado: "pbkdf2-sha256$<iteraciones>$<sal base64url>$<hash base64url>",
// así se pueden subir las iteraciones más adelante sin invalidar las anteriores.

const ITERACIONES = 100_000;
const BYTES_SAL = 16;
const BYTES_HASH = 32;

const b64 = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, "-")
		.replace(/\//g, "_")
		.replace(/=+$/, "");
const deB64 = (t: string) =>
	Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
		c.charCodeAt(0),
	);

async function derivar(
	contrasena: string,
	sal: Uint8Array<ArrayBuffer>,
	iteraciones: number,
) {
	const clave = await crypto.subtle.importKey(
		"raw",
		new TextEncoder().encode(contrasena),
		"PBKDF2",
		false,
		["deriveBits"],
	);
	const bits = await crypto.subtle.deriveBits(
		{ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteraciones },
		clave,
		BYTES_HASH * 8,
	);
	return new Uint8Array(bits);
}

export async function hashContrasena(contrasena: string) {
	const sal = crypto.getRandomValues(new Uint8Array(BYTES_SAL));
	const hash = await derivar(contrasena, sal, ITERACIONES);
	return `pbkdf2-sha256$${ITERACIONES}$${b64(sal)}$${b64(hash)}`;
}

export async function verificarContrasena(
	contrasena: string,
	guardado: string,
) {
	const [tipo, iter, sal, hash] = guardado.split("$");
	const n = Number(iter);
	if (tipo !== "pbkdf2-sha256" || !Number.isInteger(n) || !sal || !hash)
		return false;
	try {
		const esperado = deB64(hash);
		const calculado = await derivar(contrasena, deB64(sal), n);
		// Comparación en tiempo constante.
		let dif = esperado.length ^ calculado.length;
		for (let i = 0; i < esperado.length; i++)
			dif |= esperado[i] ^ (calculado[i] ?? 0);
		return dif === 0;
	} catch {
		return false;
	}
}

// Token de sesión: 32 bytes aleatorios. En la base se guarda solo su SHA-256.
export const nuevoToken = () => b64(crypto.getRandomValues(new Uint8Array(32)));

export async function hashToken(token: string) {
	const d = await crypto.subtle.digest(
		"SHA-256",
		new TextEncoder().encode(token),
	);
	return b64(new Uint8Array(d));
}

// Contraseña generada al crear un usuario o resetear la suya: 14 caracteres
// sin los que se confunden (0/O, 1/l/I), para dictarla o copiarla sin errores.
const ALFABETO = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function generarContrasena(largo = 14): string {
	const r = crypto.getRandomValues(new Uint8Array(largo * 2));
	let t = "";
	// Descarta los bytes que sesgarían la distribución.
	const limite = 256 - (256 % ALFABETO.length);
	for (const b of r) {
		if (b >= limite) continue;
		t += ALFABETO[b % ALFABETO.length];
		if (t.length === largo) return t;
	}
	return t + generarContrasena(largo - t.length);
}
