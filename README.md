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

El backend aplica automáticamente las migraciones SQLite versionadas de `backend/drizzle` al arrancar. `npm --prefix backend run seed` agrega los datos iniciales y crea el administrador solo si existen `ADMIN_EMAIL` y `ADMIN_PASSWORD`. Las contraseñas se almacenan con bcrypt. El registro público crea usuarios developer y no permite asignarse un rol privilegiado.

## Variables

Copia los valores de `.env.example` y usa secretos distintos para JWT, cifrado de claves y el token del bridge. Configura `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` o `GEMINI_API_KEY` para activar esos proveedores. Sin credenciales, la generación de texto y los embeddings fallan con un error explícito. No se devuelve contenido o vector ficticio fuera de tests.

El frontend se conecta al backend por defecto. Los mocks se pueden activar para desarrollo visual con `VITE_USE_MOCK=true`; no son el modo predeterminado.

## Desarrollo

```bash
npm run dev:backend
npm run dev:frontend
npm run dev:bridge
```

## Verificación

```bash
npm run build
npm run test:frontend
npm run test:backend
npm run test:bridge
```

CI ejecuta build, las tres suites y auditorías estrictas de dependencias. No silencia fallos.

## MCP Bridge

El bridge solo inicia servidores STDIO completos incluidos por el operador en `NEXORA_MCP_SERVERS`, con id, nombre, ejecutable absoluto, argumentos, cwd y entorno fijados. El backend envía el mismo `BRIDGE_TOKEN`; autoriza explícitamente los directorios con `--allow-dir`. La validación realiza handshake MCP, consulta `tools/list` y registra las herramientas reales. Las llamadas se exponen por `POST /v1/mcp/servers/:id/tools/:toolName/call`.

La lista blanca limita qué definiciones puede iniciar la API, pero no hace confiable el paquete aprobado. Fija paquete y versión. Para código de terceros usa un contenedor aislado sin red ni montajes sensibles. El confinamiento por directorios del bridge no reemplaza un aislamiento a nivel de sistema operativo.

## Estado y límites

- El chat solicita respuestas al proveedor configurado; sin credenciales, informa error.
- La búsqueda RAG requiere embeddings reales de OpenAI o Gemini.
- Los workflows ejecutan nodos de agente con el proveedor configurado y herramientas MCP de solo lectura. Los nodos MCP que requieran aprobación humana fallan explícitamente porque todavía no hay flujo de aprobación dentro de workflows.
- El transporte HTTP de servidores MCP y el aislamiento en contenedor no están implementados.
- Las pruebas de integración cubren el bridge con un proceso local MCP de prueba; no sustituyen verificaciones de despliegue con proveedores externos.

MIT. Consulta [LICENSE](LICENSE).

