# BelliSync

BelliSync es una plataforma SaaS para centros de estética, spas y negocios de bienestar. Este repositorio contiene una copia pública del código de la aplicación, preparada a partir de la versión de desarrollo del producto, sin datos de clientes, credenciales, respaldos, configuraciones de producción ni historial privado.

## Funcionalidades

- Agenda, reservas en línea y gestión de disponibilidad.
- Gestión de clientes, fichas, formularios y consentimientos editables.
- Servicios, personal, sedes, inventario, paquetes y punto de venta.
- Contabilidad, reportes y seguimiento de pagos.
- Personalización de marca por negocio y suscripciones.
- Integraciones de notificaciones y asistente de IA (requieren configuración propia).

## Arquitectura

Monorepo TypeScript con pnpm y Turborepo. La aplicación web utiliza Next.js y React, con servicios y paquetes compartidos, PostgreSQL/Drizzle, Redis y almacenamiento compatible con S3. La arquitectura multiempresa separa el acceso a los recursos por negocio.

## Desarrollo local

1. Instala Node.js conforme a `.nvmrc`, pnpm según `package.json` y Docker.
2. Instala dependencias: `pnpm install --frozen-lockfile`.
3. Copia `.env.example` a `.env` y `apps/web/.env.local.example` a `apps/web/.env.local`; configura valores exclusivamente de desarrollo y genera tus propios secretos. Las integraciones externas son opcionales y requieren claves propias.
4. Inicia los servicios locales con `docker compose -f infra/dev/docker-compose.yml up -d`.
5. Ejecuta las migraciones con `pnpm db:migrate` y arranca el entorno con `pnpm dev`.

Valida la configuración de base de datos, almacenamiento, autenticación, correo y WhatsApp antes de habilitar cualquier integración. No utilices credenciales de producción en entornos locales.

## Verificación

- `pnpm typecheck`
- `pnpm test`
- `pnpm build`

Esta copia pública no contiene la infraestructura de producción ni las correcciones de datos específicas de clientes. Las integraciones deben configurarse y verificarse en un entorno aislado. No está destinada a sustituir el despliegue privado de producción.

## Licencia

No se concede una licencia de código abierto por el solo hecho de publicar este repositorio. Los derechos del código y la marca se mantienen reservados salvo indicación expresa del titular; las dependencias de terceros conservan sus propias licencias.
