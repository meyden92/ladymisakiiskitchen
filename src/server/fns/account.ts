import { createServerFn } from '@tanstack/react-start';
import { VERIFIED_CALLBACK_PATH } from '@/libs/auth/paths';
import { deleteAccountSchema, registerSchema } from '@/schemas/account-schema';
import { userIdFromCtx } from '@/server/middleware/auth';
import { appMiddleware } from '@/server/server-fn';

/**
 * Opens a member account and sends the confirmation mail. Answers the same
 * whether it created an account, found the address taken (better-auth sends
 * nothing then) or caught a bot in the honeypot, so no answer tells which
 * addresses have an account.
 */
export const registerMember = createServerFn({ method: 'POST' })
  // `auth.api` bypasses better-auth's limiter, so registration carries its own.
  .middleware(appMiddleware({ auth: 'none', rateLimit: { scope: 'register', windowMs: 60 * 60 * 1000, max: 3 } }))
  .validator(registerSchema)
  .handler(async ({ data }) => {
    if (data.website !== '') return;
    const { auth } = await import('@/libs/auth/auth');
    await auth.api.signUpEmail({
      body: { email: data.email.toLowerCase(), password: data.password, name: '', callbackURL: VERIFIED_CALLBACK_PATH },
    });
  });

/** Deletes the signed-in account for good, after checking its password. */
export const deleteOwnAccount = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(deleteAccountSchema)
  .handler(async ({ data, context }) => {
    const [{ getRequestHeaders }, { auth }, { APIError }, { deleteUserAccount }, { UserFacingError }] = await Promise.all([
      import('@tanstack/react-start/server'),
      import('@/libs/auth/auth'),
      import('better-auth/api'),
      import('@/db/queries/auth'),
      import('@/libs/errors'),
    ]);
    const headers = getRequestHeaders();
    try {
      await auth.api.verifyPassword({ body: { password: data.password }, headers });
    } catch (error) {
      if (error instanceof APIError && error.body?.code === 'INVALID_PASSWORD') throw new UserFacingError('Das Passwort stimmt nicht.');
      throw error;
    }
    await deleteUserAccount(userIdFromCtx(context));
    // The session row went with the account; this clears the cookies.
    await auth.api.signOut({ headers });
  });
