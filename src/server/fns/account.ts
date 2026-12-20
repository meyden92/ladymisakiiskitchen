import { createServerFn } from '@tanstack/react-start';
import { RESET_PASSWORD_PATH, VERIFIED_CALLBACK_PATH } from '@/libs/auth/paths';
import { deleteAccountSchema, emailOnlySchema, registerSchema, statusSchema } from '@/schemas/account-schema';
import { userIdFromCtx } from '@/server/middleware/auth';
import { appMiddleware } from '@/server/server-fn';

/**
 * Opens a member account and sends the confirmation mail. Answers the same
 * whether it created an account, found the address taken (better-auth sends
 * nothing then) or caught a bot in the honeypot, so no answer tells which
 * addresses have an account. Only a confirmation mail that could not be sent
 * is reported: the account exists then, and "send again" retries the mail.
 */
export const registerMember = createServerFn({ method: 'POST' })
  // `auth.api` bypasses better-auth's limiter, so registration carries its own.
  .middleware(appMiddleware({ auth: 'none', rateLimit: { scope: 'register', windowMs: 60 * 60 * 1000, max: 3 } }))
  .validator(registerSchema)
  .handler(async ({ data }): Promise<{ mail: 'sent' } | { mail: 'failed'; message: string }> => {
    if (data.website !== '') return { mail: 'sent' };
    const { auth, unsentMailDuring } = await import('@/libs/auth/auth');
    const failure = await unsentMailDuring(() =>
      auth.api.signUpEmail({
        body: { email: data.email.toLowerCase(), password: data.password, name: '', callbackURL: VERIFIED_CALLBACK_PATH },
      }),
    );
    return failure ? { mail: 'failed', message: failure.message } : { mail: 'sent' };
  });

/**
 * Sends the link to set a new password. Answers the same whether or not the
 * address has an account, unless the mail could not be sent.
 */
export const requestPasswordReset = createServerFn({ method: 'POST' })
  // `auth.api` bypasses better-auth's limiter, so the request carries its own.
  .middleware(appMiddleware({ auth: 'none', rateLimit: { scope: 'password-reset', windowMs: 60 * 60 * 1000, max: 3 } }))
  .validator(emailOnlySchema)
  .handler(async ({ data }) => {
    const { auth, unsentMailDuring } = await import('@/libs/auth/auth');
    const failure = await unsentMailDuring(() =>
      auth.api.requestPasswordReset({ body: { email: data.email, redirectTo: RESET_PASSWORD_PATH } }),
    );
    if (failure) throw failure;
  });

/** Deletes the signed-in account for good, after checking its password. */
export const deleteOwnAccount = createServerFn({ method: 'POST' })
  // The password check is a way to guess the password of a session left open, so it is limited like the sign-in.
  .middleware(appMiddleware({ auth: 'member', rateLimit: { scope: 'delete-account', windowMs: 15 * 60 * 1000, max: 5 } }))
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

/** Removes the signed-in account's Profilbild. */
export const removeOwnAvatar = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .handler(async ({ context }) => {
    const { replaceAvatar } = await import('@/db/queries/account');
    await replaceAvatar(userIdFromCtx(context), null);
  });

/** Sets the signed-in account's Status; an empty one clears it. */
export const setOwnStatus = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'member' }))
  .validator(statusSchema)
  .handler(async ({ data, context }) => {
    const { setStatus } = await import('@/db/queries/account');
    await setStatus(userIdFromCtx(context), data.status || null);
  });
