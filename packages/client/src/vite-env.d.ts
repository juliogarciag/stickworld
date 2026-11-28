/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Dev builds: the level to start on, by id (a yard's too). Unset or unknown: the first level. */
  readonly VITE_LEVEL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
