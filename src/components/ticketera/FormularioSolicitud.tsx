import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircle, Plus, SquarePen, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Sheet,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetTitle,
	SheetTrigger,
} from "#/components/ui/sheet";
import { Textarea } from "#/components/ui/textarea";
import { guardarAutor, useFirma } from "#/lib/firma";
import {
	AREAS,
	claveSolicitante,
	edicionTicketSchema,
	hoyEnLima,
	type NuevoTicket,
	nuevoTicketSchema,
	PROYECTOS,
	type Ticket,
} from "#/lib/tickets";
import { cn } from "#/lib/utils";
import { listarSolicitantes } from "#/server/catalogos";
import { crearTicket, editarTicket } from "#/server/tickets";
import { PuntoEstado } from "./PuntoEstado";
import { SelectorSolicitante } from "./SelectorSolicitante";

// Mismo formulario para crear una solicitud y para editarla desde la ficha.
// Al editar, el código queda fijo y el cambio se firma.

type Valores = Omit<NuevoTicket, "areas"> & { areas: string[] };

type Modo =
	| { tipo: "crear"; onVer: (codigo: string) => void }
	| { tipo: "editar"; ticket: Ticket };

// Al editar se valida lo mismo menos el código; las áreas aceptan las que ya
// tiene la solicitud aunque no estén en AREAS.
const esquemaEdicion = edicionTicketSchema
	.omit({ id: true, autor: true })
	.extend({ codigo: nuevoTicketSchema.shape.codigo });
// Al crear solo se ofrecen las áreas de AREAS; el servidor las valida.
const esquemaCreacion = nuevoTicketSchema
	.omit({ areas: true })
	.extend({ areas: esquemaEdicion.shape.areas });

function valoresNuevos(): Valores {
	return {
		codigo: "",
		fechaIngreso: hoyEnLima(),
		nombre: "",
		usuario: "",
		proyecto: "",
		areas: [],
		nota: "",
	};
}

function valoresDe(t: Ticket): Valores {
	return {
		codigo: t.codigo,
		fechaIngreso: t.fechaIngreso ?? "",
		nombre: t.nombre,
		usuario: t.usuario,
		proyecto: (t.proyecto ?? "") as Valores["proyecto"],
		areas: t.frentes.map((fr) => fr.area),
		nota: t.nota,
	};
}

function listar(areas: string[]) {
	if (areas.length < 2) return areas.join("");
	return `${areas.slice(0, -1).join(", ")} y ${areas.at(-1)}`;
}

function mensajeDe(error: unknown) {
	if (error instanceof Error && error.message) return error.message;
	return "El servidor devolvió un error inesperado. Inténtalo de nuevo.";
}

const claseCampo =
	"h-11 rounded-md border-efe-linea bg-white text-base text-efe-marino shadow-none placeholder:text-efe-gris md:text-sm";

export function CrearRegistro({ onVer }: { onVer: (codigo: string) => void }) {
	return (
		<PanelSolicitud modo={{ tipo: "crear", onVer }}>
			<button
				type="button"
				className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white text-sm font-semibold text-efe-marino hover:bg-efe-azul-claro focus-visible:outline-white sm:w-auto sm:pr-4 sm:pl-3"
			>
				<Plus aria-hidden className="size-5 sm:size-4" />
				<span className="sr-only sm:not-sr-only">Crear registro</span>
			</button>
		</PanelSolicitud>
	);
}

export function EditarSolicitud({ ticket }: { ticket: Ticket }) {
	return (
		<PanelSolicitud modo={{ tipo: "editar", ticket }}>
			<button
				type="button"
				className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-white/40 pr-4 pl-3.5 text-sm font-semibold text-white hover:border-white hover:bg-white/10 focus-visible:outline-white"
			>
				<SquarePen aria-hidden className="size-4" />
				Editar datos
			</button>
		</PanelSolicitud>
	);
}

function PanelSolicitud({
	modo,
	children,
}: {
	modo: Modo;
	children: React.ReactNode;
}) {
	const [abierto, setAbierto] = useState(false);
	const router = useRouter();
	const formulario = useRef<HTMLFormElement>(null);
	const solicitantes = useSolicitantes(abierto);
	const editando = modo.tipo === "editar" ? modo.ticket : null;
	const prefijo = editando ? "editar" : "crear";

	// Firma: solo al editar (al crear, el registro lo firma el solicitante).
	const [autor, setAutor] = useFirma();
	const [errorAutor, setErrorAutor] = useState(false);
	const inputAutor = useRef<HTMLInputElement>(null);
	const idAutor = useId();

	const form = useForm({
		defaultValues: editando ? valoresDe(editando) : valoresNuevos(),
		validationLogic: revalidateLogic(),
		validators: {
			onDynamic: editando ? esquemaEdicion : esquemaCreacion,
		},
		onSubmitInvalid: () => {
			// Espera a que se pinten los errores y enfoca el primer campo inválido.
			requestAnimationFrame(() =>
				formulario.current
					?.querySelector<HTMLElement>('[aria-invalid="true"]')
					?.focus(),
			);
		},
		onSubmit: async ({ value, formApi }) => {
			try {
				if (modo.tipo === "crear") {
					const ticket = await crearTicket({
						data: value as NuevoTicket,
					});
					toast.success(`Requerimiento ${ticket.codigo} creado`, {
						description:
							ticket.frentes.length > 0
								? `Quedó en cola en ${listar(ticket.frentes.map((fr) => fr.area))}.`
								: "Quedó sin área asignada; súmala cuando se defina.",
						duration: 8000,
						action: {
							label: "Ver en la lista",
							onClick: () => modo.onVer(ticket.codigo),
						},
					});
					formApi.reset(valoresNuevos());
				} else {
					const { codigo: _codigo, ...datos } = value;
					const { mensaje } = await editarTicket({
						data: { ...datos, id: modo.ticket.id, autor: autor.trim() },
					});
					guardarAutor(autor.trim());
					toast.success(mensaje);
				}
				setAbierto(false);
				await router.invalidate();
			} catch (error) {
				// El formulario queda abierto con los datos intactos para reintentar.
				toast.error(
					editando
						? "No se guardaron los cambios"
						: "No se creó el requerimiento",
					{ description: mensajeDe(error), duration: 12000 },
				);
			}
		},
	});

	// Áreas que se ofrecen: las vigentes y, al editar, las que ya tiene la
	// solicitud aunque ya no se usen.
	const opcionesAreas: string[] = [
		...AREAS,
		...(editando?.frentes
			.map((fr) => fr.area)
			.filter((a) => !AREAS.includes(a as never)) ?? []),
	];

	return (
		<Sheet
			open={abierto}
			onOpenChange={(valor) => {
				// Al abrir la edición se parte de los datos actuales de la ficha.
				if (valor && editando) {
					form.reset(valoresDe(editando));
					setErrorAutor(false);
				}
				setAbierto(valor);
			}}
		>
			<SheetTrigger asChild>{children}</SheetTrigger>

			<SheetContent
				side="right"
				showCloseButton={false}
				className="w-full gap-0 border-l-0 bg-white sm:max-w-md"
				onEscapeKeyDown={(e) => {
					// Con la lista de solicitantes abierta, Escape solo la cierra.
					if (
						e.target instanceof HTMLElement &&
						e.target.getAttribute("aria-expanded") === "true"
					)
						e.preventDefault();
				}}
				onInteractOutside={(e) => {
					// Evita perder lo escrito por un clic accidental fuera del panel.
					if (form.state.isDirty) e.preventDefault();
				}}
			>
				<div className="bg-efe-marino px-5 pt-5 pb-6 text-white">
					<div className="flex items-start justify-between gap-4">
						<SheetTitle className="text-xl font-semibold text-white">
							{editando
								? `Editar solicitud ${editando.codigo}`
								: "Nuevo requerimiento"}
						</SheetTitle>
						<SheetClose className="-mt-1.5 -mr-2 grid size-10 cursor-pointer place-items-center rounded-md text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-white">
							<X aria-hidden className="size-5" />
							<span className="sr-only">Cerrar</span>
						</SheetClose>
					</div>
					<SheetDescription className="mt-1 text-sm text-white/75">
						{editando
							? "Puedes cambiar todo menos el código."
							: "Cada área elegida lleva su propio avance, desde la cola hasta producción. Si aún no se sabe, déjala sin área."}
					</SheetDescription>
				</div>

				<form
					ref={formulario}
					noValidate
					onSubmit={(e) => {
						e.preventDefault();
						if (editando && autor.trim().length < 2) {
							setErrorAutor(true);
							inputAutor.current?.focus();
							return;
						}
						form.handleSubmit();
					}}
					className="flex min-h-0 flex-1 flex-col"
				>
					<div className="flex-1 overflow-y-auto">
						{editando && (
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
										: "Para saber quién hizo el cambio."}
								</p>
							</div>
						)}

						<div className="space-y-5 px-5 py-6">
							<form.Field name="nombre">
								{(field) => (
									<Campo
										id={`${prefijo}-nombre`}
										etiqueta="Requerimiento"
										errores={field.state.meta.errors}
									>
										<Textarea
											id={`${prefijo}-nombre`}
											rows={3}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(e) => field.handleChange(e.target.value)}
											placeholder="Qué se necesita cambiar o construir"
											aria-invalid={field.state.meta.errors.length > 0}
											aria-describedby={`${prefijo}-nombre-error`}
											className={cn(
												claseCampo,
												"h-auto min-h-20 resize-none py-2.5",
											)}
										/>
									</Campo>
								)}
							</form.Field>

							<div className="grid grid-cols-2 gap-3">
								<form.Field name="codigo">
									{(field) => (
										<Campo
											id={`${prefijo}-codigo`}
											etiqueta="Código"
											errores={field.state.meta.errors}
										>
											<Input
												id={`${prefijo}-codigo`}
												value={field.state.value}
												readOnly={Boolean(editando)}
												onBlur={field.handleBlur}
												onChange={(e) => field.handleChange(e.target.value)}
												placeholder="34512"
												autoComplete="off"
												aria-invalid={field.state.meta.errors.length > 0}
												aria-describedby={`${prefijo}-codigo-error`}
												className={cn(
													claseCampo,
													"cifras",
													editando &&
														"cursor-not-allowed border-dashed bg-efe-niebla text-efe-tinta-suave focus-visible:ring-0",
												)}
											/>
										</Campo>
									)}
								</form.Field>
								<form.Field name="fechaIngreso">
									{(field) => (
										<Campo
											id={`${prefijo}-fecha`}
											etiqueta="Ingreso"
											errores={field.state.meta.errors}
										>
											<Input
												id={`${prefijo}-fecha`}
												type="date"
												value={field.state.value}
												onBlur={field.handleBlur}
												onChange={(e) => field.handleChange(e.target.value)}
												aria-invalid={field.state.meta.errors.length > 0}
												aria-describedby={`${prefijo}-fecha-error`}
												className={cn(claseCampo, "cifras")}
											/>
										</Campo>
									)}
								</form.Field>
							</div>

							<div className="grid grid-cols-2 gap-3">
								<form.Field
									name="usuario"
									validators={{
										onDynamic: ({ value }) =>
											solicitantes &&
											value.trim().length >= 2 &&
											!solicitantes.has(claveSolicitante(value))
												? "Elige un solicitante de la lista."
												: undefined,
									}}
								>
									{(field) => (
										<Campo
											id={`${prefijo}-usuario`}
											etiqueta="Solicitante"
											errores={field.state.meta.errors}
										>
											<SelectorSolicitante
												id={`${prefijo}-usuario`}
												valor={field.state.value}
												opciones={
													solicitantes ? [...solicitantes.values()] : null
												}
												onCambiar={field.handleChange}
												onSalir={() => {
													// Deja el nombre tal como está en el catálogo.
													const nombre = solicitantes?.get(
														claveSolicitante(field.state.value),
													);
													if (nombre && nombre !== field.state.value)
														field.handleChange(nombre);
													field.handleBlur();
												}}
												invalido={field.state.meta.errors.length > 0}
												describedBy={`${prefijo}-usuario-error`}
												className={claseCampo}
											/>
										</Campo>
									)}
								</form.Field>
								<form.Field name="proyecto">
									{(field) => (
										<Campo id={`${prefijo}-proyecto`} etiqueta="Proyecto">
											<select
												id={`${prefijo}-proyecto`}
												value={field.state.value}
												onChange={(e) =>
													field.handleChange(
														e.target.value as Valores["proyecto"],
													)
												}
												className={cn(
													claseCampo,
													"w-full cursor-pointer border px-3",
												)}
											>
												<option value="">Sin proyecto</option>
												{PROYECTOS.map((p) => (
													<option key={p} value={p}>
														{p}
													</option>
												))}
											</select>
										</Campo>
									)}
								</form.Field>
							</div>

							<form.Field name="areas">
								{(field) => {
									return (
										<fieldset>
											<legend className="mb-2 text-sm font-medium text-efe-marino">
												Dirigido a{" "}
												<span className="font-normal text-efe-tinta-suave">
													(opcional)
												</span>
											</legend>
											<div className="grid grid-cols-2 gap-2">
												{opcionesAreas.map((area) => {
													const elegida = field.state.value.includes(area);
													const frente = editando?.frentes.find(
														(fr) => fr.area === area,
													);
													// Un área ya asignada no se puede quitar.
													const fija = Boolean(frente);
													return (
														<label
															key={area}
															className={cn(
																"flex h-11 items-center",
																fija ? "cursor-not-allowed" : "cursor-pointer",
																"gap-2.5 rounded-md border px-3 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-efe-azul motion-reduce:transition-none",
																elegida
																	? "border-efe-marino bg-efe-niebla text-efe-marino"
																	: "border-efe-linea text-efe-tinta-suave hover:border-efe-gris",
															)}
														>
															<input
																type="checkbox"
																className="sr-only"
																aria-invalid={
																	field.state.meta.errors.length > 0
																}
																aria-describedby={`${prefijo}-areas-error`}
																checked={elegida}
																disabled={fija}
																onBlur={field.handleBlur}
																onChange={() =>
																	field.handleChange(
																		elegida
																			? field.state.value.filter(
																					(a) => a !== area,
																				)
																			: opcionesAreas.filter(
																					(a) =>
																						a === area ||
																						field.state.value.includes(a),
																				),
																	)
																}
															/>
															{elegida ? (
																<PuntoEstado
																	estado={frente?.estado ?? "en-curso"}
																	className={frente ? undefined : "punto-entra"}
																/>
															) : (
																<span
																	aria-hidden
																	className="size-2.5 shrink-0 rounded-full border border-dashed border-efe-gris"
																/>
															)}
															{area}
															{fija && (
																<span className="ml-auto text-xs font-normal text-efe-tinta-suave">
																	Asignada
																</span>
															)}
														</label>
													);
												})}
											</div>
											<Errores
												id={`${prefijo}-areas-error`}
												errores={field.state.meta.errors}
											/>
											{editando && (
												<p className="mt-2 text-sm text-efe-tinta-suave">
													Puedes sumar áreas; las ya asignadas no se quitan.
												</p>
											)}
										</fieldset>
									);
								}}
							</form.Field>

							<form.Field name="nota">
								{(field) => (
									<Campo
										id={`${prefijo}-nota`}
										etiqueta="Nota general"
										opcional
										errores={field.state.meta.errors}
									>
										<Textarea
											id={`${prefijo}-nota`}
											rows={3}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(e) => field.handleChange(e.target.value)}
											placeholder="Contexto que aplica a todas las áreas"
											className={cn(
												claseCampo,
												"h-auto min-h-20 resize-none py-2.5",
											)}
										/>
									</Campo>
								)}
							</form.Field>
						</div>
					</div>

					<form.Subscribe selector={(s) => s.isSubmitting}>
						{(enviando) => (
							<div className="flex gap-3 border-t border-efe-linea bg-white px-5 py-4">
								<SheetClose
									type="button"
									className="h-11 flex-1 cursor-pointer rounded-full border border-efe-linea px-5 text-sm font-semibold text-efe-marino hover:border-efe-gris"
								>
									Cancelar
								</SheetClose>
								<button
									type="submit"
									disabled={enviando}
									className="inline-flex h-11 flex-[2] cursor-pointer items-center justify-center gap-2 rounded-full bg-efe-azul px-5 text-sm font-semibold text-white hover:bg-efe-azul-hondo disabled:cursor-wait disabled:opacity-70"
								>
									{enviando && (
										<LoaderCircle
											aria-hidden
											className="size-4 animate-spin motion-reduce:animate-none"
										/>
									)}
									{editando
										? enviando
											? "Guardando…"
											: "Guardar cambios"
										: enviando
											? "Creando registro…"
											: "Crear registro"}
								</button>
							</div>
						)}
					</form.Subscribe>
				</form>
			</SheetContent>
		</Sheet>
	);
}

// Pide el catálogo de solicitantes la primera vez que se abre el formulario.
// Devuelve un mapa clave → nombre, o null mientras carga o si falló (en ese
// caso valida solo el servidor).
function useSolicitantes(abierto: boolean) {
	const [lista, setLista] = useState<Map<string, string> | null>(null);
	const pedido = useRef(false);
	useEffect(() => {
		if (!abierto || pedido.current) return;
		pedido.current = true;
		listarSolicitantes()
			.then((nombres) =>
				setLista(new Map(nombres.map((n) => [claveSolicitante(n), n]))),
			)
			.catch(() => {
				pedido.current = false;
			});
	}, [abierto]);
	return lista;
}

type ErrorCampo = { message?: string } | string | undefined;

function Campo({
	id,
	etiqueta,
	opcional,
	errores = [],
	children,
}: {
	id: string;
	etiqueta: string;
	opcional?: boolean;
	errores?: ErrorCampo[];
	children: React.ReactNode;
}) {
	return (
		<div className="min-w-0">
			<Label
				htmlFor={id}
				className="mb-1.5 gap-1.5 text-sm font-medium text-efe-marino"
			>
				{etiqueta}
				{opcional && (
					<span className="font-normal text-efe-tinta-suave">(opcional)</span>
				)}
			</Label>
			{children}
			<Errores id={`${id}-error`} errores={errores} />
		</div>
	);
}

function Errores({ id, errores }: { id: string; errores: ErrorCampo[] }) {
	const mensaje = errores
		.map((e) => (typeof e === "string" ? e : e?.message))
		.find(Boolean);
	if (!mensaje) return null;
	return (
		<p id={id} className="mt-1.5 text-sm text-destructive">
			{mensaje}
		</p>
	);
}
