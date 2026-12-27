import { DEFAULT_IGNORE_PATHS } from "@gitzmo/ai";

export const PARSER_VERSION = "1";

export const MAX_FILES = 5000;

export const MAX_FILE_BYTES = 1_048_576;

/** Paths and globs skipped during repository indexing. */
export const INDEX_IGNORE_PATHS = [
  ...DEFAULT_IGNORE_PATHS,
  "**/node_modules/**",
  "**/vendor/**",
  "**/.git/**",
  "**/*.png",
  "**/*.jpg",
  "**/*.jpeg",
  "**/*.gif",
  "**/*.webp",
  "**/*.ico",
  "**/*.svg",
  "**/*.woff",
  "**/*.woff2",
  "**/*.ttf",
  "**/*.eot",
  "**/*.pdf",
  "**/*.zip",
  "**/*.gz",
  "**/*.wasm",
  "**/*.min.js",
  "**/*.min.css",
  "**/coverage/**",
  "**/.next/**",
  "**/.turbo/**",
  "**/__pycache__/**",
  "**/*.pyc",
  "**/target/**",
  "**/Cargo.lock",
  "**/go.sum",
  "**/Podfile.lock",
  "**/composer.lock",
  "**/Gemfile.lock",
];
