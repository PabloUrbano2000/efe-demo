# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

**Ticketera EFE**: seguimiento de requerimientos para la gerencia de QA de requisitos. Reemplaza un Excel que se llena a mano (el sistema real es un monolito sin API: no proponer sincronización, scraping ni correo). Soporte registra cada solicitud a mano al crearla en el monolito, así que el alta tiene que ser rápida. Es reportería para gerencia: también se espera que Claude en Chrome lea el sitio y resuma, por eso las vistas usan tablas HTML semánticas con `caption`, `<title>` descriptivo y todo el estado en la URL.

## Modelo de dominio

- **Solicitud** (`solicitudes`): código + nombre (únicos juntos), fecha de ingreso, proyecto (lista `PROYECTOS` en `src/lib/tickets.ts`), solicitante (catálogo `solicitantes`, se desactiva en vez de borrar) y una nota general. La URL usa `clave` (`/solicitud/31773-ab12c`, de `idDeTicket`), que no cambia al editar.
- **Frente** (`frentes`): una solicitud se reparte en áreas (`AREAS`: BI, Desarrollo, Procesos, BT); cada una avanza por su cuenta. Estado: en-curso | atendido | no-prd | desestimado. Etapa: en-cola → desarrollo → pruebas → terminado → producción (null = histórico sin etapa, "Etapa sin registrar"). Cada frente tiene **un solo comentario** que se reemplaza al guardar (`nota`, `notaAutor`, `notaFecha`).
- **Novedades** (`novedades`): registro de cada cambio por frente. Ya no se muestra como bitácora en lista/ficha/panel; solo alimenta `/actividad`. No reintroducir la bitácora en la UI.
- En las vistas, `src/server/tickets-data.ts` arma todo como `Ticket` (tipos en `src/lib/tickets.ts`, compartidos cliente/servidor).
- Se quitaron a propósito los pases a producción (tabla, calendario, hoja del Excel). No reintroducirlos.
- Sin autenticación: los cambios se firman con un nombre guardado en localStorage (`src/lib/firma.ts`).

## Mapa de la app

| Ruta | Qué hace | Servidor |
|---|---|---|
| `/` | Lista paginada (50/100/200) con filtros `q`, `estado`, `area`, `proyecto`, `pagina`; alta (`FormularioSolicitud`) y avance por área en panel lateral (`GestionarFrente`, abierto por `?sol=&frente=`) | `src/server/tickets.ts` (`buscarTickets`, `crearTicket`, `editarTicket`, `eliminarTicket`, `gestionarFrente`) |
| `/solicitud/$id` | Ficha en dos columnas: avance por área + tarjeta con los datos del requerimiento | `obtenerTicket` |
| `/resumen` | Resumen gerencial `?desde=YYYY-MM&hasta=YYYY-MM&area=&proyecto=`; botón "Descargar Excel" (ExcelJS en el navegador, import dinámico, `src/lib/excel-resumen.ts`) | `src/server/resumen.ts` |
| `/actividad` | Cambios recientes (desde `novedades`) por fechas y área | `src/server/vistas.ts` |
| `/depurar` | Áreas en curso del histórico sin etapa, de la más antigua a la más reciente, para completarlas | `src/server/vistas.ts` |
| `/cargar` | Carga por CSV (formato del Excel + columna "Etapa"): primero revisa sin escribir, luego registra todo junto; solo crea, lo existente se omite | `src/server/carga.ts`, `src/lib/carga.ts`, `src/lib/csv.ts` |

Componentes propios en `src/components/ticketera/`. `src/components/ui/` es shadcn: esos archivos importan `cn` del paquete npm `cn` a propósito, no cambiarlo.

## Patrones a seguir

- Estado de la vista en search params validados con Zod (`.default().catch()`), no en estado local. Los paneles también se abren por URL.
- Búsqueda y cálculo en el servidor; el cliente solo muestra.
- Catálogos (solicitantes, etc.) se exponen por server fn (`src/server/catalogos.ts`), no como constante importada en el cliente.
- Diseño: paleta EFE (marino `#002849`, azul `#0071ce`, azul-hondo `#005fae`, gris texto `#5b7082`), Poppins, mobile first. El **punto amarillo** `#fcd700` marca "En curso" y la etapa actual; no usarlo como decoración. Los desplegables usan `Desplegable.tsx` (misma flecha que el selector de solicitante).
- Toasts de sonner arriba al centro (abajo tapaban el botón de enviar en móvil).

## Datos

- La app lee solo de Postgres. `ticketera-demo.csv` (separador `;`, comentarios multilínea) solo alimenta `npm run db:seed`. Filas con igual Código+Nombre = una solicitud; cada "Dirigido" es un frente; Estado vacío = en curso; comentario idéntico en todas las áreas = nota general.
- Migraciones hasta hoy: `inicial`, `nota_por_area`.

## Pendiente / abierto

- Confirmar con el usuario si el proyecto "Demanda" sigue en `PROYECTOS` (se mantuvo por los históricos).
- No hay autenticación, tests ni despliegue a producción verificado.
- Al terminar una funcionalidad, actualizar las secciones de arriba (mapa, modelo, pendientes) en el mismo commit.

## Stack

TanStack Start (React 19, file-based routing in `src/routes/`) deployed to Cloudflare Workers via SST (`sst.config.ts`) + `@cloudflare/vite-plugin`. Don't add a `wrangler.jsonc`: SST refuses to deploy if one exists and passes its own via `SST_WRANGLER_PATH` (`vite.config.ts`). Cloudflare credentials (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_DEFAULT_ACCOUNT_ID`) live in `.env`, which SST loads automatically. Drizzle ORM on Postgres (`pg`), shadcn/ui (new-york, zinc) on Tailwind v4, TanStack Form, Zod 4. Package manager is **npm** (use `npx shadcn@latest add <component>`, not the `pnpm dlx` shown in `.cursorrules`/README).

## Commands

- `npx sst dev --stage dev`: dev server with SST bindings (sets `SST_WRANGLER_PATH`). Plain `npm run dev` serves 404s because there is no local wrangler config.
- `npm run check`: Biome lint + format check (use `npx biome check --write <files>` to fix)
- `npx tsc --noEmit`: typecheck (there is no script for it)
- `npm run db:generate -- --name <cambio>` / `db:migrate` / `db:studio`: Drizzle Kit; reads `DATABASE_URL` from `.env.local` then `.env`. Schema changes always go through a generated migration in `src/db/migrations/` (never `push`, never hand-written SQL); check with `npx drizzle-kit check`.
- `npm run db:seed`: idempotent initial load (solicitantes catalog + `ticketera-demo.csv` history) via tsx.
- `npx sst deploy --stage dev|production`: deploy to Cloudflare via SST (`sst.config.ts`). Outward-facing; ask before running.
- There is no test framework set up yet.

## Conventions

- Import from `src` via the `#/` alias (`#/components/ui/button`, `#/db/schema`). Prefer `#/` over the `@/` alias, which also exists in tsconfig.
- Biome is the source of truth for style: **tabs, double quotes**. Much of the scaffold code (single quotes, 2-space indent) hasn't been formatted yet, so run Biome on files you touch and don't copy the scaffold's style.
- `src/routeTree.gen.ts` is generated by the router plugin (dev/build). Never edit it by hand.
- Write user-facing UI text and code comments in **Spanish**.

## Runtime gotchas

- Server code runs on the Cloudflare Workers runtime (`nodejs_compat`), not Node. Check that Node-only APIs/packages work there before using them.
- DB access goes through `createServerFn` handlers wrapped in `conDb(async (db) => …)` from `#/db`, which opens and closes one connection per call (Workers can't share connections across requests). Never import `#/db` into client-only code.
- Database is Neon Postgres. Locally `DATABASE_URL` comes from `.env.local` (see `.env.example`); deployed, from the SST secret `DatabaseUrl` → Hyperdrive `Database` (`sst.config.ts`), read in `src/env.ts` via `Resource.Database.connectionString`. Set it per stage with `npx sst secret set DatabaseUrl "postgresql://…" --stage dev`.
- The schema lives in `src/db/schema.ts`; migrations in `src/db/migrations/` (timestamp prefix).
