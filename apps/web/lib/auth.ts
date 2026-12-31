import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { oauthProvider } from "@better-auth/oauth-provider";
import { jwt } from "better-auth/plugins";
import {
  db,
  users,
  sessions,
  accounts,
  verifications,
  jwks,
  oauthClient,
  oauthAccessToken,
  oauthRefreshToken,
  oauthConsent,
} from "@vitalsync/db";
import { Resend } from "resend";
import { authSessionPolicy } from "./auth-session-policy";

const resend = new Resend(process.env.RESEND_API_KEY ?? "re_test");
const emailFrom = process.env.EMAIL_FROM ?? "BelliSync <noreply@vitalsync.app>";
const appUrl = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";

// Identificador del recurso MCP (RFC 8707). Fuente única de verdad: debe coincidir
// con validAudiences (abajo), el audience que verifica el resource server del MCP
// y el `resource` que anuncia /.well-known/oauth-protected-resource.
export const MCP_RESOURCE_URL =
  process.env.MCP_RESOURCE_URL ?? `${appUrl}/api/mcp/mcp`;

export const auth = betterAuth({
  ...authSessionPolicy,
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: users,
      session: sessions,
      account: accounts,
      verification: verifications,
      jwks,
      oauthClient,
      oauthAccessToken,
      oauthRefreshToken,
      oauthConsent,
    },
  }),
  // Orígenes confiables para la validación de origen de better-auth. Sin el
  // wildcard, iniciar sesión desde el subdominio de un tenant
  // (ej. gio-spa.vitalsyncapp.cloud) puede rechazarse con "Invalid origin",
  // porque por defecto solo se confía en el apex (BETTER_AUTH_URL).
  trustedOrigins: [
    appUrl,
    "https://vitalsyncapp.cloud",
    "https://www.vitalsyncapp.cloud",
    "https://*.vitalsyncapp.cloud",
  ],
  emailAndPassword: {
    ...authSessionPolicy.emailAndPassword,
    sendResetPassword: async ({ user, url }) => {
      const result = await resend.emails.send({
        from: emailFrom,
        to: user.email,
        subject: "Recupera tu contraseña — BelliSync",
        html: `
          <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px 24px">
            <h2 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#111">
              Recupera tu contraseña
            </h2>
            <p style="margin:0 0 24px;color:#555;font-size:15px;line-height:1.6">
              Recibimos una solicitud para restablecer la contraseña de tu cuenta en BelliSync.
              Haz clic en el botón para continuar. Este enlace expira en 1 hora.
            </p>
            <a href="${url}"
               style="display:inline-block;background:#006DFF;color:#fff;text-decoration:none;
                      padding:12px 28px;border-radius:12px;font-weight:700;font-size:15px">
              Restablecer contraseña
            </a>
            <p style="margin:24px 0 0;color:#999;font-size:13px">
              Si no solicitaste esto, ignora este correo.
            </p>
          </div>
        `,
      });
      console.log("[Resend] sendResetPassword →", JSON.stringify(result));
    },
  },
  plugins: [
    // El OAuth provider firma access tokens como JWT → requiere el plugin jwt
    // (expone JWKS para verificación local desde el resource server del MCP).
    jwt(),
    oauthProvider({
      loginPage: "/sign-in",
      consentPage: "/oauth/consent",
      allowDynamicClientRegistration: true,
      allowUnauthenticatedClientRegistration: true,
      scopes: ["vitalsync.read", "vitalsync.write"],
      // Sin esto, un `resource` distinto del baseURL se rechaza ("requested
      // resource invalid") y el token sale opaco en vez de JWT con audience.
      validAudiences: [MCP_RESOURCE_URL],
    }) as any,
  ],
  advanced: {
    // Allows the session cookie to be shared across all subdomains (*.localhost in dev,
    // *.vitalsyncapp.cloud in prod) so a user logged in at the root can access tenant subdomains.
    crossSubDomainCookies: {
      enabled: true,
      domain: process.env.NODE_ENV === "production" ? ".vitalsyncapp.cloud" : ".localhost",
    },
  },
});
