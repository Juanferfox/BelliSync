import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/register", "/sign-in", "/legal/"],
        disallow: ["/api/", "/admin", "/dashboard", "/settings", "/calendar", "/clients", "/pos", "/reports", "/accounting", "/packages"],
      },
    ],
    sitemap: "https://vitalsyncapp.cloud/sitemap.xml",
  };
}
