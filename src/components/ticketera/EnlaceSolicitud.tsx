import { Link } from "@tanstack/react-router";

// Código y nombre de una solicitud, enlazados a su ficha.
export function EnlaceSolicitud({
	ticketId,
	codigo,
	nombre,
}: {
	ticketId: string;
	codigo: string;
	nombre: string;
}) {
	return (
		<Link to="/solicitud/$id" params={{ id: ticketId }} className="group block">
			<span className="cifras font-semibold text-efe-azul group-hover:underline">
				{codigo}
			</span>{" "}
			<span className="text-efe-marino">{nombre}</span>
		</Link>
	);
}
