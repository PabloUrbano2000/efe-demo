import { Check, ChevronDown, LoaderCircle } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { claveSolicitante } from "#/lib/tickets";
import { cn } from "#/lib/utils";

// De a cuántos se muestran: los primeros al abrir y otros tantos al llegar al
// final de la lista.
const PASO = 10;

// Campo de solicitante con lista desplegable: filtra mientras se escribe (sin
// importar tildes ni mayúsculas) y carga de a 10 al desplazarse.
export function SelectorSolicitante({
	id,
	valor,
	opciones,
	onCambiar,
	onSalir,
	invalido,
	describedBy,
	className,
}: {
	id: string;
	valor: string;
	// null mientras se carga el catálogo.
	opciones: string[] | null;
	onCambiar: (valor: string) => void;
	onSalir: () => void;
	invalido?: boolean;
	describedBy?: string;
	className?: string;
}) {
	const [abierto, setAbierto] = useState(false);
	const [limite, setLimite] = useState(PASO);
	const [activo, setActivo] = useState(-1);
	const idLista = useId();
	const lista = useRef<HTMLDivElement>(null);
	const campo = useRef<HTMLInputElement>(null);

	// Si lo escrito ya es un solicitante de la lista, al abrir se ven todos.
	const elegido = opciones?.find(
		(o) => claveSolicitante(o) === claveSolicitante(valor),
	);
	const filtradas = useMemo(() => {
		if (!opciones) return [];
		const consulta = claveSolicitante(valor);
		if (!consulta || elegido) return opciones;
		return opciones.filter((o) => claveSolicitante(o).includes(consulta));
	}, [opciones, valor, elegido]);
	const visibles = filtradas.slice(0, limite);

	// Al cambiar el filtro se vuelve a los primeros 10.
	// biome-ignore lint/correctness/useExhaustiveDependencies: se reinicia solo cuando cambia lo escrito
	useEffect(() => {
		setLimite(PASO);
		setActivo(-1);
		lista.current?.scrollTo({ top: 0 });
	}, [valor]);

	// Mantiene a la vista la opción activa al moverse con el teclado.
	useEffect(() => {
		if (activo < 0) return;
		lista.current
			?.querySelector(`[data-indice="${activo}"]`)
			?.scrollIntoView({ block: "nearest" });
	}, [activo]);

	const abrir = () => {
		if (!abierto) {
			setLimite(PASO);
			setActivo(-1);
		}
		setAbierto(true);
	};

	const elegir = (nombre: string) => {
		onCambiar(nombre);
		setAbierto(false);
		setActivo(-1);
	};

	const mover = (paso: number) => {
		if (!abierto) {
			abrir();
			return;
		}
		if (filtradas.length === 0) return;
		const siguiente = Math.min(
			Math.max(activo + paso, 0),
			filtradas.length - 1,
		);
		// Al bajar más allá de lo visible, se cargan los siguientes 10.
		if (siguiente >= limite) setLimite((l) => l + PASO);
		setActivo(siguiente);
	};

	const restantes = filtradas.length - visibles.length;

	return (
		<div className="relative">
			<input
				ref={campo}
				id={id}
				type="text"
				role="combobox"
				aria-expanded={abierto}
				aria-controls={idLista}
				aria-autocomplete="list"
				aria-activedescendant={
					abierto && activo >= 0 ? `${idLista}-${activo}` : undefined
				}
				aria-invalid={invalido}
				aria-describedby={describedBy}
				autoComplete="off"
				value={valor}
				placeholder="Busca o elige"
				onChange={(e) => {
					onCambiar(e.target.value);
					setAbierto(true);
				}}
				onClick={abrir}
				onBlur={() => {
					setAbierto(false);
					onSalir();
				}}
				onKeyDown={(e) => {
					if (e.key === "ArrowDown") {
						e.preventDefault();
						mover(1);
					} else if (e.key === "ArrowUp") {
						e.preventDefault();
						mover(-1);
					} else if (e.key === "Enter" && abierto && activo >= 0) {
						// No envía el formulario: elige la opción.
						e.preventDefault();
						elegir(filtradas[activo]);
					} else if (e.key === "Escape" && abierto) {
						// Cierra la lista sin cerrar el panel.
						e.preventDefault();
						e.stopPropagation();
						setAbierto(false);
					}
				}}
				className={cn(
					"w-full border pr-10 pl-3 outline-none focus-visible:border-efe-azul focus-visible:ring-[3px] focus-visible:ring-efe-azul/20 aria-invalid:border-destructive",
					className,
				)}
			/>
			<button
				type="button"
				tabIndex={-1}
				aria-label={abierto ? "Cerrar lista" : "Ver lista de solicitantes"}
				// Evita que el campo pierda el foco al pulsar la flecha.
				onMouseDown={(e) => e.preventDefault()}
				onClick={() => {
					if (abierto) setAbierto(false);
					else {
						abrir();
						campo.current?.focus();
					}
				}}
				className="absolute inset-y-0 right-0 grid w-10 cursor-pointer place-items-center text-efe-tinta-suave hover:text-efe-marino"
			>
				<ChevronDown
					aria-hidden
					className={cn(
						"size-4 transition-transform motion-reduce:transition-none",
						abierto && "rotate-180",
					)}
				/>
			</button>

			{abierto && (
				<div className="absolute top-full left-0 z-20 mt-1 w-full min-w-64 overflow-hidden rounded-md border border-efe-linea bg-white shadow-lg">
					<div
						ref={lista}
						id={idLista}
						role="listbox"
						aria-label="Solicitantes"
						onScroll={(e) => {
							const el = e.currentTarget;
							if (
								restantes > 0 &&
								el.scrollTop + el.clientHeight >= el.scrollHeight - 24
							)
								setLimite((l) => l + PASO);
						}}
						className="max-h-60 overflow-y-auto py-1"
					>
						{!opciones && (
							<p className="flex items-center gap-2 px-3 py-2.5 text-sm text-efe-tinta-suave">
								<LoaderCircle
									aria-hidden
									className="size-4 animate-spin motion-reduce:animate-none"
								/>
								Cargando solicitantes…
							</p>
						)}
						{opciones && filtradas.length === 0 && (
							<p className="px-3 py-2.5 text-sm text-efe-tinta-suave">
								Ningún solicitante coincide con «{valor.trim()}».
							</p>
						)}
						{visibles.map((nombre, i) => {
							const seleccionado = nombre === elegido;
							return (
								<div
									key={nombre}
									id={`${idLista}-${i}`}
									data-indice={i}
									role="option"
									tabIndex={-1}
									aria-selected={seleccionado}
									// mousedown en vez de click: elige antes de que el campo pierda el foco.
									onMouseDown={(e) => {
										e.preventDefault();
										elegir(nombre);
									}}
									onMouseMove={() => setActivo(i)}
									className={cn(
										"flex cursor-pointer items-center justify-between gap-2 px-3 py-2 text-sm text-efe-marino",
										i === activo && "bg-efe-azul-claro",
										seleccionado && "font-semibold",
									)}
								>
									{nombre}
									{seleccionado && (
										<Check aria-hidden className="size-4 text-efe-azul" />
									)}
								</div>
							);
						})}
					</div>
					{opciones && filtradas.length > 0 && (
						<p className="border-t border-efe-linea px-3 py-1.5 text-xs text-efe-tinta-suave">
							{restantes > 0
								? `${visibles.length} de ${filtradas.length}. Desplázate para ver más.`
								: `${filtradas.length} ${filtradas.length === 1 ? "solicitante" : "solicitantes"}`}
						</p>
					)}
				</div>
			)}
		</div>
	);
}
