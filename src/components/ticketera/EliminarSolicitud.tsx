import { useNavigate, useRouter } from "@tanstack/react-router";
import { LoaderCircle, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "#/components/ui/alert-dialog";
import { Input } from "#/components/ui/input";
import type { Ticket } from "#/lib/tickets";
import { eliminarTicket } from "#/server/tickets";

function plural(n: number, uno: string, varios: string) {
	return `${n} ${n === 1 ? uno : varios}`;
}

// Borra la solicitud con todo lo que cuelga de ella. Para no hacerlo por
// error, hay que escribir el código del ticket antes de confirmar.
export function EliminarSolicitud({ ticket }: { ticket: Ticket }) {
	const [abierto, setAbierto] = useState(false);
	const [texto, setTexto] = useState("");
	const [borrando, setBorrando] = useState(false);
	const navigate = useNavigate();
	const router = useRouter();
	const id = useId();
	const campo = useRef<HTMLInputElement>(null);

	const novedades = ticket.frentes.reduce(
		(n, fr) => n + fr.novedades.length,
		0,
	);
	const coincide = texto.trim() === ticket.codigo;

	const eliminar = async () => {
		setBorrando(true);
		try {
			const { codigo } = await eliminarTicket({ data: { id: ticket.id } });
			setAbierto(false);
			toast.success(`Solicitud ${codigo} eliminada`);
			await navigate({ to: "/" });
			await router.invalidate();
		} catch (error) {
			toast.error("No se eliminó la solicitud", {
				description:
					error instanceof Error && error.message
						? error.message
						: "Inténtalo de nuevo en unos segundos.",
				duration: 12000,
			});
		} finally {
			setBorrando(false);
		}
	};

	return (
		<AlertDialog
			open={abierto}
			onOpenChange={(valor) => {
				if (borrando) return;
				setAbierto(valor);
				if (!valor) setTexto("");
			}}
		>
			<AlertDialogTrigger asChild>
				<button
					type="button"
					className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-destructive/40 bg-white pr-4 pl-3.5 text-sm font-semibold text-destructive hover:border-destructive hover:bg-destructive/5"
				>
					<Trash2 aria-hidden className="size-4" />
					Eliminar solicitud
				</button>
			</AlertDialogTrigger>
			<AlertDialogContent
				onOpenAutoFocus={(e) => {
					// Lo primero es escribir el código; Radix enfocaría "Cancelar".
					e.preventDefault();
					campo.current?.focus();
				}}
			>
				<form
					onSubmit={(e) => {
						e.preventDefault();
						if (coincide && !borrando) eliminar();
					}}
					className="grid gap-4"
				>
					<AlertDialogHeader>
						<AlertDialogTitle className="text-efe-marino">
							¿Eliminar la solicitud {ticket.codigo}?
						</AlertDialogTitle>
						<AlertDialogDescription className="text-efe-tinta-suave">
							Se borran {plural(ticket.frentes.length, "área", "áreas")} y{" "}
							{plural(novedades, "novedad", "novedades")} de la bitácora. No se
							puede deshacer.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<div>
						<label
							htmlFor={id}
							className="mb-1.5 block text-sm font-medium text-efe-marino"
						>
							Escribe <span className="cifras">{ticket.codigo}</span> para
							confirmar
						</label>
						<Input
							ref={campo}
							id={id}
							value={texto}
							onChange={(e) => setTexto(e.target.value)}
							autoComplete="off"
							spellCheck={false}
							className="h-11 border-efe-linea text-base text-efe-marino md:text-sm"
						/>
					</div>
					<AlertDialogFooter>
						<AlertDialogCancel
							disabled={borrando}
							className="h-10 rounded-full"
						>
							Cancelar
						</AlertDialogCancel>
						<button
							type="submit"
							disabled={!coincide || borrando}
							className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-full bg-destructive px-5 text-sm font-semibold text-white hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-50"
						>
							{borrando && (
								<LoaderCircle
									aria-hidden
									className="size-4 animate-spin motion-reduce:animate-none"
								/>
							)}
							{borrando ? "Eliminando…" : "Eliminar"}
						</button>
					</AlertDialogFooter>
				</form>
			</AlertDialogContent>
		</AlertDialog>
	);
}
