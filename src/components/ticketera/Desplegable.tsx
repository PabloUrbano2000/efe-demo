import { ChevronDown } from "lucide-react";
import { cn } from "#/lib/utils";

// <select> nativo (accesible y con el selector propio del móvil) sin la flecha
// del navegador: lleva la misma flecha que el selector de solicitante, a la
// misma distancia del borde. `contenedor` recibe las clases de maquetación
// (flex, ancho); `className`, las del campo.
export function Desplegable({
	className,
	contenedor,
	...props
}: React.ComponentProps<"select"> & { contenedor?: string }) {
	return (
		<div className={cn("relative min-w-0", contenedor)}>
			<select
				{...props}
				className={cn(
					"w-full min-w-0 cursor-pointer appearance-none",
					className,
					// Deja sitio a la flecha aunque el campo traiga su propio padding.
					"pr-10",
				)}
			/>
			<ChevronDown
				aria-hidden
				className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-efe-tinta-suave"
			/>
		</div>
	);
}
