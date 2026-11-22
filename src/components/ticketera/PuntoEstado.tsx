import { type Estado, ETIQUETA_ESTADO } from "#/lib/tickets";
import { cn } from "#/lib/utils";

// El punto del logotipo EFE como lenguaje de estado.
const estilos: Record<Estado, string> = {
	"en-curso": "bg-efe-punto shadow-[inset_0_0_0_1px_rgba(0,40,73,0.28)]",
	atendido: "bg-efe-azul",
	"no-prd": "border-2 border-efe-azul bg-white",
	desestimado: "border-2 border-efe-gris/70 bg-transparent",
};

export function PuntoEstado({
	estado,
	className,
}: {
	estado: Estado;
	className?: string;
}) {
	return (
		<span
			aria-hidden
			className={cn(
				"inline-block size-2.5 shrink-0 rounded-full",
				estilos[estado],
				className,
			)}
		/>
	);
}

export function AreaConEstado({
	area,
	estado,
}: {
	area: string;
	estado: Estado;
}) {
	return (
		<span
			title={`${area}: ${ETIQUETA_ESTADO[estado]}`}
			className={cn(
				"inline-flex items-center gap-1.5 rounded-full border border-efe-linea bg-white py-0.5 pr-2.5 pl-2 text-xs font-medium",
				estado === "desestimado" ? "text-efe-gris" : "text-efe-marino",
			)}
		>
			<PuntoEstado estado={estado} className="size-2" />
			{area}
			<span className="sr-only">, {ETIQUETA_ESTADO[estado]}</span>
		</span>
	);
}
