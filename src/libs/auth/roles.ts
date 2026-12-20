/** An account's role: a Mitglied or the Autorin. The `user` table's CHECK lists the same values. */
export const ROLES = ['member', 'author'] as const;
export type Role = (typeof ROLES)[number];
