import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { organization } from "./auth";

/**
 * Workspace logo bytes stored for self-hosted installs (no object storage required).
 * `organization.logo` points at the serving URL for this row.
 */
export const organizationLogo = pgTable("organization_logo", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  contentType: text("content_type").notNull(),
  /** Base64-encoded image bytes (keeps drizzle/SQL portable without bytea). */
  dataBase64: text("data_base64").notNull(),
  byteSize: integer("byte_size").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
