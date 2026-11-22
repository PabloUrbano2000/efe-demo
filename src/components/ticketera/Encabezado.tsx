import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

const claseEnlace =
	"relative block py-1 text-sm font-medium whitespace-nowrap text-white/70 hover:text-white focus-visible:outline-white data-[status=active]:text-white data-[status=active]:after:absolute data-[status=active]:after:inset-x-0 data-[status=active]:after:-bottom-1 data-[status=active]:after:h-0.5 data-[status=active]:after:rounded-full data-[status=active]:after:bg-white";

const SECCIONES = [
	{ to: "/", etiqueta: "Requerimientos", exacta: true },
	{ to: "/resumen", etiqueta: "Resumen" },
	{ to: "/actividad", etiqueta: "Actividad" },
	{ to: "/calendario", etiqueta: "Calendario" },
	{ to: "/depurar", etiqueta: "Depuración" },
] as const;

// Marca y navegación entre secciones; `accion` va a la derecha (p. ej. Crear registro).
// En móvil la navegación baja a su propia fila con desplazamiento horizontal.
export function Encabezado({ accion }: { accion?: React.ReactNode }) {
	const nav = useRef<HTMLElement>(null);
	// En móvil la sección activa puede quedar fuera de la franja desplazable.
	useEffect(() => {
		const activa = nav.current?.querySelector<HTMLElement>(
			"[data-status=active]",
		);
		const caja = nav.current?.getBoundingClientRect();
		if (!nav.current || !activa || !caja) return;
		const r = activa.getBoundingClientRect();
		if (r.left >= caja.left && r.right <= caja.right) return;
		nav.current.scrollLeft +=
			r.left + r.width / 2 - (caja.left + caja.width / 2);
	}, []);

	return (
		<div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:flex-nowrap">
			<div className="order-1 flex items-center gap-4">
				<Link
					to="/"
					className="text-[1.75rem] leading-none font-bold tracking-tight lowercase focus-visible:outline-white"
				>
					efe
					<span aria-hidden className="text-efe-punto">
						.
					</span>
					<span className="sr-only"> Ticketera, inicio</span>
				</Link>
				<span className="hidden h-5 w-px bg-white/25 lg:block" aria-hidden />
			</div>
			{/* Un solo elemento: en móvil va junto a la marca, en escritorio al final. */}
			{accion && <div className="order-2 lg:order-3">{accion}</div>}
			<nav
				ref={nav}
				aria-label="Secciones"
				className="sin-scrollbar order-3 -mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 sm:-mx-6 sm:w-[calc(100%+3rem)] sm:px-6 lg:order-2 lg:mx-0 lg:mr-auto lg:w-auto lg:overflow-visible lg:px-0"
			>
				<ul className="flex items-center gap-5 pb-1">
					{SECCIONES.map((s) => (
						<li key={s.to}>
							<Link
								to={s.to}
								activeOptions={{
									exact: "exacta" in s,
									includeSearch: false,
								}}
								className={claseEnlace}
							>
								{s.etiqueta}
							</Link>
						</li>
					))}
				</ul>
			</nav>
		</div>
	);
}
