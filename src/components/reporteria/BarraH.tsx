// Barra para desplazar la tabla a los lados, siempre visible arriba de ella
// (port de barra.js de la web original).

import { type RefObject, useCallback, useEffect, useRef } from "react";

export function BarraH({
	tabla,
	id,
}: {
	tabla: RefObject<HTMLDivElement | null>;
	id: string;
}) {
	const barra = useRef<HTMLDivElement>(null);
	const pista = useRef<HTMLDivElement>(null);
	const indicador = useRef<HTMLDivElement>(null);
	const izq = useRef<HTMLButtonElement>(null);
	const der = useRef<HTMLButtonElement>(null);

	const ajustar = useCallback(() => {
		const w = tabla.current;
		const tr = pista.current;
		const th = indicador.current;
		const bar = barra.current;
		if (!w || !tr || !th || !bar) return;
		const tw = tr.clientWidth;
		const max = Math.max(0, w.scrollWidth - w.clientWidth);
		if (!tw || !w.clientWidth) return;
		const thW = max ? Math.max(48, tw * (w.clientWidth / w.scrollWidth)) : tw;
		th.style.width = `${thW}px`;
		th.style.transform = `translateX(${max ? (tw - thW) * (w.scrollLeft / max) : 0}px)`;
		bar.classList.toggle("sin-desborde", max <= 1);
		tr.setAttribute(
			"aria-valuenow",
			String(max ? Math.round((w.scrollLeft / max) * 100) : 0),
		);
		izq.current?.setAttribute("aria-disabled", String(w.scrollLeft <= 0));
		der.current?.setAttribute("aria-disabled", String(w.scrollLeft >= max - 1));
	}, [tabla]);

	useEffect(() => {
		const w = tabla.current;
		if (!w) return;
		w.addEventListener("scroll", ajustar, { passive: true });
		window.addEventListener("resize", ajustar);
		const ro = new ResizeObserver(ajustar);
		ro.observe(w);
		if (pista.current) ro.observe(pista.current);
		const tb = w.querySelector("table");
		if (tb) ro.observe(tb);
		ajustar();
		return () => {
			w.removeEventListener("scroll", ajustar);
			window.removeEventListener("resize", ajustar);
			ro.disconnect();
		};
	}, [tabla, ajustar]);

	const paso = () => Math.max(240, (tabla.current?.clientWidth ?? 0) * 0.6);
	const mover = (left: number, smooth = true) =>
		tabla.current?.scrollBy({ left, behavior: smooth ? "smooth" : "auto" });

	return (
		<div className="rp-hbar" ref={barra}>
			<button
				type="button"
				className="rp-hbtn"
				aria-label="Ver columnas de la izquierda"
				ref={izq}
				onClick={() => mover(-paso())}
			>
				‹
			</button>
			<div
				className="rp-htrack"
				ref={pista}
				role="scrollbar"
				aria-orientation="horizontal"
				aria-controls={id}
				aria-label="Desplazar la tabla a los lados"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={0}
				tabIndex={0}
				onPointerDown={(ev) => {
					if (ev.target === indicador.current) return;
					const r = indicador.current?.getBoundingClientRect();
					if (r) mover(ev.clientX < r.left ? -paso() : paso());
				}}
				onKeyDown={(ev) => {
					const m = {
						ArrowLeft: -80,
						ArrowRight: 80,
						PageUp: -paso(),
						PageDown: paso(),
						Home: -1e9,
						End: 1e9,
					}[ev.key];
					if (m != null) {
						ev.preventDefault();
						mover(m, false);
					}
				}}
			>
				<div
					className="rp-hthumb"
					ref={indicador}
					onPointerDown={(ev) => {
						const w = tabla.current;
						const tr = pista.current;
						const th = indicador.current;
						const bar = barra.current;
						if (!w || !tr || !th || !bar) return;
						ev.preventDefault();
						ev.stopPropagation();
						const x0 = ev.clientX;
						const s0 = w.scrollLeft;
						const k =
							(w.scrollWidth - w.clientWidth) /
							Math.max(1, tr.clientWidth - th.offsetWidth);
						bar.classList.add("arrastrando");
						th.setPointerCapture(ev.pointerId);
						const mov = (e: PointerEvent) => {
							w.scrollLeft = s0 + (e.clientX - x0) * k;
						};
						const soltar = () => {
							bar.classList.remove("arrastrando");
							th.removeEventListener("pointermove", mov);
							th.removeEventListener("pointerup", soltar);
							th.removeEventListener("pointercancel", soltar);
						};
						th.addEventListener("pointermove", mov);
						th.addEventListener("pointerup", soltar);
						th.addEventListener("pointercancel", soltar);
					}}
				/>
			</div>
			<button
				type="button"
				className="rp-hbtn"
				aria-label="Ver columnas de la derecha"
				ref={der}
				onClick={() => mover(paso())}
			>
				›
			</button>
		</div>
	);
}
