import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { organization, user } from "./auth";

/**
 * Per-user Overview widget layout for an organization.
 * widgets_json stores ordered [{ id, visible, colSpan, rowSpan? }] entries.
 * rowSpan is an optional masonry row count; omit/null means auto height.
 * Disabled optional feature widget ids are ignored at read time.
 */
export const orgOverviewPreference = pgTable(
  "org_overview_preference",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    widgetsJson: text("widgets_json").notNull().default("[]"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("org_overview_preference_org_user_uidx").on(table.orgId, table.userId)],
);
