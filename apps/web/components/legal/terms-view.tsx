"use client";

import { useState } from "react";
import Link from "next/link";
import type { Locale } from "@/lib/locale";

type Section = { heading: string; body: string[] };
type LegalDoc = {
  title: string;
  updated: string;
  intro: string[];
  sections: Section[];
  backHome: string;
};

const EFFECTIVE_DATE = { es: "20 de junio de 2026", en: "June 20, 2026" };

const DOC: Record<Locale, LegalDoc> = {
  es: {
    title: "Términos y Condiciones de Uso",
    updated: `Última actualización: ${EFFECTIVE_DATE.es}`,
    backHome: "Volver al inicio",
    intro: [
      "Los presentes Términos y Condiciones de Uso (en adelante, los “Términos”) regulan el acceso y uso de la plataforma de software como servicio (SaaS) denominada “BelliSync” (en adelante, la “Plataforma” o el “Servicio”), de titularidad y propiedad exclusiva de NEURATIK (en adelante, “Neuratik”, “nosotros” o el “Titular”).",
      "Al registrarse, acceder o utilizar la Plataforma, usted (en adelante, el “Usuario” o el “Cliente”) declara haber leído, entendido y aceptado de forma libre, expresa e informada la totalidad de estos Términos, así como la Política de Privacidad y Tratamiento de Datos Personales. Si no está de acuerdo con ellos, debe abstenerse de usar el Servicio.",
    ],
    sections: [
      {
        heading: "1. Definiciones",
        body: [
          "“Plataforma” o “Servicio”: el conjunto de funcionalidades de software accesibles vía web y/o aplicación, incluyendo agenda, CRM, punto de venta, inventario, contabilidad, mensajería y demás módulos provistos por Neuratik bajo la marca BelliSync.",
          "“Cuenta”: el registro mediante el cual el Usuario accede a la Plataforma.",
          "“Contenido del Usuario”: toda información, datos, textos, imágenes o material que el Usuario cargue, almacene o procese a través de la Plataforma.",
          "“Suscripción”: el plan contratado por el Usuario para el uso del Servicio durante un período determinado.",
        ],
      },
      {
        heading: "2. Objeto y descripción del Servicio",
        body: [
          "Neuratik concede al Usuario una licencia limitada, no exclusiva, intransferible y revocable para acceder y utilizar la Plataforma con fines de gestión de su negocio, conforme al plan contratado y a estos Términos.",
          "Neuratik podrá modificar, ampliar, suspender o discontinuar, total o parcialmente, las funcionalidades del Servicio, procurando notificar con antelación razonable los cambios materiales.",
        ],
      },
      {
        heading: "3. Registro y Cuenta",
        body: [
          "El Usuario se obliga a proporcionar información veraz, exacta, completa y actualizada durante el registro y a mantenerla actualizada.",
          "El Usuario es el único responsable de la confidencialidad de sus credenciales de acceso y de toda actividad que se realice a través de su Cuenta. Deberá notificar a Neuratik de inmediato cualquier uso no autorizado.",
          "Neuratik podrá suspender o cancelar Cuentas que incumplan estos Términos, presenten información falsa o representen un riesgo para la seguridad de la Plataforma.",
        ],
      },
      {
        heading: "4. Uso aceptable",
        body: [
          "El Usuario se compromete a usar la Plataforma de manera lícita y conforme a la ley aplicable, la moral, el orden público y estos Términos.",
          "Queda prohibido, de manera enunciativa y no limitativa: (i) vulnerar derechos de terceros; (ii) introducir software malicioso; (iii) realizar ingeniería inversa, descompilar o intentar acceder al código fuente; (iv) revender, sublicenciar o explotar comercialmente el Servicio sin autorización escrita de Neuratik; (v) sobrecargar o interferir con la infraestructura del Servicio; (vi) utilizar la Plataforma para enviar comunicaciones no solicitadas (spam) o para fines fraudulentos.",
        ],
      },
      {
        heading: "5. Planes, pagos y facturación",
        body: [
          "El uso del Servicio puede estar sujeto al pago de tarifas según el plan de Suscripción seleccionado. Los precios, ciclos de facturación y condiciones se informarán al momento de la contratación.",
          "Salvo disposición legal imperativa en contrario, los pagos no son reembolsables. La falta de pago podrá dar lugar a la suspensión o terminación del acceso al Servicio.",
          "Neuratik podrá actualizar las tarifas, notificando los cambios con antelación razonable, los cuales aplicarán a partir del siguiente ciclo de facturación.",
        ],
      },
      {
        heading: "6. Propiedad intelectual",
        body: [
          "La Plataforma, su marca BelliSync, el software, el código fuente, el diseño, la arquitectura, las interfaces, la documentación y todos los derechos de propiedad intelectual e industrial asociados son propiedad exclusiva de Neuratik o de sus licenciantes, y se encuentran protegidos por la legislación nacional e internacional aplicable.",
          "Estos Términos no transfieren al Usuario ningún derecho de propiedad sobre la Plataforma, salvo la licencia de uso limitada aquí descrita.",
          "El Contenido del Usuario es y seguirá siendo propiedad del Usuario. El Usuario concede a Neuratik una licencia limitada para alojar, procesar y mostrar dicho Contenido con el único fin de prestar el Servicio.",
        ],
      },
      {
        heading: "7. Protección de datos personales",
        body: [
          "Neuratik trata los datos personales conforme a la Ley 1581 de 2012, el Decreto 1074 de 2015 y demás normas concordantes de la República de Colombia sobre protección de datos personales (Habeas Data), así como, cuando resulte aplicable, conforme a estándares internacionales.",
          "El Usuario, en su calidad de responsable del tratamiento de los datos de sus propios clientes cargados en la Plataforma, garantiza contar con la autorización y la base legal necesarias para dicho tratamiento, y actúa como responsable mientras Neuratik actúa como encargado del tratamiento respecto de esos datos.",
          "Para más información, consulte la Política de Privacidad y Tratamiento de Datos Personales.",
        ],
      },
      {
        heading: "8. Disponibilidad, soporte y respaldos",
        body: [
          "Neuratik realizará esfuerzos comercialmente razonables para mantener la Plataforma disponible, sin garantizar una disponibilidad ininterrumpida o libre de errores.",
          "El Servicio podrá interrumpirse por mantenimientos programados, fallas de terceros proveedores, fuerza mayor o caso fortuito.",
          "Aunque Neuratik adopta medidas de respaldo, el Usuario es responsable de conservar copias de su información crítica.",
        ],
      },
      {
        heading: "9. Servicios de terceros",
        body: [
          "La Plataforma puede integrarse con servicios de terceros (p. ej., pasarelas de pago, mensajería, proveedores de nube). El uso de dichos servicios se rige por los términos de sus respectivos proveedores. Neuratik no se responsabiliza por la disponibilidad, actos u omisiones de terceros.",
        ],
      },
      {
        heading: "10. Exclusión de garantías",
        body: [
          "El Servicio se proporciona “tal cual” y “según disponibilidad”, sin garantías de ningún tipo, expresas o implícitas, incluyendo, sin limitarse a, garantías de comerciabilidad, idoneidad para un fin particular o no infracción, en la máxima medida permitida por la ley aplicable.",
        ],
      },
      {
        heading: "11. Limitación de responsabilidad",
        body: [
          "En la máxima medida permitida por la ley, Neuratik no será responsable por daños indirectos, incidentales, especiales, punitivos o consecuenciales, ni por lucro cesante, pérdida de datos, de clientela o de ingresos derivados del uso o imposibilidad de uso del Servicio.",
          "La responsabilidad total y acumulada de Neuratik frente al Usuario, por cualquier concepto, no excederá el monto efectivamente pagado por el Usuario por el Servicio durante los tres (3) meses anteriores al hecho que originó la reclamación.",
        ],
      },
      {
        heading: "12. Indemnidad",
        body: [
          "El Usuario mantendrá indemne a Neuratik, sus socios, administradores, empleados y aliados, frente a cualquier reclamación, demanda, sanción o perjuicio derivado del uso indebido de la Plataforma, del incumplimiento de estos Términos o de la infracción de derechos de terceros o de la ley por parte del Usuario.",
        ],
      },
      {
        heading: "13. Vigencia y terminación",
        body: [
          "Estos Términos rigen mientras el Usuario use la Plataforma. Cualquiera de las partes podrá terminar la relación conforme a las condiciones del plan contratado.",
          "Neuratik podrá suspender o terminar el acceso de forma inmediata en caso de incumplimiento grave, uso fraudulento o riesgo para la seguridad.",
          "Terminada la relación, el Usuario podrá solicitar la exportación de su Contenido dentro de los plazos y condiciones razonables que Neuratik determine, tras lo cual los datos podrán ser eliminados conforme a la normativa aplicable.",
        ],
      },
      {
        heading: "14. Modificaciones de los Términos",
        body: [
          "Neuratik podrá modificar estos Términos en cualquier momento. Las modificaciones se publicarán en esta página con su respectiva fecha de actualización. El uso continuado del Servicio tras la publicación constituye aceptación de los Términos modificados.",
        ],
      },
      {
        heading: "15. Ley aplicable y jurisdicción",
        body: [
          "Estos Términos se rigen por las leyes de la República de Colombia. Cualquier controversia se someterá a los jueces y tribunales competentes de Colombia, renunciando las partes a cualquier otro fuero que pudiera corresponderles.",
        ],
      },
      {
        heading: "16. Contacto",
        body: [
          "Para consultas relacionadas con estos Términos puede escribir a: legal@neuratik.com.co.",
          "BelliSync es un producto propiedad de Neuratik. Todos los derechos reservados.",
        ],
      },
    ],
  },
  en: {
    title: "Terms and Conditions of Use",
    updated: `Last updated: ${EFFECTIVE_DATE.en}`,
    backHome: "Back to home",
    intro: [
      "These Terms and Conditions of Use (the “Terms”) govern access to and use of the software-as-a-service (SaaS) platform named “BelliSync” (the “Platform” or the “Service”), which is owned and exclusively held by NEURATIK (“Neuratik”, “we”, or the “Owner”).",
      "By registering, accessing, or using the Platform, you (the “User” or “Customer”) acknowledge that you have read, understood, and freely, expressly, and knowingly accepted these Terms in their entirety, as well as the Privacy and Personal Data Processing Policy. If you do not agree with them, you must refrain from using the Service.",
    ],
    sections: [
      {
        heading: "1. Definitions",
        body: [
          "“Platform” or “Service”: the set of software features accessible via web and/or application, including scheduling, CRM, point of sale, inventory, accounting, messaging, and other modules provided by Neuratik under the BelliSync brand.",
          "“Account”: the registration through which the User accesses the Platform.",
          "“User Content”: all information, data, text, images, or material that the User uploads, stores, or processes through the Platform.",
          "“Subscription”: the plan contracted by the User for the use of the Service during a given period.",
        ],
      },
      {
        heading: "2. Purpose and description of the Service",
        body: [
          "Neuratik grants the User a limited, non-exclusive, non-transferable, and revocable license to access and use the Platform for the management of its business, in accordance with the contracted plan and these Terms.",
          "Neuratik may modify, expand, suspend, or discontinue, in whole or in part, the features of the Service, endeavoring to provide reasonable advance notice of material changes.",
        ],
      },
      {
        heading: "3. Registration and Account",
        body: [
          "The User undertakes to provide truthful, accurate, complete, and up-to-date information during registration and to keep it updated.",
          "The User is solely responsible for the confidentiality of their access credentials and for all activity carried out through their Account. The User must notify Neuratik immediately of any unauthorized use.",
          "Neuratik may suspend or cancel Accounts that breach these Terms, provide false information, or pose a risk to the security of the Platform.",
        ],
      },
      {
        heading: "4. Acceptable use",
        body: [
          "The User agrees to use the Platform lawfully and in accordance with applicable law, morality, public order, and these Terms.",
          "The following is prohibited, by way of example and without limitation: (i) infringing third-party rights; (ii) introducing malicious software; (iii) reverse engineering, decompiling, or attempting to access the source code; (iv) reselling, sublicensing, or commercially exploiting the Service without Neuratik’s written authorization; (v) overloading or interfering with the Service’s infrastructure; (vi) using the Platform to send unsolicited communications (spam) or for fraudulent purposes.",
        ],
      },
      {
        heading: "5. Plans, payments, and billing",
        body: [
          "Use of the Service may be subject to the payment of fees according to the selected Subscription plan. Prices, billing cycles, and conditions will be disclosed at the time of contracting.",
          "Unless otherwise required by mandatory law, payments are non-refundable. Failure to pay may result in the suspension or termination of access to the Service.",
          "Neuratik may update fees, giving reasonable advance notice of changes, which will apply from the next billing cycle.",
        ],
      },
      {
        heading: "6. Intellectual property",
        body: [
          "The Platform, its BelliSync brand, the software, source code, design, architecture, interfaces, documentation, and all associated intellectual and industrial property rights are the exclusive property of Neuratik or its licensors, and are protected by applicable national and international law.",
          "These Terms do not transfer to the User any ownership rights over the Platform, except for the limited use license described herein.",
          "User Content is and shall remain the property of the User. The User grants Neuratik a limited license to host, process, and display such Content for the sole purpose of providing the Service.",
        ],
      },
      {
        heading: "7. Personal data protection",
        body: [
          "Neuratik processes personal data in accordance with Law 1581 of 2012, Decree 1074 of 2015, and other concordant regulations of the Republic of Colombia on the protection of personal data (Habeas Data), as well as, where applicable, in accordance with international standards.",
          "The User, in its capacity as data controller of its own customers’ data uploaded to the Platform, warrants that it has the necessary authorization and legal basis for such processing, and acts as controller while Neuratik acts as data processor with respect to that data.",
          "For more information, please refer to the Privacy and Personal Data Processing Policy.",
        ],
      },
      {
        heading: "8. Availability, support, and backups",
        body: [
          "Neuratik will use commercially reasonable efforts to keep the Platform available, without guaranteeing uninterrupted or error-free availability.",
          "The Service may be interrupted due to scheduled maintenance, third-party provider failures, force majeure, or fortuitous events.",
          "Although Neuratik adopts backup measures, the User is responsible for keeping copies of its critical information.",
        ],
      },
      {
        heading: "9. Third-party services",
        body: [
          "The Platform may integrate with third-party services (e.g., payment gateways, messaging, cloud providers). Use of such services is governed by the terms of their respective providers. Neuratik is not responsible for the availability, acts, or omissions of third parties.",
        ],
      },
      {
        heading: "10. Disclaimer of warranties",
        body: [
          "The Service is provided “as is” and “as available”, without warranties of any kind, express or implied, including, without limitation, warranties of merchantability, fitness for a particular purpose, or non-infringement, to the maximum extent permitted by applicable law.",
        ],
      },
      {
        heading: "11. Limitation of liability",
        body: [
          "To the maximum extent permitted by law, Neuratik shall not be liable for indirect, incidental, special, punitive, or consequential damages, nor for lost profits, loss of data, loss of customers, or loss of revenue arising from the use of or inability to use the Service.",
          "Neuratik’s total and aggregate liability towards the User, on any account, shall not exceed the amount actually paid by the User for the Service during the three (3) months preceding the event giving rise to the claim.",
        ],
      },
      {
        heading: "12. Indemnification",
        body: [
          "The User shall hold Neuratik, its partners, directors, employees, and allies harmless against any claim, demand, penalty, or damage arising from misuse of the Platform, breach of these Terms, or infringement of third-party rights or the law by the User.",
        ],
      },
      {
        heading: "13. Term and termination",
        body: [
          "These Terms apply for as long as the User uses the Platform. Either party may terminate the relationship in accordance with the conditions of the contracted plan.",
          "Neuratik may suspend or terminate access immediately in the event of a serious breach, fraudulent use, or security risk.",
          "Upon termination, the User may request the export of its Content within the reasonable timeframes and conditions determined by Neuratik, after which the data may be deleted in accordance with applicable regulations.",
        ],
      },
      {
        heading: "14. Changes to the Terms",
        body: [
          "Neuratik may modify these Terms at any time. Changes will be published on this page with their respective update date. Continued use of the Service after publication constitutes acceptance of the modified Terms.",
        ],
      },
      {
        heading: "15. Governing law and jurisdiction",
        body: [
          "These Terms are governed by the laws of the Republic of Colombia. Any dispute shall be submitted to the competent courts and tribunals of Colombia, with the parties waiving any other jurisdiction that may correspond to them.",
        ],
      },
      {
        heading: "16. Contact",
        body: [
          "For inquiries regarding these Terms, you may write to: legal@neuratik.com.co.",
          "BelliSync is a product owned by Neuratik. All rights reserved.",
        ],
      },
    ],
  },
};

export function TermsView({ initialLocale = "es" }: { initialLocale?: Locale }) {
  const [lang, setLang] = useState<Locale>(initialLocale);
  const doc = DOC[lang];

  return (
    <div className="mx-auto w-full max-w-3xl px-5 py-10">
      {/* Header con selector de idioma */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link href="/" className="text-sm text-muted-foreground no-underline hover:underline">
          ← {doc.backHome}
        </Link>
        <div className="inline-flex overflow-hidden rounded-lg border border-border">
          {(["es", "en"] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              className={`px-3 py-1.5 text-sm transition-colors ${
                lang === l
                  ? "bg-primary text-primary-foreground font-medium"
                  : "bg-card hover:bg-muted"
              }`}
            >
              {l === "es" ? "Español" : "English"}
            </button>
          ))}
        </div>
      </div>

      <article className="prose-legal">
        <h1 className="m-0 text-3xl font-extrabold text-foreground">{doc.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{doc.updated}</p>

        <div className="mt-6 space-y-4">
          {doc.intro.map((p, i) => (
            <p key={i} className="m-0 text-sm leading-relaxed text-foreground/90">
              {p}
            </p>
          ))}
        </div>

        <div className="mt-8 space-y-8">
          {doc.sections.map((s) => (
            <section key={s.heading}>
              <h2 className="m-0 mb-3 text-lg font-bold text-foreground">{s.heading}</h2>
              <div className="space-y-3">
                {s.body.map((p, i) => (
                  <p key={i} className="m-0 text-sm leading-relaxed text-foreground/90">
                    {p}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-12 border-t border-border pt-6 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} Neuratik — BelliSync. {lang === "es" ? "Todos los derechos reservados." : "All rights reserved."}
        </p>
      </article>
    </div>
  );
}
