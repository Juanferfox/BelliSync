import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const url = request.nextUrl;
  const host = request.headers.get("host") ?? "";
  const hostname = host.split(":")[0]!;

  // Defensa en profundidad para el panel admin: rechazo temprano de cualquier
  // request sin cookie de sesión. La autorización real (super-admin) se valida
  // en el layout y en cada server action.
  //
  // Comprobamos la cookie por nombre en vez de importar better-auth para no
  // arrastrar `jose` al Edge Runtime (infla el bundle y emite warnings de
  // CompressionStream). better-auth nombra la cookie "better-auth.session_token"
  // y en producción (https) la prefija con "__Secure-".
  if (url.pathname.startsWith("/admin")) {
    const hasSession = request.cookies
      .getAll()
      .some((c) => c.name.includes("better-auth.session_token"));
    if (!hasSession) {
      const signIn = new URL("/sign-in", request.url);
      return NextResponse.redirect(signIn);
    }
  }

  // Cabeceras internas que la app lee con headers(). NUNCA se aceptan las que
  // envía el cliente: se borran y se vuelven a poner aquí, sobre la PETICIÓN
  // (NextResponse.next({ request })). Antes un cliente podía mandar su propio
  // x-tenant-slug / x-pathname.
  const requestHeaders = new Headers(request.headers);
  for (const h of ["x-tenant-slug", "x-tenant-host", "x-pathname", "x-dev-tenant-slug"]) {
    requestHeaders.delete(h);
  }
  const next = () => NextResponse.next({ request: { headers: requestHeaders } });

  let slug: string | undefined;
  const isDev = process.env.NODE_ENV !== "production";

  // Dev: cookie o cabecera simulan el subdominio. Solo fuera de producción.
  if (isDev && (hostname === "localhost" || hostname === "127.0.0.1")) {
    const devSlug =
      request.headers.get("x-dev-tenant-slug") ??
      request.cookies.get("dev-tenant-slug")?.value;
    if (devSlug) {
      slug = devSlug;
    }
  } else if (isDev && (hostname.endsWith(".localhost") || hostname.endsWith(".local"))) {
    const parts = hostname.split(".");
    slug = parts[0];
  } else {
    // Production: extract subdomain from host
    const parts = hostname.split(".");
    if (parts.length > 2 && parts[0] !== "www") {
      slug = parts[0];
    }
    // www.foo.com → strip www so custom-domain lookup hits "foo.com"
    if (parts[0] === "www" && parts.length >= 3) {
      const canonical = parts.slice(1).join(".");
      requestHeaders.set("x-tenant-host", canonical);
      requestHeaders.set("x-pathname", url.pathname);
      return next();
    }
  }

  // Public booking paths: extract slug from URL
  if (!slug && url.pathname.startsWith("/book/")) {
    const segments = url.pathname.split("/");
    slug = segments[2];
  }

  // Exponer el pathname para que los layouts/server components puedan decidir
  // redirecciones (p.ej. gate de suscripción) sin un client component.
  requestHeaders.set("x-pathname", url.pathname);

  if (slug) {
    requestHeaders.set("x-tenant-slug", slug);
  } else if (hostname !== "localhost" && hostname !== "127.0.0.1") {
    requestHeaders.set("x-tenant-host", hostname);
  }

  return next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
