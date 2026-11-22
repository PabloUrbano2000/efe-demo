import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircle, Plus, X } from "lucide-react";
import { useRef, useState } from "react";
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
import {
	AREAS,
	hoyEnLima,
	type NuevoTicket,
	nuevoTicketSchema,
	PROYECTOS,
} from "#/lib/tickets";
import { cn } from "#/lib/utils";
import { crearTicket } from "#/server/tickets";
import { PuntoEstado } from "./PuntoEstado";

function valoresIniciales(): NuevoTicket {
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
	const [abierto, setAbierto] = useState(false);
	const router = useRouter();
	const formulario = useRef<HTMLFormElement>(null);

	const form = useForm({
		defaultValues: valoresIniciales(),
		validationLogic: revalidateLogic(),
		validators: { onDynamic: nuevoTicketSchema },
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
				const ticket = await crearTicket({ data: value });
				toast.success(`Requerimiento ${ticket.codigo} creado`, {
					description: `Quedó en cola en ${listar(ticket.frentes.map((fr) => fr.area))}.`,
					duration: 8000,
					action: {
						label: "Ver en la lista",
						onClick: () => onVer(ticket.codigo),
					},
				});
				formApi.reset(valoresIniciales());
				setAbierto(false);
				await router.invalidate();
			} catch (error) {
				// El formulario queda abierto con los datos intactos para reintentar.
				toast.error("No se creó el requerimiento", {
					description: mensajeDe(error),
					duration: 12000,
				});
			}
		},
	});

	return (
		<Sheet open={abierto} onOpenChange={setAbierto}>
			<SheetTrigger asChild>
				<button
					type="button"
					className="inline-flex size-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white text-sm font-semibold text-efe-marino hover:bg-efe-azul-claro focus-visible:outline-white sm:w-auto sm:pr-4 sm:pl-3"
				>
					<Plus aria-hidden className="size-5 sm:size-4" />
					<span className="sr-only sm:not-sr-only">Crear registro</span>
				</button>
			</SheetTrigger>

			<SheetContent
				side="right"
				showCloseButton={false}
				className="w-full gap-0 border-l-0 bg-white sm:max-w-md"
				onInteractOutside={(e) => {
					// Evita perder lo escrito por un clic accidental fuera del panel.
					if (form.state.isDirty) e.preventDefault();
				}}
			>
				<div className="bg-efe-marino px-5 pt-5 pb-6 text-white">
					<div className="flex items-start justify-between gap-4">
						<SheetTitle className="text-xl font-semibold text-white">
							Nuevo requerimiento
						</SheetTitle>
						<SheetClose className="-mt-1.5 -mr-2 grid size-10 cursor-pointer place-items-center rounded-md text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-white">
							<X aria-hidden className="size-5" />
							<span className="sr-only">Cerrar</span>
						</SheetClose>
					</div>
					<SheetDescription className="mt-1 text-sm text-white/75">
						Cada área elegida lleva su propio avance, desde la cola hasta
						producción.
					</SheetDescription>
				</div>

				<form
					ref={formulario}
					noValidate
					onSubmit={(e) => {
						e.preventDefault();
						form.handleSubmit();
					}}
					className="flex min-h-0 flex-1 flex-col"
				>
					<div className="flex-1 space-y-5 overflow-y-auto px-5 py-6">
						<form.Field name="nombre">
							{(field) => (
								<Campo
									id="crear-nombre"
									etiqueta="Requerimiento"
									errores={field.state.meta.errors}
								>
									<Textarea
										id="crear-nombre"
										rows={3}
										value={field.state.value}
										onBlur={field.handleBlur}
										onChange={(e) => field.handleChange(e.target.value)}
										placeholder="Qué se necesita cambiar o construir"
										aria-invalid={field.state.meta.errors.length > 0}
										aria-describedby="crear-nombre-error"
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
										id="crear-codigo"
										etiqueta="Código"
										errores={field.state.meta.errors}
									>
										<Input
											id="crear-codigo"
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(e) => field.handleChange(e.target.value)}
											placeholder="34512"
											autoComplete="off"
											aria-invalid={field.state.meta.errors.length > 0}
											aria-describedby="crear-codigo-error"
											className={cn(claseCampo, "cifras")}
										/>
									</Campo>
								)}
							</form.Field>
							<form.Field name="fechaIngreso">
								{(field) => (
									<Campo
										id="crear-fecha"
										etiqueta="Ingreso"
										errores={field.state.meta.errors}
									>
										<Input
											id="crear-fecha"
											type="date"
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(e) => field.handleChange(e.target.value)}
											aria-invalid={field.state.meta.errors.length > 0}
											aria-describedby="crear-fecha-error"
											className={cn(claseCampo, "cifras")}
										/>
									</Campo>
								)}
							</form.Field>
						</div>

						<div className="grid grid-cols-2 gap-3">
							<form.Field name="usuario">
								{(field) => (
									<Campo
										id="crear-usuario"
										etiqueta="Solicitante"
										errores={field.state.meta.errors}
									>
										<Input
											id="crear-usuario"
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(e) => field.handleChange(e.target.value)}
											placeholder="Manuel V."
											aria-invalid={field.state.meta.errors.length > 0}
											aria-describedby="crear-usuario-error"
											className={claseCampo}
										/>
									</Campo>
								)}
							</form.Field>
							<form.Field name="proyecto">
								{(field) => (
									<Campo id="crear-proyecto" etiqueta="Proyecto">
										<select
											id="crear-proyecto"
											value={field.state.value}
											onChange={(e) =>
												field.handleChange(
													e.target.value as NuevoTicket["proyecto"],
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
							{(field) => (
								<fieldset>
									<legend className="mb-2 text-sm font-medium text-efe-marino">
										Dirigido a
									</legend>
									<div className="grid grid-cols-2 gap-2">
										{AREAS.map((area) => {
											const elegida = field.state.value.includes(area);
											return (
												<label
													key={area}
													className={cn(
														"flex h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-efe-azul motion-reduce:transition-none",
														elegida
															? "border-efe-marino bg-efe-niebla text-efe-marino"
															: "border-efe-linea text-efe-tinta-suave hover:border-efe-gris",
													)}
												>
													<input
														type="checkbox"
														className="sr-only"
														aria-invalid={field.state.meta.errors.length > 0}
														aria-describedby="crear-areas-error"
														checked={elegida}
														onBlur={field.handleBlur}
														onChange={() =>
															field.handleChange(
																elegida
																	? field.state.value.filter((a) => a !== area)
																	: AREAS.filter(
																			(a) =>
																				a === area ||
																				field.state.value.includes(a),
																		),
															)
														}
													/>
													{elegida ? (
														<PuntoEstado
															estado="en-curso"
															className="punto-entra"
														/>
													) : (
														<span
															aria-hidden
															className="size-2.5 shrink-0 rounded-full border border-dashed border-efe-gris"
														/>
													)}
													{area}
												</label>
											);
										})}
									</div>
									<Errores
										id="crear-areas-error"
										errores={field.state.meta.errors}
									/>
								</fieldset>
							)}
						</form.Field>

						<form.Field name="nota">
							{(field) => (
								<Campo
									id="crear-nota"
									etiqueta="Nota general"
									opcional
									errores={field.state.meta.errors}
								>
									<Textarea
										id="crear-nota"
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
									{enviando ? "Creando registro…" : "Crear registro"}
								</button>
							</div>
						)}
					</form.Subscribe>
				</form>
			</SheetContent>
		</Sheet>
	);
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
