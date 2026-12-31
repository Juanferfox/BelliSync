import type { Metadata } from "next";
import { getLocale } from "@/lib/locale";
import { TermsView } from "@/components/legal/terms-view";

export const metadata: Metadata = {
  title: "Términos y Condiciones | Terms and Conditions",
  description:
    "Términos y Condiciones de Uso de BelliSync, plataforma propiedad de Neuratik.",
  robots: { index: true, follow: true },
};

export default async function TermsPage() {
  const locale = await getLocale();
  return (
    <div className="min-h-screen bg-background text-foreground">
      <TermsView initialLocale={locale} />
    </div>
  );
}
