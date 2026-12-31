# Marketing Screenshots — VitalSync

## ¿Para qué sirve?

Este flujo automatiza capturas de pantalla consistentes de VitalSync para uso en:

- landing
- documentación
- redes sociales
- material comercial

## Variables requeridas

Defínelas en `apps/web/.env.local` o en tu entorno:

```env
VITALSYNC_E2E_BASE_URL=https://vitalsyncapp.cloud
VITALSYNC_E2E_EMAIL=
VITALSYNC_E2E_PASSWORD=
VITALSYNC_E2E_TENANT_SLUG=
VITALSYNC_E2E_LOCATION_SLUG=
```

## Ejecución

Desde la raíz del monorepo:

```bash
pnpm --filter web screenshots:marketing
```

Modo visible (headed):

```bash
pnpm --filter web screenshots:marketing:headed
```

Modo debug:

```bash
pnpm --filter web screenshots:marketing:debug
```

## Salida

Las capturas se guardan en:

- `apps/web/public/marketing/screenshots/desktop/`
- `apps/web/public/marketing/screenshots/mobile/`

## Buenas prácticas para usuario demo

- Usa un usuario demo sin datos sensibles.
- No ejecutes el flujo con cuentas productivas.
- Evita usuarios con datos personales reales visibles.
- Mantén `VITALSYNC_E2E_TENANT_SLUG` y `VITALSYNC_E2E_LOCATION_SLUG` apuntando a un tenant demo estable.

## Notas

- Si una ruta no está disponible o redirige a login, se registra como fallida y el flujo continúa.
- El helper intenta ocultar overlays/modales y campos sensibles antes de capturar.
