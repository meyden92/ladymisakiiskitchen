import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { ROLES, type Role } from '../../libs/auth/roles';
import { STATUS_MAX_LENGTH } from '../../libs/limits';
import { literalList } from './catalog';
import { image } from './images';

export type { Role };

/**
 * better-auth's four core tables. Hand-owned and migrated by drizzle-kit, as in
 * luna: better-auth's CLI can emit a schema but not apply it. The adapter maps
 * fields by their TypeScript names, so the snake_case columns need no overrides.
 *
 * `user` is a Postgres reserved word: Drizzle quotes it, hand-written SQL must.
 */

export const user = pgTable(
  'user',
  {
    id: text('id').primaryKey(),
    // Stored lower-cased: better-auth normalises on every write and lookup.
    email: text('email').notNull().unique(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    // Required by better-auth's core schema; JulsKitchen shows no names.
    name: text('name').notNull(),
    // better-auth's own field, unused: the Profilbild is `avatarImageId`.
    image: text('image'),
    role: text('role').$type<Role>().default('member').notNull(),
    avatarImageId: text('avatar_image_id').references(() => image.id, { onDelete: 'set null' }),
    status: text('status'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check('user_role_check', sql`${t.role} in (${literalList(ROLES)})`),
    check('user_status_length_check', sql`char_length(${t.status}) between 1 and ${sql.raw(String(STATUS_MAX_LENGTH))}`),
  ],
);

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('account_user_id_idx').on(t.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);
