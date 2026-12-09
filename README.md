# NEXORA

NEXORA es una aplicación en desarrollo para administrar proveedores de IA, agentes, workflows y servidores MCP. No se considera lista para producción. Revisa las limitaciones de seguridad y configuración antes de usarla con datos o código de terceros.

## Requisitos

- Node.js 20 o posterior y npm
- Una clave API de Anthropic, OpenAI o Gemini para generación de IA y embeddings
- Para MCP STDIO: el bridge local, un ejecutable absoluto y una definición autorizada localmente

## Instalación limpia

```bash
cp .env.example .env
# Edita .env: genera JWT_SECRET, ENCRYPTION_KEY, BRIDGE_TOKEN y ADMIN_PASSWORD únicos
npm --prefix backend ci
npm --prefix backend run seed
npm --prefix frontend ci
npm --prefix bridge ci
npm run build
```

El backend aplica automáticamente las migraciones SQLite versionadas de `backend/drizzle` al arrancar. `npm --prefix backend run seed` agrega los datos iniciales y crea el administrador solo si existen `ADMIN_EMAIL` y `ADMIN_PASSWORD`. Las contraseñas se almacenan con bcrypt. El registro público está deshabilitado por defecto, también en Compose; para habilitarlo explícitamente define `ALLOW_PUBLIC_REGISTRATION=true`. Las cuentas registradas reciben el rol `viewer`, que no puede acceder a las APIs de producto ni al WebSocket. La pantalla informa que la cuenta espera aprobación; un owner o admin puede asignar viewer/developer en Ajustes → Cuentas y permisos. No habilites el registro en un despliegue público sin implementar aislamiento por organización.

## Variables

Copia los valores de `.env.example` y usa secretos distintos para JWT, cifrado de claves y el token del bridge. Configura `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` o `GEMINI_API_KEY` para activar esos proveedores. Sin credenciales, la generación de texto y los embeddings fallan con un error explícito. No se devuelve contenido o vector ficticio fuera de tests.

El frontend se conecta al backend por defecto. Los mocks se pueden activar para desarrollo visual con `VITE_USE_MOCK=true`; no son el modo predeterminado.

## Desarrollo

```bash
npm run dev:backend
npm run dev:frontend
npm run dev:bridge
```

Para levantar el stack local en Docker, copia y completa los secretos de `.env.example` y ejecuta:

```bash
docker compose up --build
```

Compose requiere `ENCRYPTION_KEY`, `JWT_SECRET` y `ADMIN_PASSWORD`; crea esa cuenta inicial. El registro de cuentas está apagado por defecto. Para habilitarlo solo en un entorno controlado, define `ALLOW_PUBLIC_REGISTRATION=true`; las cuentas nuevas quedan pendientes como `viewer` hasta que un owner o admin les asigne un rol en Ajustes → Cuentas y permisos. El stack publica la UI en `http://localhost` y la API en `http://localhost:3001`.

## Verificación

```bash
npm run build
npm run test:frontend
npm run test:backend
npm run test:bridge
```

CI ejecuta build, las tres suites y auditorías estrictas de dependencias. No silencia fallos.

## MCP Bridge

El bridge solo inicia servidores STDIO completos incluidos por el operador en `NEXORA_MCP_SERVERS`, con id, nombre, ejecutable absoluto, argumentos, cwd y entorno fijados. El backend envía el mismo `BRIDGE_TOKEN`; autoriza explícitamente los directorios con `--allow-dir`. La configuración de cada servidor debe coincidir exactamente con la lista local, y sus rutas reales se resuelven antes de iniciar el proceso. Esta lista blanca no inspecciona ni fija por sí sola la versión o el contenido de un paquete: fija la ruta ejecutable y sus argumentos configurados. Fija también la versión del paquete o la imagen y su digest, y verifica su origen antes de autorizarlo. La validación realiza handshake MCP, consulta `tools/list` y registra las herramientas reales. Las llamadas se exponen por `POST /v1/mcp/servers/:id/tools/:toolName/call`.

Los argumentos de los servidores MCP configurados por el operador son visibles para developers en `GET /mcp/servers` y pueden contener datos sensibles como tokens si se incluyen como argumentos. No guardes credenciales en `args`; pásalas mediante variables de entorno. Los valores de `env` solo se exponen a owner/admin.

Solo está implementado el transporte MCP por STDIO. Los servidores `streamable-http` se rechazan explícitamente y no se conectan, aunque se puedan guardar en la configuración.

El endpoint de eventos `/ws` requiere una cuenta y un JWT vigente enviado como subprotocolo WebSocket (`nexora.bearer.<JWT>`); no admite tokens en la URL. El backend comprueba la expiración del token en cada evento y revalida en SQLite la cuenta, el rol y la organización cada 15 segundos; los eventos se enrutan solo a sockets de la organización destinataria. Las rutas de autenticación tienen límites separados por IP y, para login, por dirección de correo; cinco intentos por correo en 15 minutos pueden bloquear temporalmente el login de esa cuenta. Estos límites viven en memoria del proceso.

El backend no confía en cabeceras de proxy por defecto (`TRUST_PROXY=false`). El Docker Compose local fija `TRUST_PROXY=true` porque el backend solo publica su puerto en loopback y Nginx sobrescribe `X-Forwarded-For` con la IP cliente. En despliegues propios, habilita esta opción solo si el backend acepta conexiones exclusivamente desde un proxy confiable.

La lista blanca limita qué definiciones puede iniciar la API, pero no hace confiable el paquete aprobado ni comprueba su versión. El operador debe fijar y verificar el paquete, su versión y su origen. Para código de terceros usa un contenedor aislado sin red ni montajes sensibles. El confinamiento por directorios del bridge no reemplaza un aislamiento a nivel de sistema operativo.

## Estado y límites

- El chat solicita respuestas al proveedor configurado; sin credenciales, informa error.
- La búsqueda RAG requiere embeddings reales de OpenAI o Gemini.
- Los workflows ejecutan nodos de agente con el proveedor configurado y herramientas MCP de solo lectura. Los nodos MCP que requieran aprobación humana fallan explícitamente porque todavía no hay flujo de aprobación dentro de workflows.
- El transporte HTTP de servidores MCP y el aislamiento en contenedor no están implementados.
- Las pruebas de integración ejercitan handshake, listado y llamada de herramientas con un proceso fixture y con [1m@modelcontextprotocol/server-everything 1.0.0[0m, versión fijada del servidor oficial de terceros. No sustituyen verificaciones de despliegue con proveedores MCP externos adicionales.
- Todas las rutas de producto requieren cuenta autenticada y rol `owner`, `admin` o `developer`; `viewer` no puede leer datos del workspace ni recibir eventos en tiempo real. `developer` puede operar agentes, memoria, workflows y herramientas MCP, pero la configuración MCP solo muestra los nombres de variables de entorno, con valores vacíos; los canales de notificación y sus URLs quedan reservados a owner/admin. Owner y admin administran credenciales de proveedores, servidores MCP, configuración, auditoría y notificaciones. Admin puede asignar los roles viewer/developer; solo owner puede administrar roles owner/admin. Los cambios de rol se evalúan desde la base de datos en cada petición.

## Capturas

Capturas de la aplicación ejecutada localmente con el backend conectado y datos iniciales de demostración:

### Dashboard

![Dashboard de NEXORA](docs/screenshots/dashboard.png)

### Diseñador de workflows

![Diseñador visual de workflows de NEXORA](docs/screenshots/workflows.png)

MIT. Consulta [LICENSE](LICENSE).

