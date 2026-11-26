import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import {
	CircleAlert,
	CircleCheck,
	Download,
	FileUp,
	LoaderCircle,
} from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Encabezado } from "#/components/ticketera/Encabezado";
import { PuntoEstado } from "#/components/ticketera/PuntoEstado";
import { Input } from "#/components/ui/input";
import {
	COLUMNAS,
	EJEMPLO,
	type FrenteCarga,
	MAX_CARACTERES,
	plantillaCsv,
	type ResultadoCarga,
} from "#/lib/carga";
import { guardarAutor, useFirma } from "#/lib/firma";
import { plural } from "#/lib/periodos";
import { ETIQUETA_ESTADO, ETIQUETA_ETAPA, formatearFecha } from "#/lib/tickets";
import { cn } from "#/lib/utils";
import { cargarCsv } from "#/server/carga";

export const Route = createFileRoute("/cargar")({
	head: () => ({
		meta: [{ title: "Cargar solicitudes | Ticketera EFE" }],
	}),
	component: PaginaCarga,
});

const claseTabla =
	"w-full border-collapse text-sm [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2.5";
const claseMarco =
	"overflow-x-auto rounded-lg border border-efe-linea bg-white";
const claseCampo =
	"h-11 rounded-md border-efe-linea bg-white text-base text-efe-marino shadow-none placeholder:text-efe-gris md:text-sm";

// Cuántas solicitudes nuevas se listan antes de resumir el resto.
const TOPE_LISTA = 200;

function descargarPlantilla() {
	const url = URL.createObjectURL(
		new Blob([plantillaCsv()], { type: "text/csv;charset=utf-8" }),
	);
	const enlace = document.createElement("a");
	enlace.href = url;
	enlace.download = "plantilla-carga-solicitudes.csv";
	enlace.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Excel guarda "CSV UTF-8" o, en la opción clásica, Windows-1252: se prueban ambos.
async function leerArchivo(archivo: File) {
	const bytes = await archivo.arrayBuffer();
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder("windows-1252").decode(bytes);
	}
}

function mensajeDe(error: unknown) {
	if (error instanceof Error && error.message) return error.message;
	return "El servidor devolvió un error inesperado. Inténtalo de nuevo.";
}

function etiquetaFrente(fr: FrenteCarga) {
	if (fr.estado === "en-curso" && fr.etapa) return ETIQUETA_ETAPA[fr.etapa];
	return ETIQUETA_ESTADO[fr.estado];
}

function PaginaCarga() {
	const router = useRouter();
	const [autor, setAutor] = useFirma();
	const [errorAutor, setErrorAutor] = useState(false);
	const [archivo, setArchivo] = useState<{ nombre: string; texto: string }>();
	const [resultado, setResultado] = useState<ResultadoCarga>();
	const [ocupado, setOcupado] = useState<"revisando" | "registrando" | null>(
		null,
	);
	const inputArchivo = useRef<HTMLInputElement>(null);
	const inputAutor = useRef<HTMLInputElement>(null);
	const idAutor = useId();
	const idArchivo = useId();

	const revisar = async (seleccionado: File) => {
		setResultado(undefined);
		setOcupado("revisando");
		try {
			const texto = await leerArchivo(seleccionado);
			if (texto.length > MAX_CARACTERES)
				throw new Error(
					"El archivo es demasiado grande. Divídelo en partes más pequeñas.",
				);
			setArchivo({ nombre: seleccionado.name, texto });
			setResultado(
				await cargarCsv({ data: { texto, autor, registrar: false } }),
			);
		} catch (error) {
			setArchivo(undefined);
			toast.error("No se pudo revisar el archivo", {
				description: mensajeDe(error),
				duration: 12000,
			});
		} finally {
			setOcupado(null);
			// Permite volver a elegir el mismo archivo después de corregirlo.
			if (inputArchivo.current) inputArchivo.current.value = "";
		}
	};

	const registrar = async () => {
		if (!archivo) return;
		if (autor.trim().length < 2) {
			setErrorAutor(true);
			inputAutor.current?.focus();
			return;
		}
		setOcupado("registrando");
		try {
			const r = await cargarCsv({
				data: { texto: archivo.texto, autor: autor.trim(), registrar: true },
			});
			guardarAutor(autor.trim());
			setResultado(r);
			if (r.registradas) {
				toast.success(
					`${plural(r.registradas, "solicitud registrada", "solicitudes registradas")}`,
				);
				setArchivo(undefined);
				await router.invalidate();
			}
		} catch (error) {
			toast.error("No se registró la carga", {
				description: mensajeDe(error),
				duration: 12000,
			});
		} finally {
			setOcupado(null);
		}
	};

	return (
		<div className="min-h-dvh">
			<header className="bg-efe-marino text-white">
				<div className="mx-auto max-w-6xl px-4 pt-5 pb-7 sm:px-6 lg:pt-7 lg:pb-9">
					<Encabezado />
					<h1 className="mt-7 text-2xl leading-tight font-semibold sm:text-3xl lg:mt-9 lg:text-4xl">
						Cargar solicitudes desde CSV
					</h1>
					<p className="mt-2 max-w-[64ch] text-white/80">
						Registra varias solicitudes a la vez con el formato del Excel de
						seguimiento, más la columna Etapa. Solo crea solicitudes nuevas: las
						que ya existen (mismo código y nombre) se omiten sin cambios.
					</p>
				</div>
			</header>

			<main
				id="contenido"
				tabIndex={-1}
				className="mx-auto max-w-6xl space-y-10 px-4 pt-6 pb-16 outline-none sm:px-6"
			>
				<section aria-labelledby="t-plantilla">
					<div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
						<div>
							<h2
								id="t-plantilla"
								className="text-lg font-semibold text-efe-marino"
							>
								1. Prepara el archivo
							</h2>
							<p className="mt-1 max-w-[70ch] text-sm text-efe-tinta-suave">
								Una fila por área, como en el Excel. Guárdalo como «CSV UTF-8
								(delimitado por comas)». Así se ve la plantilla:
							</p>
						</div>
						<button
							type="button"
							onClick={descargarPlantilla}
							className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 self-start rounded-full border border-efe-azul pr-4 pl-3.5 text-sm font-semibold text-efe-azul hover:bg-efe-azul-claro hover:text-efe-azul-hondo sm:self-auto"
						>
							<Download aria-hidden className="size-4" />
							Descargar plantilla
						</button>
					</div>

					<div className={claseMarco}>
						<table
							className={cn(
								claseTabla,
								"min-w-[60rem] text-xs [&_td]:px-2.5 [&_th]:px-2.5",
							)}
						>
							<caption className="sr-only">
								Ejemplo de plantilla de carga, con una fila por área
							</caption>
							<thead>
								<tr className="border-b border-efe-linea bg-efe-niebla text-left text-xs text-efe-tinta-suave">
									{COLUMNAS.map((c) => (
										<th
											key={c.nombre}
											scope="col"
											className={cn(
												"font-medium whitespace-nowrap",
												c.nombre === "Etapa" &&
													"bg-efe-azul-claro text-efe-marino",
											)}
										>
											{c.nombre}
										</th>
									))}
								</tr>
							</thead>
							<tbody className="divide-y divide-efe-linea align-top text-efe-marino">
								{EJEMPLO.map((fila, i) => (
									// biome-ignore lint/suspicious/noArrayIndexKey: ejemplo fijo
									<tr key={i}>
										{fila.map((valor, j) => (
											<td
												key={COLUMNAS[j].nombre}
												className={cn(
													j === 4
														? "min-w-44"
														: j === 8
															? "min-w-32"
															: "whitespace-nowrap",
													COLUMNAS[j].nombre === "Etapa" &&
														"bg-efe-azul-claro/50 font-medium",
												)}
											>
												{valor || <span className="text-efe-gris">vacío</span>}
											</td>
										))}
									</tr>
								))}
							</tbody>
						</table>
					</div>

					<details className="group mt-4 rounded-lg border border-efe-linea bg-white">
						<summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-efe-marino">
							Qué va en cada columna
						</summary>
						<dl className="divide-y divide-efe-linea border-t border-efe-linea text-sm">
							{COLUMNAS.map((c) => (
								<div
									key={c.nombre}
									className="grid gap-1 px-4 py-2.5 sm:grid-cols-[13rem_1fr] sm:gap-4"
								>
									<dt className="font-medium text-efe-marino">
										{c.nombre}
										{c.obligatoria && (
											<span className="ml-1.5 text-xs font-normal text-efe-tinta-suave">
												obligatoria
											</span>
										)}
									</dt>
									<dd className="text-efe-tinta-suave">{c.ayuda}</dd>
								</div>
							))}
						</dl>
					</details>
				</section>

				<section aria-labelledby="t-subir" className="max-w-3xl">
					<h2
						id="t-subir"
						className="mb-1 text-lg font-semibold text-efe-marino"
					>
						2. Súbelo y revisa
					</h2>
					<p className="mb-4 text-sm text-efe-tinta-suave">
						Primero se revisa el archivo sin guardar nada. Si todo está bien,
						confirmas el registro.
					</p>
					<div className="grid gap-4 sm:grid-cols-2">
						<div>
							<label
								htmlFor={idAutor}
								className="mb-1.5 block text-sm font-medium text-efe-marino"
							>
								Firmas como
							</label>
							<Input
								ref={inputAutor}
								id={idAutor}
								value={autor}
								onChange={(e) => {
									setAutor(e.target.value);
									if (e.target.value.trim().length >= 2) setErrorAutor(false);
								}}
								placeholder="Tu nombre, p. ej. Rosa H."
								autoComplete="name"
								aria-invalid={errorAutor}
								aria-describedby={`${idAutor}-ayuda`}
								className={claseCampo}
							/>
							<p
								id={`${idAutor}-ayuda`}
								className={cn(
									"mt-1.5 text-sm",
									errorAutor ? "text-destructive" : "text-efe-tinta-suave",
								)}
							>
								{errorAutor
									? "Escribe tu nombre para firmar la carga."
									: "Queda en la bitácora de cada área cargada."}
							</p>
						</div>
						<div>
							<span className="mb-1.5 block text-sm font-medium text-efe-marino">
								Archivo
							</span>
							<label
								htmlFor={idArchivo}
								className={cn(
									"flex h-11 cursor-pointer items-center gap-2 rounded-md border border-dashed border-efe-gris bg-white px-3 text-sm text-efe-marino hover:border-efe-azul has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-efe-azul",
									ocupado && "cursor-wait opacity-70",
								)}
							>
								{ocupado === "revisando" ? (
									<LoaderCircle
										aria-hidden
										className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
									/>
								) : (
									<FileUp aria-hidden className="size-4 shrink-0" />
								)}
								<span className="truncate">
									{ocupado === "revisando"
										? "Revisando…"
										: (archivo?.nombre ?? "Elegir archivo .csv")}
								</span>
								<input
									ref={inputArchivo}
									id={idArchivo}
									type="file"
									accept=".csv,text/csv"
									disabled={ocupado !== null}
									onChange={(e) => {
										const f = e.target.files?.[0];
										if (f) revisar(f);
									}}
									className="sr-only"
								/>
							</label>
						</div>
					</div>
				</section>

				{resultado && (
					<Resultado
						resultado={resultado}
						puedeRegistrar={Boolean(archivo)}
						registrando={ocupado === "registrando"}
						onRegistrar={registrar}
					/>
				)}
			</main>
		</div>
	);
}

function Resultado({
	resultado: r,
	puedeRegistrar,
	registrando,
	onRegistrar,
}: {
	resultado: ResultadoCarga;
	puedeRegistrar: boolean;
	registrando: boolean;
	onRegistrar: () => void;
}) {
	if (r.registradas)
		return (
			<section
				aria-live="polite"
				className="max-w-3xl rounded-lg border border-efe-linea bg-white p-5"
			>
				<p className="flex items-center gap-2 text-lg font-semibold text-efe-marino">
					<CircleCheck aria-hidden className="size-5 text-efe-azul" />
					{plural(
						r.registradas,
						"solicitud registrada",
						"solicitudes registradas",
					)}
				</p>
				{r.existentes.length > 0 && (
					<p className="mt-1 text-sm text-efe-tinta-suave">
						{plural(
							r.existentes.length,
							"ya existía y se omitió",
							"ya existían y se omitieron",
						)}
						.
					</p>
				)}
				<Link
					to="/"
					className="mt-4 inline-flex h-10 items-center rounded-full bg-efe-azul px-5 text-sm font-semibold text-white hover:bg-efe-azul-hondo"
				>
					Ver la lista de requerimientos
				</Link>
			</section>
		);

	const hayErrores = r.errores.length > 0;
	return (
		<section
			aria-labelledby="t-revision"
			aria-live="polite"
			className="space-y-6"
		>
			<div>
				<h2
					id="t-revision"
					className="mb-3 text-lg font-semibold text-efe-marino"
				>
					3. Revisión
				</h2>
				<ul className="flex flex-wrap gap-2 text-sm">
					<Cifra n={r.filas} texto={["fila", "filas"]} />
					<Cifra
						n={r.nuevas.length}
						texto={["solicitud nueva", "solicitudes nuevas"]}
						destacada
					/>
					<Cifra
						n={r.existentes.length}
						texto={["ya existe, se omite", "ya existen, se omiten"]}
					/>
					<Cifra
						n={r.errores.length}
						texto={["fila con error", "filas con error"]}
						error={hayErrores}
					/>
				</ul>
			</div>

			{hayErrores && (
				<div>
					<p className="mb-2 flex items-start gap-2 text-sm font-medium text-destructive">
						<CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
						Corrige estas filas en el archivo y vuelve a subirlo. No se registra
						nada mientras haya errores.
					</p>
					<div className={claseMarco}>
						<table className={claseTabla}>
							<caption className="sr-only">Filas con error</caption>
							<thead>
								<tr className="border-b border-efe-linea text-left text-xs text-efe-tinta-suave">
									<th scope="col" className="w-16 font-medium">
										Fila
									</th>
									<th scope="col" className="font-medium">
										Problema
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-efe-linea align-top">
								{r.errores.map((e) => (
									<tr key={`${e.fila}-${e.mensaje}`}>
										<td className="cifras font-semibold text-efe-marino">
											{e.fila}
										</td>
										<td className="text-efe-marino">{e.mensaje}</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				</div>
			)}

			{r.nuevas.length > 0 && (
				<div>
					<h3 className="mb-2 text-base font-semibold text-efe-marino">
						Se registrarán
					</h3>
					<div className={claseMarco}>
						<table className={cn(claseTabla, "min-w-[48rem]")}>
							<caption className="sr-only">
								Solicitudes nuevas que se registrarán
							</caption>
							<thead>
								<tr className="border-b border-efe-linea text-left text-xs text-efe-tinta-suave">
									<th scope="col" className="font-medium">
										Código
									</th>
									<th scope="col" className="font-medium">
										Requerimiento
									</th>
									<th scope="col" className="font-medium">
										Ingreso
									</th>
									<th scope="col" className="font-medium">
										Solicitante
									</th>
									<th scope="col" className="font-medium">
										Áreas y etapa
									</th>
								</tr>
							</thead>
							<tbody className="divide-y divide-efe-linea align-top">
								{r.nuevas.slice(0, TOPE_LISTA).map((s) => (
									<tr key={`${s.codigo}|${s.nombre}`}>
										<td className="cifras font-semibold text-efe-azul">
											{s.codigo}
										</td>
										<td className="text-efe-marino">
											{s.nombre}
											{s.proyecto && (
												<span className="block text-xs text-efe-tinta-suave">
													{s.proyecto}
												</span>
											)}
										</td>
										<td className="cifras whitespace-nowrap text-efe-marino">
											{formatearFecha(s.fechaIngreso)}
										</td>
										<td className="whitespace-nowrap text-efe-marino">
											{s.usuario}
										</td>
										<td>
											{s.frentes.length === 0 ? (
												<span className="text-efe-tinta-suave italic">
													Sin área asignada
												</span>
											) : (
												<ul className="space-y-1">
													{s.frentes.map((fr) => (
														<li
															key={fr.area}
															className="flex items-center gap-1.5 whitespace-nowrap text-efe-marino"
														>
															<PuntoEstado
																estado={fr.estado}
																className="size-2"
															/>
															<span className="font-medium">{fr.area}</span>
															<span className="text-efe-tinta-suave">
																{etiquetaFrente(fr)}
															</span>
														</li>
													))}
												</ul>
											)}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
					{r.nuevas.length > TOPE_LISTA && (
						<p className="mt-2 text-sm text-efe-tinta-suave">
							Se muestran las primeras {TOPE_LISTA} de{" "}
							{r.nuevas.length.toLocaleString("es-PE")}.
						</p>
					)}
				</div>
			)}

			{r.existentes.length > 0 && (
				<details className="rounded-lg border border-efe-linea bg-white">
					<summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-efe-marino">
						Ya existen y se omiten ({r.existentes.length})
					</summary>
					<ul className="divide-y divide-efe-linea border-t border-efe-linea text-sm">
						{r.existentes.map((e) => (
							<li key={`${e.codigo}|${e.nombre}`} className="px-4 py-2">
								<span className="cifras mr-2 text-efe-tinta-suave">
									Fila {e.fila}
								</span>
								<span className="cifras font-semibold text-efe-azul">
									{e.codigo}
								</span>{" "}
								<span className="text-efe-marino">{e.nombre}</span>
							</li>
						))}
					</ul>
				</details>
			)}

			{r.nuevas.length > 0 && (
				<div className="flex flex-wrap items-center gap-3 border-t border-efe-linea pt-5">
					<button
						type="button"
						onClick={onRegistrar}
						disabled={hayErrores || !puedeRegistrar || registrando}
						className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-efe-azul px-6 text-sm font-semibold text-white hover:bg-efe-azul-hondo disabled:cursor-not-allowed disabled:opacity-50"
					>
						{registrando && (
							<LoaderCircle
								aria-hidden
								className="size-4 animate-spin motion-reduce:animate-none"
							/>
						)}
						{registrando
							? "Registrando…"
							: `Registrar ${plural(r.nuevas.length, "solicitud", "solicitudes")}`}
					</button>
					{hayErrores && (
						<span className="text-sm text-efe-tinta-suave">
							Disponible cuando el archivo no tenga errores.
						</span>
					)}
				</div>
			)}
		</section>
	);
}

function Cifra({
	n,
	texto,
	destacada,
	error,
}: {
	n: number;
	texto: [string, string];
	destacada?: boolean;
	error?: boolean;
}) {
	return (
		<li
			className={cn(
				"rounded-full border px-3.5 py-1.5",
				error
					? "border-destructive/40 bg-destructive/5 text-destructive"
					: destacada
						? "border-efe-azul bg-efe-azul-claro text-efe-marino"
						: "border-efe-linea bg-white text-efe-marino",
			)}
		>
			<span className="cifras font-semibold">{plural(n, ...texto)}</span>
		</li>
	);
}
