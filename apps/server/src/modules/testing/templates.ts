export interface Templates {
  /** No migration applied: what `initdb` leaves. */
  readonly empty: string;
  /** Every migration applied, no row. */
  readonly migrated: string;
  /** `migrated`, with the dev Users of `pnpm db:seed`. */
  readonly seeded: string;
}

declare module "vite-plus/test" {
  export interface ProvidedContext {
    readonly databaseTemplates: Templates;
  }
}
