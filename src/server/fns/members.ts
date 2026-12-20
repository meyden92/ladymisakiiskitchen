import { createServerFn } from '@tanstack/react-start';
import { createInvitedAccount, deleteMemberAccount, listMembersPage, setAccountRole } from '@/db/queries/members';
import { RESET_PASSWORD_PATH } from '@/libs/auth/paths';
import { deleteMemberSchema, inviteMemberSchema, listMembersSchema, setMemberRoleSchema } from '@/schemas/member-schema';
import { userIdFromCtx } from '@/server/middleware/auth';
import { appMiddleware } from '@/server/server-fn';

/** One page of all accounts for the author's table. */
export const listMembers = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(listMembersSchema)
  .handler(({ data }) => listMembersPage(data));

/** Deletes a Mitglied's account with everything it holds; its Bewertungen leave the statistics. */
export const deleteMember = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(deleteMemberSchema)
  .handler(({ data }) => deleteMemberAccount(data.userId));

/**
 * Invites a new Mitglied: opens its account without a password and mails the
 * link to set one. Inviting an open invitation again sends a fresh link.
 */
export const inviteMember = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(inviteMemberSchema)
  .handler(async ({ data }) => {
    await createInvitedAccount(data.email);
    const { auth, unsentMailDuring } = await import('@/libs/auth/auth');
    const failure = await unsentMailDuring(() =>
      auth.api.requestPasswordReset({ body: { email: data.email.toLowerCase(), redirectTo: RESET_PASSWORD_PATH } }),
    );
    if (failure) throw failure;
  });

/** Makes an account an Autorin or a Mitglied; never the caller's own. */
export const setMemberRole = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(setMemberRoleSchema)
  .handler(({ data, context }) => setAccountRole(userIdFromCtx(context), data.userId, data.role));
