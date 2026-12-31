// Shims locales para entrypoints de PrimeReact que en nuestra version no traen .d.ts.
// Esto evita TS7016 cuando re-exportamos/importamos desde "@/lib/primereact".

declare module "primereact/focustrap" {
  export const FocusTrap: any;
  export type FocusTrapProps = any;
}

declare module "primereact/portal" {
  export const Portal: any;
  export type PortalProps = any;
}

declare module "primereact/keyfilter" {
  export const KeyFilter: any;
}
