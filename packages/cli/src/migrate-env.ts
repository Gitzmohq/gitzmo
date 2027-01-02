import { deriveMissingBundledPostgresPassword } from "@gitzmo/config/database-url";
import {
  envPathForRoot,
  readEnvFile,
  readEnvValue,
  upsertEnvValues,
  writeEnvFileAtomic,
} from "./env-file";

/**
 * Upgrade helper for old bundled installs that only had
 * DATABASE_URL=postgres://gitzmo:gitzmo@postgres:5432/gitzmo and no POSTGRES_PASSWORD.
 */
export function migrateBundledEnvContents(contents: string): {
  contents: string;
  migratedPassword: boolean;
} {
  const password = deriveMissingBundledPostgresPassword({
    DATABASE_URL: readEnvValue(contents, "DATABASE_URL"),
    POSTGRES_PASSWORD: readEnvValue(contents, "POSTGRES_PASSWORD"),
  });
  if (!password) {
    return { contents, migratedPassword: false };
  }
  return {
    contents: upsertEnvValues(contents, { POSTGRES_PASSWORD: password }),
    migratedPassword: true,
  };
}

export function migrateBundledEnvFile(rootDir: string): {
  envPath: string;
  migratedPassword: boolean;
} {
  const envPath = envPathForRoot(rootDir);
  const existing = readEnvFile(envPath);
  const { contents, migratedPassword } = migrateBundledEnvContents(existing);
  if (migratedPassword) {
    writeEnvFileAtomic(envPath, contents);
  }
  return { envPath, migratedPassword };
}
