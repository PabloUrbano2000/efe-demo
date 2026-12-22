# Solicitudes – Balas de plata

Reportería para gerencia sobre el Excel "balas de plata" de Efectibank: Detalle de solicitudes, Resumen ejecutivo, Constructor de Reportes, Tareas y Glosario, con acceso por usuario (o correo) y contraseña. El Excel se carga desde el sitio con "Cargar Archivo" (solo administradores).

TanStack Start sobre Cloudflare Workers (desplegado con SST) y Postgres en Neon con Drizzle. Las decisiones de diseño y el modelo de datos están en [CLAUDE.md](CLAUDE.md).

## Puesta en marcha

1. `npm install`
2. Copia `.env.example` a `.env.local` y completa `DATABASE_URL` con la conexión de Neon. Las credenciales de Cloudflare (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_DEFAULT_ACCOUNT_ID`) van en `.env`.
3. `npm run db:migrate` para crear las tablas.
4. Crea la cuenta maestra: `npm run db:root`. Su usuario es `admin` y la contraseña se genera y se muestra una sola vez: guárdala en un gestor de contraseñas.
5. Levanta el sitio (ver abajo) y carga el Excel con "Cargar Archivo".

No subas Excel reales al repositorio: tienen datos del banco.

## Levantar el sitio en local

```sh
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_Database="<el mismo valor que DATABASE_URL>"
npx sst dev --stage dev
```

Queda en http://localhost:3000. `npm run dev` solo no sirve: sin SST no hay configuración de Workers y todas las páginas dan 404. No escribas la conexión en un archivo; expórtala en la terminal.

## Scripts

Todos los de base de datos leen `DATABASE_URL` de `.env.local` (y si no está, de `.env`), salvo que se corran con `db:stage`.

### Desarrollo y calidad

| Script | Qué hace |
|---|---|
| `npm run check` | Biome: lint y formato. Para corregir: `npx biome check --write <archivos>`. |
| `npm run lint` / `npm run format` | Solo lint o solo formato. |
| `npm run build` | Compila el sitio (lo hace también el despliegue). |
| `npx tsc --noEmit` | Revisa los tipos (no tiene script propio). |

### Base de datos

| Script | Qué hace |
|---|---|
| `npm run db:estado` | Muestra las tablas con cuántas filas tienen, los enums y las migraciones aplicadas. Solo lee. |
| `npm run db:migrate` | Aplica las migraciones pendientes de `src/db/migrations/`. |
| `npm run db:generate -- --name <cambio>` | Genera una migración a partir de los cambios en `src/db/schema.ts`. Nunca se escriben migraciones a mano ni se usa `push`; revisa con `npx drizzle-kit check`. |
| `npm run db:studio` | Abre Drizzle Studio para mirar la base. |
| `npm run db:importar -- <ruta.xlsx> [--revisar]` | Carga el Excel desde la terminal. Solo agrega lo que falta: no actualiza ni borra (para eso está "Cargar Archivo" en el sitio). Con `--revisar` solo lee el archivo y muestra lo que cargaría. |

### Usuarios

Se entra con el **usuario** (por ejemplo `nestor.castillo`) o con el **correo**, si lo tiene, y la contraseña. Hay tres roles:

- **Cuenta maestra** (`root`): el usuario `admin`. Hay una sola, puede todo y gestiona a todos. Nadie más la puede editar, bloquear ni resetear; su rol y estado no cambian.
- **Administrador**: ve todo, carga el Excel y gestiona usuarios (menos la cuenta maestra).
- **Lector**: ve las pestañas, la ficha y descarga Excel.

| Script | Qué hace |
|---|---|
| `npm run db:root` | Crea la cuenta maestra (usuario `admin`, sin correo) con una contraseña generada al azar que se muestra una sola vez. Si ya existe, no hace nada. |
| `npm run db:usuario -- <usuario> <Nombre> <Apellido> [admin\|lector] [correo]` | Crea un usuario (por defecto lector). El correo es opcional. Genera una contraseña y la muestra una sola vez. |
| `npm run db:contrasena -- <usuario o correo>` | Asigna una contraseña a un usuario que ya existe, también a la cuenta maestra si se perdió la suya. La pide dos veces sin mostrarla, la guarda y cierra las sesiones abiertas de ese usuario. Si estaba bloqueado, sigue bloqueado (se activa en Usuarios). |

Para usar una contraseña elegida en vez de una generada en `db:usuario`, o para correr `db:contrasena` sin una terminal interactiva, pásala en la variable `CONTRASENA` (mínimo 8 caracteres). No va como argumento, para que no quede en el historial ni en la lista de procesos, y el script no la muestra:

```sh
CONTRASENA='…' npm run db:usuario -- ana.perez Ana Pérez lector ana@efectibank.com
```

En el sitio, la pantalla Usuarios crea usuarios (sugiere el usuario a partir del nombre), los edita, bloquea y resetea contraseñas. Cada uno cambia la suya en Mi perfil.

### Contra otro stage (producción)

`npm run db:stage -- <stage> <script> [-- argumentos]` corre `db:estado`, `db:migrate`, `db:importar`, `db:root`, `db:usuario` o `db:contrasena` contra la base de ese stage de SST. La conexión sale del secreto `DatabaseUrl` del stage; no se escribe en ningún archivo ni se muestra.

```sh
npm run db:stage -- production db:estado
npm run db:stage -- production db:migrate
npm run db:stage -- production db:root
npm run db:stage -- production db:usuario -- ana.perez Ana Pérez lector
npm run db:stage -- production db:contrasena -- admin
```

Antes de migrar producción, mira el estado con `db:estado`.

## Desplegar

```sh
npx sst deploy --stage production
```

Despliega lo que hay en la carpeta, esté o no en un commit. Si la versión trae una migración nueva, aplícala antes con `npm run db:stage -- production db:migrate`. Después del despliegue, recarga el sitio por completo (Cmd+Shift+R) para no quedarte con CSS viejo.

La conexión de cada stage se define una vez con `npx sst secret set DatabaseUrl "postgresql://…" --stage <stage>`.
