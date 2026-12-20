import { createAuthClient } from 'better-auth/react';

/** better-auth's browser client; it targets the document's own origin. */
export const authClient = createAuthClient();
