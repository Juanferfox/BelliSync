import type { ReactNode } from "react";
import { Card } from "@/lib/primereact";
import { cn } from "@/lib/utils";

type FormFieldProps = Readonly<{
  label?: ReactNode;
  htmlFor?: string;
  className?: string;
  helpText?: ReactNode;
  errorText?: ReactNode;
  children: ReactNode;
}>;

export function FormField({
  label,
  htmlFor,
  className,
  helpText,
  errorText,
  children,
}: FormFieldProps) {
  return (
    <div className={cn("field flex min-w-0 flex-col gap-2", className)}>
      {label ? (
        <label htmlFor={htmlFor} className="text-xs font-medium">
          {label}
        </label>
      ) : null}
      {children}
      {helpText ? (
        <small className="text-xs text-muted-foreground">{helpText}</small>
      ) : null}
      {errorText ? <small className="text-xs text-red-500">{errorText}</small> : null}
    </div>
  );
}

type GridVariant = "form" | "filters" | "cards";

const gridVariants: Record<GridVariant, string> = {
  form: "grid! grid-cols-1! gap-3 md:grid-cols-2! xl:grid-cols-4!",
  filters: "grid! grid-cols-1! gap-3 md:grid-cols-2! lg:grid-cols-3! xl:grid-cols-4!",
  cards: "grid! grid-cols-1! gap-3 sm:grid-cols-2! xl:grid-cols-4!",
};

type FormGridProps = Readonly<{
  variant?: GridVariant;
  className?: string;
  children: ReactNode;
}>;

export function FormGrid({
  variant = "form",
  className,
  children,
}: FormGridProps) {
  return <div className={cn(gridVariants[variant], className)}>{children}</div>;
}

export function FilterGrid({
  className,
  children,
}: Readonly<{ className?: string; children: ReactNode }>) {
  return (
    <FormGrid variant="filters" className={className}>
      {children}
    </FormGrid>
  );
}

export function PageMain({
  className,
  children,
}: Readonly<{ className?: string; children: ReactNode }>) {
  return (
    <main className={cn("vs-page-main grid! grid-cols-1! min-w-0 gap-3", className)}>
      {children}
    </main>
  );
}

type PageHeaderProps = Readonly<{
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}>;

/**
 * Encabezado estándar de página. Unifica el título principal de cada pantalla.
 * Usa tokens PrimeReact (text-900 / text-color-secondary) → respeta white-label.
 */
export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="m-0 text-2xl font-extrabold text-900 md:text-3xl">{title}</h1>
        {subtitle ? (
          <p className="m-0 mt-1 text-sm text-color-secondary">{subtitle}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 gap-2">{actions}</div> : null}
    </div>
  );
}

/**
 * Título de sección/tarjeta. Estándar para títulos dentro de un <Card>.
 */
export function SectionTitle({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <h2 className={cn("m-0 mb-2 text-lg font-extrabold text-900", className)}>{children}</h2>
  );
}

/**
 * Contenedor estándar de página: centra el contenido y da el padding lateral.
 * Con la navegación superior (sin sidebar) el ancho útil creció: tope 1600px
 * para aprovechar pantallas grandes sin que las líneas de texto se desborden.
 */
export function PageContainer({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>) {
  return (
    <section
      className={cn(
        "w-full",
        className,
      )}
    >
      {children}
    </section>
  );
}

const sectionCardShell =
  "overflow-hidden rounded-3xl border border-border/70 bg-card/90 shadow-[var(--app-shadow)] backdrop-blur-xl";
const sectionCardPt = {
  body: { className: "p-0" },
  content: { className: "p-0" },
} as const;

/**
 * Tarjeta de sección con encabezado opcional (título + descripción + acción a la
 * derecha). Replica el patrón visual aprobado en `accounting/categories`.
 */
export function SectionCard({
  title,
  description,
  headerRight,
  dividedHeader,
  bodyClassName,
  children,
}: Readonly<{
  title?: ReactNode;
  description?: ReactNode;
  headerRight?: ReactNode;
  dividedHeader?: boolean;
  bodyClassName?: string;
  children: ReactNode;
}>) {
  const hasHeader = Boolean(title || description || headerRight);
  return (
    <Card className={sectionCardShell} pt={sectionCardPt}>
      {hasHeader ? (
        <div
          className={cn(
            "vs-section-header flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
            dividedHeader && "border-b border-border/70",
          )}
        >
          <div className="min-w-0">
            {title ? <h2 className="m-0 text-lg font-extrabold text-900">{title}</h2> : null}
            {description ? (
              <p className="m-0 mt-1 text-sm text-color-secondary">{description}</p>
            ) : null}
          </div>
          {headerRight ? <div className="shrink-0">{headerRight}</div> : null}
        </div>
      ) : null}
      <div className={cn("vs-section-body", bodyClassName)}>{children}</div>
    </Card>
  );
}

