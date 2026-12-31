import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Inter } from "next/font/google";
import { PrimeProvider } from "@/components/prime-provider";
import { PwaRegister } from "@/components/pwa-register";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta-sans",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://vitalsyncapp.cloud"),
  title: {
    default:
      "BelliSync | Plataforma todo en uno para salud, belleza y bienestar",
    template: "%s | BelliSync",
  },
  description:
    "BelliSync centraliza agenda online, CRM, POS, inventario, contabilidad, WhatsApp, portal de reservas, PWA y white label para negocios de salud, belleza y bienestar.",
  keywords: [
    "software para spas",
    "software para clínicas estéticas",
    "software para barberías",
    "agenda online",
    "crm salud y bienestar",
    "pos e inventario",
    "whatsapp para citas",
    "white label wellness",
    "pwa para negocios",
    "bellisync",
  ],
  authors: [{ name: "Neuratik" }],
  creator: "Neuratik",
  publisher: "Neuratik",
  applicationName: "BelliSync",
  category: "technology",
  alternates: {
    canonical: "https://vitalsyncapp.cloud",
  },
  openGraph: {
    type: "website",
    locale: "es_CO",
    url: "https://vitalsyncapp.cloud",
    siteName: "BelliSync",
    title:
      "BelliSync | Plataforma todo en uno para salud, belleza y bienestar",
    description:
      "Gestiona y escala tu negocio con agenda, CRM, POS, contabilidad, WhatsApp, PWA y white label en una sola plataforma.",
    images: [
      {
        url: "/brand/seo.webp",
        width: 1200,
        height: 630,
        alt: "BelliSync plataforma SaaS para negocios de bienestar",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title:
      "BelliSync | Plataforma todo en uno para salud, belleza y bienestar",
    description:
      "Agenda, CRM, POS, contabilidad, WhatsApp, PWA y white label en un solo sistema.",
    images: ["/brand/seo.webp"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/favicon.png" }],
    apple: [{ url: "/icon-192.png", sizes: "192x192" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "BelliSync",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      data-theme="light"
      className={`${plusJakartaSans.variable} ${inter.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* El tema de PrimeReact NO se declara como JSX a propósito.
            El <link> tiene que existir antes del primer paint (anti-FOUC) y
            su href depende de localStorage, que solo existe en el cliente. Si
            React renderiza el <link> y el script le cambia el href, el float
            de App Router no reconoce la hoja y termina insertando un SEGUNDO
            <link>: en modo oscuro el tema claro se cargaba después y lo
            pisaba, además de reventar la hidratación en cada carga.
            Creándolo desde el script, React nunca lo administra. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var d=false;try{var s=localStorage.getItem("vs-theme");d=s?s==="dark":window.matchMedia("(prefers-color-scheme: dark)").matches;}catch(e){}try{if(d){document.documentElement.classList.add("dark");document.documentElement.setAttribute("data-theme","dark");}var l=document.createElement("link");l.id="prime-theme";l.rel="stylesheet";l.href=d?"/themes/lara-dark-blue/theme.css":"/themes/lara-light-blue/theme.css";document.head.appendChild(l);}catch(e){}})();`,
          }}
        />
        <noscript>
          <link rel="stylesheet" href="/themes/lara-light-blue/theme.css" />
        </noscript>
      </head>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <PrimeProvider>{children}</PrimeProvider>
        <PwaRegister />
      </body>
    </html>
  );
}
