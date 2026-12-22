# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Qué es

**Solicitudes – Balas de plata (Efectibank)**: reportería para gerencia sobre el Excel "balas de plata" que el equipo llena a mano (el sistema real es un monolito sin API: no proponer sincronización, scraping ni correo). La web debe quedar **idéntica** al dashboard original (`efectibank-reporteria-excel-v2`, artifact de claude.ai), con solo lo que ese dashboard muestra; lo único que se agrega es una ficha al seleccionar una solicitud. También se espera que Claude en Chrome lea el sitio y resuma, por eso las vistas usan tablas HTML con `caption`, `<title>` descriptivo y el estado en la URL.

## Modelo de dominio

Copia columna por columna del Excel, en `src/db/schema.ts`:

- **`registros`** (hoja Reqs_instalados_V1): una fila por solicitud × equipo, clave `id_solicitud_equipo` (SOLEQ_…). La web lo llama "registro"; una solicitud (`solicitud`) puede tener varios.
- **`tareas`** (hoja Tareas): clave `id_tarea` (TAR_…). `id_solicitud_equipo` es opcional: una tarea sin registro es una iniciativa o un tema nuevo, y si además no tiene solicitud cuenta como "Tareas sin SOL". Nunca descartarlas ni esconderlas por no tener registro.
- **`listas`** (hoja Listas), **`glosario`** (hoja Glosario: estado, descripción y orden; el orden de la hoja es el recorrido) y **`cargas`** (qué archivo se cargó y cuándo). Un Excel sin hoja Glosario se carga igual y no toca el glosario.
- **`usuarios`** (nombre, apellido, usuario como `nestor.castillo` y correo opcional, los dos únicos y en minúsculas, al menos uno de los dos; hash de contraseña, rol `root`|`admin`|`lector`, estado `activo`|`bloqueado`) y **`sesiones`** (SHA-256 del token de la cookie y vencimiento). No se borran usuarios: se bloquean.
- Los textos se guardan tal cual (también "-", que la web muestra distinto de una celda vacía); fechas y flags con su tipo (Si/No, también 1/0; "-" = null).
- "Cargar Archivo" (en el encabezado) es una sincronización manual, solo para administradores: el navegador lee el Excel (lector compartido en `src/lib/excel-balas.ts`), `compararExcel` lo compara con la base y el modal `Sincronizar.tsx` muestra registros/tareas nuevos y campos que cambian (antes → después); nada cambia hasta "Aplicar cambios" (`cargarExcel`, en `src/server/sincronizar.ts`), que agrega lo nuevo y actualiza solo lo que cambió. **Nunca elimina**: que falte una fila en el Excel no es un error (pueden haberlo limpiado); se informa como "solo en la base" y se mantiene. Dar de baja es un cambio de estado: `flag_eliminado` en Sí (o 1) aparece como "pasa a eliminado" y se guarda como actualización; al quitarlo, "se reactiva". No agregar una opción de borrar. Si otra persona cargó un archivo mientras tanto, no se aplica y pide volver a cargar. `npm run db:importar` (terminal) solo agrega lo que falta.
- El gráfico "Pases a producción por mes" del Resumen (sobre `fecha_produccion`) va; no agregar pases a producción como tabla o calendario aparte.

## Mapa de la app

| Ruta | Qué hace | Servidor |
|---|---|---|
| `/` | Detalle de solicitudes (idéntico a la web original): titular, columnas visibles, fechas en el reporte, tabla de 300 filas con sus tareas; panel de filtros a la derecha (búsqueda y segmentación); Cargar Archivo en el encabezado | `src/server/balas.ts` (`obtenerDetalle`, `cargarExcel`) |
| `/resumen` | Resumen ejecutivo (idéntico a la web original): registros por estado de hoy, pases a producción por mes (24 meses), registros por equipo y estado, por proyecto y top 10 solicitantes; mismos filtros del panel. Gráficos SVG con `d3-scale` en `Graficos.tsx` | `obtenerResumen` en `src/server/balas.ts` |
| `/constructor` | Constructor de Reportes (idéntico a la web original): predeterminados "Reportes Producción" y "Reporte iniciativas" (no se editan), "+ Crear reporte" guarda los filtros del panel con las columnas visibles; Mis reportes en localStorage (`bp-reportes`) de cada navegador, con guardar filtros / guardar como nuevo / eliminar. El armado de consultas Y/O/Y NO del original está oculto allí y no se portó | `obtenerDetalle` (mismas filas que Detalle) |
| `/glosario` | Glosario (vista de referencia "Vista Glosario"): los estados de la hoja Glosario por fases (Ingreso, Pausa o cierre, Construcción y pruebas, Salida), cada uno con su paso, descripción y cuántos registros están hoy en él (toda la hoja, sin filtros); búsqueda (`gq`), "Ver N en Detalle" (suma Estado = ese estado a los filtros) y aparte "Sin estado" y los estados que no están en la hoja. Sin panel de filtros ni Descargar Excel. El (i) junto al estado en Detalle y Constructor (`EstadoConInfo.tsx`) muestra la descripción y "Ver glosario" (`gsel` resalta el estado al llegar). CSS literal de la referencia en `src/styles/reporteria-glosario.css` | `obtenerGlosario` en `src/server/balas.ts`; descripciones en `obtenerDetalle` |
| `/tareas` | Tareas Solicitudes (idéntico a la web original): todas las filas de la hoja Tareas, tengan o no registro; vistas Todas / Con SOL / Tareas sin SOL / Pendientes, búsqueda, orden y el panel propio "Filtros de tareas" (Equipo, Estado, Responsable, Fecha fin) en parámetros `t*` de la URL. Los filtros de solicitudes no se aplican aquí | `obtenerTareas` en `src/server/balas.ts` |

**Acceso** (no está en el original; se guía por la gestión de usuarios de ALSI): se entra con usuario o correo (si tiene "@" es correo) y contraseña; todas las pestañas cuelgan del layout `src/routes/_sesion/` (sin sesión → `/login?volver=…`). Tres roles: **root** es la cuenta maestra (usuario `admin`, una sola, creada con `db:root`): puede todo lo de admin y solo ella se modifica a sí misma (el servidor rechaza editarla o resetearla desde otra cuenta; su rol y estado no cambian, y la pantalla no ofrece asignar root); **admin** ve todo, carga el Excel y gestiona usuarios; **lector** ve las pestañas, la ficha y descarga Excel (no ve "Cargar Archivo" ni puede arrastrar el archivo). Menú del usuario en el encabezado (`MenuUsuario` en `Cuenta.tsx`): Mi perfil y contraseña (`/perfil`, para los dos), Usuarios (`/usuarios`, solo admin: crear con contraseña generada que se muestra una vez, editar nombre/correo/rol/estado, bloquear, resetear contraseña; siempre queda un admin activo y nadie se quita el rol ni se bloquea a sí mismo) y Cerrar sesión. Sesión de 12 horas en la cookie httpOnly `bp_sesion`; bloquear, resetear o cambiar la contraseña cierra las sesiones de ese usuario (cambiar la propia conserva la de ese navegador).

**Ficha** (lo único que no está en el original): el número de solicitud en las tablas de Detalle, Constructor y Tareas abre un panel lateral (`<dialog>`, parámetro `sol` en cualquier pestaña; se cierra con ✕, Escape, Atrás o tocando fuera). Muestra arriba los datos que comparten sus registros (usuario, área, negocio, proyecto, resumen) y, por cada registro/equipo, estado, recorrido de fechas, comunicación, comité, comentario y sus tareas; al final las tareas con esa solicitud que no quedaron en ningún registro. `src/components/reporteria/Ficha.tsx` (`FichaAbierta` va en `Marco`), datos de `obtenerFicha` en `src/server/balas.ts`.

"Descargar Excel" baja lo de la pestaña abierta con todas sus filas filtradas (no solo las 300 de la tabla): Detalle y Constructor una hoja con tabla filtrable, Resumen un libro con selectores, fórmulas y gráficos, Tareas sus columnas. El libro lo arma en el navegador el código del original copiado literal en `src/lib/excel/original/` (no editar a mano; `exportar.js` va envuelto en `crearLibros`, que recibe lo que antes leía de `window`); `src/lib/excel/descargar.ts` lo conecta y cada ruta le pasa su fuente a `Marco` (`fuenteExcel`), con las filas de `obtenerFilasExcel`.

Código: vistas en `src/routes/` con `src/components/reporteria/` (`Marco`: encabezado, pestañas, Cargar Archivo y panel de filtros; `busqueda.ts`: parámetros de URL comunes); reglas portadas del original en `src/lib/balas.ts` (nombres de campo del original: `id_solicitud`, `dirigido`, `fecha_tentativa_producción`…); datos y cálculo en `src/server/balas.ts`.

## Patrones a seguir

- Estado de la vista en search params validados con Zod (`.default().catch()`): `q`, `colf`, `fechaop`, `ord`, `cols` (solicitudes), `rep` (reporte del Constructor), `sol` (ficha abierta), `t*` (filtros de tareas), `gq`/`gsel` (búsqueda y estado resaltado del Glosario, no pasan a otras pestañas). Un número escrito a mano en la URL (`?sol=35119`) se acepta: `textoUrl` en `src/lib/balas.ts`. Las pestañas conservan la URL al cambiar, sin los valores por defecto.
- Búsqueda y cálculo en el servidor; el cliente solo muestra.
- Toda función de servidor que toca datos va con `conSesion("lector" | "admin", async (db, usuario) => …)` de `src/server/acceso.ts` (en vez de `conDb`): sin sesión responde con un redirect a `/login` y con rol insuficiente con el error `SIN_PERMISO`. Ocultar un botón no basta; el servidor es el que decide. `acceso.ts` es solo de servidor: se usa dentro de los handlers y nunca se importa desde componentes; lo que comparten navegador y servidor (roles, esquemas de los formularios, mensajes) va en `src/lib/cuenta.ts`. Las mutaciones desde el cliente se llaman con `useServerFn` para que un redirect por sesión vencida lleve al login.
- Contraseñas con PBKDF2-SHA256 de Web Crypto (`src/lib/contrasena.ts`, 100.000 iteraciones, el máximo de Workers), no bcryptjs: en el plan gratuito de Workers una petición tiene ~10 ms de CPU. El hash guarda su formato e iteraciones.
- Diseño: el CSS de la web original está copiado literal en `src/styles/reporteria.css` (no editar a mano); los ajustes van en `src/styles/reporteria-app.css`. Se copian también el marcado y las clases del original (`rp-*`, `sg-*`, `rb-*`, `ts-*`). Ante la duda, mirar el original y no inventar diseño.
- Tailwind solo aporta su base (preflight, con `box-sizing` corregido en `reporteria-app.css`) y la clase `sr-only`.

## Datos

- La app lee solo de Postgres.
- Migraciones: `inicial` (20261222174512), con `registros`, `tareas`, `listas` y `cargas`; `glosario` (20261222184650); `usuarios` (20261222192340), con `usuarios` y `sesiones`; `usuario_y_root` (20261222200240): rol root, columna `usuario` y correo opcional. Que haya una sola cuenta root lo cuidan `db:root` y el servidor, no la base (un índice parcial sobre el valor nuevo del enum no se puede crear en la misma migración). El 2026-12-22 se purgó la base de dev y se reemplazaron las migraciones anteriores (incluidas las de la ticketera vieja) por esta; una base que tenga aplicadas las antiguas hay que purgarla antes de `db:migrate`.
- `npm run db:importar -- <ruta.xlsx> [--revisar]`: carga el Excel en `registros`, `tareas`, `listas` y `glosario` desde la terminal (idempotente; `--revisar` solo lee y lista observaciones). No subir Excel reales al repo: tienen datos del banco.

## Pendiente / abierto

- Producción: app SST `efe-dashboard`, stage `production`, desplegada en Cloudflare (2026-12-22) con su propia base Neon, ya migrada; la carga inicial del Excel se hace desde "Cargar Archivo" del sitio. Los secretos de SST son por app y stage: tras renombrar la app (antes `efe-ticketera`), `dev` necesita `npx sst secret set DatabaseUrl … --stage dev` otra vez, y lo desplegado con el nombre viejo quedó sin uso en Cloudflare. El secreto de producción usa el host `-pooler` (conviene la conexión directa con Hyperdrive) y `protect` está en `false`.
- Producción y acceso: producción ya tiene un admin que entra con su correo (creado antes de existir el usuario; se le pone uno en Usuarios). Para la versión con cuenta maestra: `npm run db:stage -- production db:migrate`, desplegar, y `npm run db:stage -- production db:root`, que muestra la contraseña: debe correrlo la persona en su terminal, no Claude, para que no quede en la conversación. En dev, `npm run db:root`.
- Workers está en el plan gratuito (~10 ms de CPU por petición): el login (PBKDF2, ~17 ms en un Mac) y la comparación del Excel pueden pasarse. Si en producción aparece el error 1102, pasar a Workers Paid o bajar las iteraciones.
- Sin límite de intentos de login ni recuperación de contraseña por correo (la resetea un admin).
- No hay tests.
- Al terminar una funcionalidad, actualizar las secciones de arriba (mapa, modelo, pendientes) en el mismo commit.

## Stack

TanStack Start (React 19, file-based routing in `src/routes/`) deployed to Cloudflare Workers via SST (`sst.config.ts`) + `@cloudflare/vite-plugin`. Don't add a `wrangler.jsonc`: SST refuses to deploy if one exists and passes its own via `SST_WRANGLER_PATH` (`vite.config.ts`). Cloudflare credentials (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_DEFAULT_ACCOUNT_ID`) live in `.env`, which SST loads automatically. Drizzle ORM on Postgres (`pg`), Tailwind v4 (base only), `d3-scale` for charts, ExcelJS + JSZip to read the Excel in the browser, Zod 4. Package manager is **npm**.

## Commands

La referencia de scripts para personas (puesta en marcha, usuarios, producción) está en `README.md`; si cambias un script, actualiza los dos.

- `npx sst dev --stage dev`: dev server with SST bindings (sets `SST_WRANGLER_PATH`). Plain `npm run dev` serves 404s because there is no local wrangler config. Wrangler now refuses to start without `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_Database` in the environment: export it with the same value as `DATABASE_URL` from `.env.local` (don't write it to a file).
- `npm run check`: Biome lint + format check (use `npx biome check --write <files>` to fix)
- `npx tsc --noEmit`: typecheck (there is no script for it)
- `npm run db:generate -- --name <cambio>` / `db:migrate` / `db:studio`: Drizzle Kit; reads `DATABASE_URL` from `.env.local` then `.env`. Schema changes always go through a generated migration in `src/db/migrations/` (never `push`, never hand-written SQL); check with `npx drizzle-kit check`.
- `npm run db:estado`: muestra tablas, filas y migraciones de la base (solo lee).
- `npm run db:root`: crea la cuenta maestra (usuario `admin`, rol root) con una contraseña generada de 20 caracteres que muestra una sola vez; si ya existe, no hace nada.
- `npm run db:usuario -- <usuario> <Nombre> <Apellido> [admin|lector] [correo]`: crea un usuario y muestra su contraseña generada una sola vez; con la variable `CONTRASENA` usa esa (no se muestra).
- `npm run db:contrasena -- <usuario o correo>`: asigna una contraseña a un usuario que ya existe (la pide dos veces sin mostrarla, o la toma de `CONTRASENA`) y cierra sus sesiones. Como `password:hash` de ALSI, pero la guarda directo.
- `npm run db:stage -- <stage> <db:estado|db:migrate|db:importar|db:root|db:usuario|db:contrasena> [-- args]`: corre ese script contra la base del stage, con la conexión del secreto `DatabaseUrl` de SST (no se escribe en archivos). Para producción: `db:estado` primero, luego `db:migrate`.
- `npx sst deploy --stage dev|production`: deploy to Cloudflare via SST (`sst.config.ts`). Outward-facing; ask before running.
- There is no test framework set up yet.

## Conventions

- Import from `src` via the `#/` alias (`#/components/reporteria/Marco`, `#/db/schema`).
- Biome is the source of truth for style: **tabs, double quotes**. Much of the scaffold code (single quotes, 2-space indent) hasn't been formatted yet, so run Biome on files you touch and don't copy the scaffold's style.
- `src/routeTree.gen.ts` is generated by the router plugin (dev/build). Never edit it by hand.
- Write user-facing UI text and code comments in **Spanish**.

## Runtime gotchas

- Server code runs on the Cloudflare Workers runtime (`nodejs_compat`), not Node. Check that Node-only APIs/packages work there before using them.
- DB access goes through `createServerFn` handlers wrapped in `conDb(async (db) => …)` from `#/db`, which opens and closes one connection per call (Workers can't share connections across requests). Never import `#/db` into client-only code.
- Database is Neon Postgres. Locally `DATABASE_URL` comes from `.env.local` (see `.env.example`); deployed, from the SST secret `DatabaseUrl` → Hyperdrive `Database` (`sst.config.ts`), read in `src/env.ts` via `Resource.Database.connectionString`. Set it per stage with `npx sst secret set DatabaseUrl "postgresql://…" --stage dev`.
- The schema lives in `src/db/schema.ts`; migrations in `src/db/migrations/` (timestamp prefix).
