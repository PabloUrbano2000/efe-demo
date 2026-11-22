import { useRouter } from "@tanstack/react-router";
import {
	CalendarClock,
	CalendarPlus,
	Check,
	LoaderCircle,
	X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Input } from "#/components/ui/input";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetTitle,
} from "#/components/ui/sheet";
import { Textarea } from "#/components/ui/textarea";
import {
	type AccionFrente,
	type Destino,
	destinoActual,
	ETAPAS,
	ETIQUETA_ETAPA,
	type Frente,
	formatearFecha,
	hoyEnLima,
	type Ticket,
} from "#/lib/tickets";
import { cn } from "#/lib/utils";
import { gestionarFrente } from "#/server/tickets";
import { PuntoEstado } from "./PuntoEstado";

const claseCampo =
	"h-11 rounded-md border-efe-linea bg-white text-base text-efe-marino shadow-none placeholder:text-efe-gris md:text-sm";
const claseTexto = cn(claseCampo, "h-auto min-h-20 resize-none py-2.5");
const botonPrimario =
	"inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-efe-azul px-5 text-sm font-semibold text-white hover:bg-efe-azul-hondo disabled:cursor-wait disabled:opacity-70";
const botonSecundario =
	"inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-efe-linea px-4 text-sm font-semibold text-efe-marino hover:border-efe-gris";

const CLAVE_AUTOR = "ticketera:autor";

function leerAutor() {
	try {
		return localStorage.getItem(CLAVE_AUTOR) ?? "";
	} catch {
		return "";
	}
}

function guardarAutor(valor: string) {
	try {
		localStorage.setItem(CLAVE_AUTOR, valor);
	} catch {
		// Sin almacenamiento (modo privado): se pide el nombre en cada visita.
	}
}

function mensajeDe(error: unknown) {
	if (error instanceof Error && error.message) return error.message;
	return "El servidor devolvió un error inesperado. Inténtalo de nuevo.";
}

export function GestionarFrente({
	ticket,
	area,
	abierto,
	onCambiarArea,
	onCerrar,
}: {
	ticket: Ticket | null;
	area: string | undefined;
	abierto: boolean;
	onCambiarArea: (area: string) => void;
	onCerrar: () => void;
}) {
	const frente =
		ticket?.frentes.find((fr) => fr.area === area) ?? ticket?.frentes[0];

	return (
		<Sheet open={abierto} onOpenChange={(v) => !v && onCerrar()}>
			<SheetContent
				side="right"
				showCloseButton={false}
				className="w-full gap-0 border-l-0 bg-white sm:max-w-lg"
			>
				{ticket && frente ? (
					<>
						<div className="bg-efe-marino px-5 pt-5 pb-4 text-white">
							<div className="flex items-start justify-between gap-4">
								<div className="min-w-0">
									<p className="cifras text-sm text-white/70">
										Solicitud {ticket.codigo}
									</p>
									<SheetTitle className="mt-0.5 line-clamp-3 text-lg leading-snug font-semibold text-white">
										{ticket.nombre}
									</SheetTitle>
								</div>
								<SheetClose className="-mt-1 -mr-2 grid size-10 shrink-0 cursor-pointer place-items-center rounded-md text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-white">
									<X aria-hidden className="size-5" />
									<span className="sr-only">Cerrar</span>
								</SheetClose>
							</div>
							<SheetDescription className="sr-only">
								Avance del área {frente.area}: etapa, pases a producción y
								bitácora.
							</SheetDescription>
							<nav aria-label="Áreas de la solicitud" className="mt-4">
								<ul className="flex flex-wrap gap-2">
									{ticket.frentes.map((fr) => {
										const activa = fr.area === frente.area;
										return (
											<li key={fr.area}>
												<button
													type="button"
													aria-current={activa ? "page" : undefined}
													onClick={() => onCambiarArea(fr.area)}
													className={cn(
														"inline-flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-sm font-medium focus-visible:outline-white",
														activa
															? "bg-white text-efe-marino"
															: "border border-white/25 text-white/85 hover:border-white/60",
													)}
												>
													<PuntoEstado estado={fr.estado} className="size-2" />
													{fr.area}
												</button>
											</li>
										);
									})}
								</ul>
							</nav>
						</div>
						{/* La clave reinicia los formularios al cambiar de solicitud o de área. */}
						<Cuerpo
							key={`${ticket.id}/${frente.area}`}
							ticket={ticket}
							frente={frente}
						/>
					</>
				) : (
					<div className="flex flex-1 flex-col items-start gap-4 p-6">
						<SheetTitle className="text-lg font-semibold text-efe-marino">
							No encontramos esa solicitud
						</SheetTitle>
						<SheetDescription className="text-sm text-efe-tinta-suave">
							El enlace puede ser de una solicitud que ya no existe. Búscala por
							su código en la lista.
						</SheetDescription>
						<SheetClose className={botonSecundario}>
							Volver a la lista
						</SheetClose>
					</div>
				)}
			</SheetContent>
		</Sheet>
	);
}

type Ejecutar = (
	clave: string,
	accion: AccionFrente["accion"],
	alTerminar?: () => void,
) => void;

function Cuerpo({ ticket, frente }: { ticket: Ticket; frente: Frente }) {
	const router = useRouter();
	const [autor, setAutor] = useState("");
	const [errorAutor, setErrorAutor] = useState(false);
	const [pendiente, setPendiente] = useState<string | null>(null);
	const inputAutor = useRef<HTMLInputElement>(null);
	const idAutor = useId();

	// Se lee después de montar para no desalinear el HTML del servidor.
	useEffect(() => setAutor(leerAutor()), []);

	const ejecutar: Ejecutar = async (clave, accion, alTerminar) => {
		if (autor.trim().length < 2) {
			setErrorAutor(true);
			inputAutor.current?.focus();
			return;
		}
		setPendiente(clave);
		try {
			const { mensaje } = await gestionarFrente({
				data: { id: ticket.id, area: frente.area, autor, accion },
			});
			guardarAutor(autor.trim());
			toast.success(mensaje);
			alTerminar?.();
			await router.invalidate();
		} catch (error) {
			toast.error("No se guardó el cambio", {
				description: mensajeDe(error),
				duration: 12000,
			});
		} finally {
			setPendiente(null);
		}
	};

	return (
		<div className="flex-1 overflow-y-auto">
			<div className="border-b border-efe-linea bg-efe-niebla px-5 py-4">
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
						? "Escribe tu nombre para firmar el cambio."
						: "Cada cambio queda en la bitácora con tu nombre y la fecha."}
				</p>
			</div>

			<div className="space-y-8 px-5 py-6">
				<SeccionEtapa
					frente={frente}
					pendiente={pendiente}
					ejecutar={ejecutar}
				/>
				<SeccionPases
					frente={frente}
					pendiente={pendiente}
					ejecutar={ejecutar}
				/>
				<SeccionBitacora
					frente={frente}
					pendiente={pendiente}
					ejecutar={ejecutar}
				/>
			</div>
		</div>
	);
}

type PropsSeccion = {
	frente: Frente;
	pendiente: string | null;
	ejecutar: Ejecutar;
};

function Titulo({ children }: { children: React.ReactNode }) {
	return (
		<h3 className="mb-3 text-base font-semibold text-efe-marino">{children}</h3>
	);
}

function Girando() {
	return (
		<LoaderCircle
			aria-hidden
			className="size-4 animate-spin motion-reduce:animate-none"
		/>
	);
}

const CIERRES: { valor: Destino; etiqueta: string; cta: string }[] = [
	{ valor: "no-prd", etiqueta: "Atendido sin pase", cta: "Cerrar sin pase" },
	{ valor: "desestimado", etiqueta: "Desestimado", cta: "Desestimar" },
];

function SeccionEtapa({ frente, pendiente, ejecutar }: PropsSeccion) {
	const actual = destinoActual(frente);
	const [destino, setDestino] = useState<Destino | null>(actual);
	const [comentario, setComentario] = useState("");
	const nombre = useId();
	const idxActual =
		actual && (ETAPAS as readonly string[]).includes(actual)
			? ETAPAS.indexOf(actual as (typeof ETAPAS)[number])
			: -1;
	const cerrado = actual === "no-prd" || actual === "desestimado";
	const cambia = destino !== null && destino !== actual;

	const cta = !destino
		? ""
		: (CIERRES.find((c) => c.valor === destino)?.cta ??
			`${actual ? "Mover a" : "Registrar en"} ${ETIQUETA_ETAPA[destino as (typeof ETAPAS)[number]]}`);

	return (
		<section>
			<Titulo>Etapa</Titulo>
			{!actual && (
				<p className="mb-3 text-sm text-efe-tinta-suave">
					El registro anterior no dice en qué etapa va. Elige la actual.
				</p>
			)}
			<fieldset>
				<legend className="sr-only">Mover a la etapa</legend>
				<ol>
					{ETAPAS.map((etapa, i) => {
						const esActual = etapa === actual;
						const elegida = etapa === destino && !esActual;
						const hecha = !cerrado && i < idxActual;
						const ultima = i === ETAPAS.length - 1;
						return (
							<li key={etapa} className="relative">
								{!ultima && (
									<span
										aria-hidden
										className={cn(
											// Va del centro de este nodo al centro del siguiente.
											"absolute top-1/2 left-[1.0625rem] h-full w-px",
											hecha ? "bg-efe-azul" : "bg-efe-linea",
										)}
									/>
								)}
								<label
									className={cn(
										"relative flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-efe-azul",
										elegida ? "bg-efe-azul-claro" : "hover:bg-efe-niebla",
									)}
								>
									<input
										type="radio"
										name={nombre}
										value={etapa}
										checked={destino === etapa}
										onChange={() => setDestino(etapa)}
										className="sr-only"
									/>
									<span className="grid size-5 shrink-0 place-items-center">
										<span
											aria-hidden
											className={cn(
												"block rounded-full",
												esActual
													? cn(
															"punto-entra size-3.5 shadow-[0_0_0_3px_white,0_0_0_4px_rgba(0,40,73,0.28)]",
															// Amarillo solo mientras sigue en curso.
															frente.estado === "en-curso"
																? "bg-efe-punto"
																: "bg-efe-azul",
														)
													: elegida
														? "size-3.5 border-2 border-efe-azul bg-white"
														: hecha
															? "size-2 bg-efe-azul"
															: "size-2 border border-efe-gris/60 bg-white",
											)}
										/>
									</span>
									<span
										className={cn(
											"flex-1 text-sm",
											esActual || elegida
												? "font-semibold text-efe-marino"
												: "text-efe-marino",
										)}
									>
										{ETIQUETA_ETAPA[etapa]}
									</span>
									{esActual && (
										<span className="text-xs text-efe-tinta-suave">Actual</span>
									)}
								</label>
							</li>
						);
					})}
				</ol>

				<div className="mt-3 flex flex-wrap items-center gap-2 border-t border-efe-linea pt-3">
					<span className="mr-1 text-sm text-efe-tinta-suave">
						Cerrar sin llegar a producción:
					</span>
					{CIERRES.map((c) => {
						const esActual = actual === c.valor;
						return (
							<label
								key={c.valor}
								className={cn(
									"inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3.5 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-efe-azul",
									destino === c.valor
										? "border-efe-marino bg-efe-marino text-white"
										: "border-efe-linea text-efe-marino hover:border-efe-gris",
								)}
							>
								<input
									type="radio"
									name={nombre}
									value={c.valor}
									checked={destino === c.valor}
									onChange={() => setDestino(c.valor)}
									className="sr-only"
								/>
								<PuntoEstado
									estado={c.valor as "no-prd" | "desestimado"}
									className="size-2"
								/>
								{c.etiqueta}
								{esActual && <span className="sr-only">, actual</span>}
							</label>
						);
					})}
				</div>
			</fieldset>

			{cambia && (
				<form
					className="detalle-abre mt-4 space-y-3"
					onSubmit={(e) => {
						e.preventDefault();
						ejecutar("etapa", { tipo: "etapa", destino, comentario }, () =>
							setComentario(""),
						);
					}}
				>
					<div>
						<label
							htmlFor={`${nombre}-comentario`}
							className="mb-1.5 block text-sm font-medium text-efe-marino"
						>
							Comentario{" "}
							<span className="font-normal text-efe-tinta-suave">
								(opcional)
							</span>
						</label>
						<Textarea
							id={`${nombre}-comentario`}
							rows={2}
							value={comentario}
							onChange={(e) => setComentario(e.target.value)}
							placeholder="Quién dio la conformidad, qué falta, por qué se cierra"
							className={claseTexto}
						/>
					</div>
					<div className="flex gap-2">
						<button
							type="submit"
							disabled={pendiente !== null}
							className={botonPrimario}
						>
							{pendiente === "etapa" && <Girando />}
							{cta}
						</button>
						<button
							type="button"
							onClick={() => {
								setDestino(actual);
								setComentario("");
							}}
							className={botonSecundario}
						>
							Cancelar
						</button>
					</div>
				</form>
			)}
		</section>
	);
}

type Edicion =
	| { modo: "nuevo" }
	| { modo: "reprogramar" | "instalado"; indice: number }
	| null;

function SeccionPases({ frente, pendiente, ejecutar }: PropsSeccion) {
	const [edicion, setEdicion] = useState<Edicion>(null);
	const cerrar = () => setEdicion(null);

	return (
		<section>
			<Titulo>Pases a producción</Titulo>
			{frente.pases.length === 0 && edicion?.modo !== "nuevo" && (
				<p className="mb-3 text-sm text-efe-tinta-suave">
					Esta área aún no tiene pases programados.
				</p>
			)}
			{frente.pases.length > 0 && (
				<ul className="mb-3 divide-y divide-efe-linea rounded-md border border-efe-linea">
					{frente.pases.map((p, i) => {
						const instalado = p.fechaReal !== null;
						const fecha = p.fechaReal ?? p.fechaTentativa;
						const abierta =
							edicion && edicion.modo !== "nuevo" && edicion.indice === i
								? edicion.modo
								: null;
						return (
							// biome-ignore lint/suspicious/noArrayIndexKey: los pases solo se agregan al final; el índice los identifica
							<li key={i} className="p-3">
								<div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
									<div className="text-sm">
										<p className="font-medium text-efe-marino">
											{p.nombre ?? `Pase ${i + 1}`}
										</p>
										<p className="cifras text-efe-tinta-suave">
											{formatearFecha(fecha)}
											{fecha && (instalado ? ", instalado" : ", tentativo")}
											{p.reprogramaciones > 0 &&
												`, reprogramado ${p.reprogramaciones === 1 ? "1 vez" : `${p.reprogramaciones} veces`}`}
										</p>
									</div>
									{!instalado && !abierta && (
										<div className="flex gap-1.5">
											<button
												type="button"
												onClick={() =>
													setEdicion({ modo: "reprogramar", indice: i })
												}
												className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-efe-linea px-3 text-xs font-semibold text-efe-marino hover:border-efe-gris"
											>
												<CalendarClock aria-hidden className="size-3.5" />
												Reprogramar
											</button>
											<button
												type="button"
												onClick={() =>
													setEdicion({ modo: "instalado", indice: i })
												}
												className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-efe-linea px-3 text-xs font-semibold text-efe-marino hover:border-efe-gris"
											>
												<Check aria-hidden className="size-3.5" />
												Marcar instalado
											</button>
										</div>
									)}
								</div>
								{abierta === "reprogramar" && (
									<FormFecha
										clave={`reprogramar-${i}`}
										etiqueta="Nueva fecha tentativa"
										inicial={p.fechaTentativa ?? hoyEnLima()}
										conMotivo
										cta="Guardar nueva fecha"
										pendiente={pendiente}
										onCancelar={cerrar}
										onGuardar={(fecha, motivo) =>
											ejecutar(
												`reprogramar-${i}`,
												{ tipo: "pase-reprogramar", indice: i, fecha, motivo },
												cerrar,
											)
										}
									/>
								)}
								{abierta === "instalado" && (
									<FormFecha
										clave={`instalado-${i}`}
										etiqueta="Fecha de instalación"
										inicial={hoyEnLima()}
										cta="Confirmar instalación"
										pendiente={pendiente}
										onCancelar={cerrar}
										onGuardar={(fecha) =>
											ejecutar(
												`instalado-${i}`,
												{ tipo: "pase-instalado", indice: i, fecha },
												cerrar,
											)
										}
									/>
								)}
							</li>
						);
					})}
				</ul>
			)}

			{edicion?.modo === "nuevo" ? (
				<FormFecha
					clave="pase-nuevo"
					etiqueta="Fecha tentativa"
					inicial=""
					conNombre
					cta="Programar pase"
					pendiente={pendiente}
					onCancelar={cerrar}
					onGuardar={(fecha, _motivo, nombre) =>
						ejecutar(
							"pase-nuevo",
							{ tipo: "pase-nuevo", nombre, fecha },
							cerrar,
						)
					}
				/>
			) : (
				<button
					type="button"
					onClick={() => setEdicion({ modo: "nuevo" })}
					className={botonSecundario}
				>
					<CalendarPlus aria-hidden className="size-4" />
					Programar un pase
				</button>
			)}
		</section>
	);
}

function FormFecha({
	clave,
	etiqueta,
	inicial,
	conMotivo,
	conNombre,
	cta,
	pendiente,
	onGuardar,
	onCancelar,
}: {
	clave: string;
	etiqueta: string;
	inicial: string;
	conMotivo?: boolean;
	conNombre?: boolean;
	cta: string;
	pendiente: string | null;
	onGuardar: (fecha: string, motivo: string, nombre: string) => void;
	onCancelar: () => void;
}) {
	const [fecha, setFecha] = useState(inicial);
	const [motivo, setMotivo] = useState("");
	const [nombre, setNombre] = useState("");
	const [error, setError] = useState(false);
	const id = useId();

	return (
		<form
			className="detalle-abre mt-3 space-y-3 rounded-md bg-efe-niebla p-3"
			onSubmit={(e) => {
				e.preventDefault();
				if (!fecha) {
					setError(true);
					return;
				}
				onGuardar(fecha, motivo, nombre);
			}}
		>
			<div className={cn(conNombre && "grid grid-cols-2 gap-3")}>
				{conNombre && (
					<div className="min-w-0">
						<label
							htmlFor={`${id}-nombre`}
							className="mb-1.5 block text-sm font-medium text-efe-marino"
						>
							Nombre{" "}
							<span className="font-normal text-efe-tinta-suave">
								(opcional)
							</span>
						</label>
						<Input
							id={`${id}-nombre`}
							value={nombre}
							onChange={(e) => setNombre(e.target.value)}
							placeholder="Fase 2, Parte Online"
							className={claseCampo}
						/>
					</div>
				)}
				<div className="min-w-0">
					<label
						htmlFor={`${id}-fecha`}
						className="mb-1.5 block text-sm font-medium text-efe-marino"
					>
						{etiqueta}
					</label>
					<Input
						id={`${id}-fecha`}
						type="date"
						value={fecha}
						onChange={(e) => {
							setFecha(e.target.value);
							setError(false);
						}}
						aria-invalid={error}
						className={cn(claseCampo, "cifras")}
					/>
				</div>
			</div>
			{error && (
				<p role="alert" className="text-sm text-destructive">
					Elige una fecha.
				</p>
			)}
			{conMotivo && (
				<div>
					<label
						htmlFor={`${id}-motivo`}
						className="mb-1.5 block text-sm font-medium text-efe-marino"
					>
						Motivo{" "}
						<span className="font-normal text-efe-tinta-suave">(opcional)</span>
					</label>
					<Textarea
						id={`${id}-motivo`}
						rows={2}
						value={motivo}
						onChange={(e) => setMotivo(e.target.value)}
						placeholder="Por qué cambia la fecha"
						className={claseTexto}
					/>
				</div>
			)}
			<div className="flex gap-2">
				<button
					type="submit"
					disabled={pendiente !== null}
					className={botonPrimario}
				>
					{pendiente === clave && <Girando />}
					{cta}
				</button>
				<button type="button" onClick={onCancelar} className={botonSecundario}>
					Cancelar
				</button>
			</div>
		</form>
	);
}

function SeccionBitacora({ frente, pendiente, ejecutar }: PropsSeccion) {
	const [texto, setTexto] = useState("");
	const [error, setError] = useState(false);
	const id = useId();

	return (
		<section>
			<Titulo>Bitácora</Titulo>
			<form
				className="space-y-2"
				onSubmit={(e) => {
					e.preventDefault();
					if (texto.trim().length < 3) {
						setError(true);
						return;
					}
					ejecutar("novedad", { tipo: "novedad", texto }, () => setTexto(""));
				}}
			>
				<label htmlFor={id} className="sr-only">
					Nueva novedad
				</label>
				<Textarea
					id={id}
					rows={3}
					value={texto}
					onChange={(e) => {
						setTexto(e.target.value);
						setError(false);
					}}
					placeholder="Lo que antes iba por correo: acuerdos, conformidades, bloqueos"
					aria-invalid={error}
					className={claseTexto}
				/>
				{error && (
					<p role="alert" className="text-sm text-destructive">
						Escribe la novedad antes de anotarla.
					</p>
				)}
				<button
					type="submit"
					disabled={pendiente !== null}
					className={botonPrimario}
				>
					{pendiente === "novedad" && <Girando />}
					Anotar en la bitácora
				</button>
			</form>

			{frente.novedades.length > 0 && (
				<ol className="mt-5 space-y-3 border-l border-efe-linea pl-4">
					{[...frente.novedades].reverse().map((n, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: las novedades no tienen id hasta pasar a la base de datos
						<li key={frente.novedades.length - i} className="text-sm">
							<p className="cifras text-xs text-efe-tinta-suave">
								{n.fecha ? formatearFecha(n.fecha) : "Registro anterior"}
								{n.autor && `, ${n.autor}`}
							</p>
							<p className="leading-relaxed whitespace-pre-line text-efe-marino">
								{n.texto}
							</p>
						</li>
					))}
				</ol>
			)}
		</section>
	);
}
