import type { BetterAuthOptions } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";

// Política compartida por la configuración real y las pruebas de autenticación.
export const authSessionPolicy = {
  session: {
    // Consultar la sesión en la base de datos para detectar revocaciones sin
    // esperar a que expire una copia almacenada en la cookie.
    cookieCache: { enabled: false },
  },
  emailAndPassword: {
    enabled: true,
    revokeSessionsOnPasswordReset: true,
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/change-password") {
        // Es obligatorio incluso si un cliente omite el campo o envía false.
        // Better Auth invalida los tokens anteriores y emite una nueva cookie
        // para conservar el acceso únicamente en el dispositivo que lo solicita.
        return {
          context: {
            body: { ...ctx.body, revokeOtherSessions: true },
          },
        };
      }
    }),
  },
} satisfies BetterAuthOptions;
