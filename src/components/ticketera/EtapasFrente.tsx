import { ETAPAS, ETIQUETA_ETAPA, type Frente } from "#/lib/tickets";
import { cn } from "#/lib/utils";

type Nodo = "hecho" | "actual" | "pendiente" | "fuera";

// Qué pinta cada uno de los cinco nodos según el estado y la etapa del frente.
function nodos(frente: Frente): Nodo[] {
	const actual = frente.etapa ? ETAPAS.indexOf(frente.etapa) : -1;
	return ETAPAS.map((_, i) => {
		if (frente.estado === "desestimado") return "fuera";
		if (frente.estado === "atendido") return "hecho";
		// Cerrado sin pase a producción: puede pasar en cualquier etapa. Se marca
		// lo recorrido hasta la etapa en que iba; producción nunca se alcanzó.
		if (frente.estado === "no-prd")
			return i <= actual && i < ETAPAS.length - 1 ? "hecho" : "fuera";
		if (i < actual) return "hecho";
		if (i === actual) return "actual";
		return "pendiente";
	});
}

export function resumenEtapa(frente: Frente): string {
	if (frente.estado === "desestimado") return "Desestimado";
	if (frente.estado === "no-prd")
		return frente.etapa && frente.etapa !== "produccion"
			? `Cerrado sin pase a producción, en ${ETIQUETA_ETAPA[frente.etapa]}`
			: "Cerrado sin pase a producción";
	if (frente.estado === "atendido") return "En producción";
	if (!frente.etapa) return "Etapa sin registrar";
	const n = ETAPAS.indexOf(frente.etapa) + 1;
	return `${ETIQUETA_ETAPA[frente.etapa]}, etapa ${n} de ${ETAPAS.length}`;
}

const estiloNodo: Record<Nodo, string> = {
	hecho: "size-2 bg-efe-azul",
	actual:
		"size-3.5 bg-efe-punto shadow-[0_0_0_3px_white,0_0_0_4px_rgba(0,40,73,0.28)]",
	pendiente: "size-2 border border-efe-gris/60 bg-white",
	fuera: "size-2 border border-dashed border-efe-gris bg-transparent",
};

// Recorrido del frente por las etapas comunes; el punto amarillo marca dónde va.
export function EtapasFrente({ frente }: { frente: Frente }) {
	const lista = nodos(frente);
	const cerrado = frente.estado === "desestimado";
	return (
		<div>
			<ol className="flex items-center" aria-label="Etapas">
				{ETAPAS.map((etapa, i) => (
					<li
						key={etapa}
						className={cn("flex items-center", i > 0 && "flex-1")}
						aria-current={lista[i] === "actual" ? "step" : undefined}
					>
						{i > 0 && (
							<span
								aria-hidden
								className={cn(
									"mx-1 h-px flex-1",
									lista[i] === "hecho" || lista[i] === "actual"
										? "bg-efe-azul"
										: cerrado
											? "border-t border-dashed border-efe-gris bg-transparent"
											: "bg-efe-linea",
								)}
							/>
						)}
						<span
							title={ETIQUETA_ETAPA[etapa]}
							className={cn(
								"block shrink-0 rounded-full",
								estiloNodo[lista[i]],
							)}
						/>
						<span className="sr-only">
							{ETIQUETA_ETAPA[etapa]}
							{lista[i] === "hecho" && ", completada"}
							{lista[i] === "actual" && ", etapa actual"}
						</span>
					</li>
				))}
			</ol>
			<p
				className={cn(
					"mt-2 text-sm",
					!frente.etapa && frente.estado === "en-curso"
						? "text-efe-tinta-suave italic"
						: "font-medium text-efe-marino",
				)}
			>
				{resumenEtapa(frente)}
			</p>
		</div>
	);
}
