import { Link } from "@tanstack/react-router";

const claseEnlace =
	"relative py-1 text-sm font-medium text-white/70 hover:text-white focus-visible:outline-white data-[status=active]:text-white data-[status=active]:after:absolute data-[status=active]:after:inset-x-0 data-[status=active]:after:-bottom-1 data-[status=active]:after:h-0.5 data-[status=active]:after:rounded-full data-[status=active]:after:bg-white";

// Marca y navegación entre secciones; `accion` va a la derecha (p. ej. Crear registro).
export function Encabezado({ accion }: { accion?: React.ReactNode }) {
	return (
		<div className="flex items-center justify-between gap-3">
			<div className="flex min-w-0 items-center gap-3 sm:gap-4">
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
				<span className="h-5 w-px bg-white/25" aria-hidden />
				<nav aria-label="Secciones">
					<ul className="flex items-center gap-4">
						<li>
							<Link
								to="/"
								activeOptions={{ exact: true, includeSearch: false }}
								className={claseEnlace}
							>
								Requerimientos
							</Link>
						</li>
						<li>
							<Link
								to="/resumen"
								activeOptions={{ includeSearch: false }}
								className={claseEnlace}
							>
								Resumen
							</Link>
						</li>
					</ul>
				</nav>
			</div>
			{accion}
		</div>
	);
}
