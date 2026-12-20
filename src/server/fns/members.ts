import { createServerFn } from '@tanstack/react-start';
import { deleteMemberAccount, listMembersPage } from '@/db/queries/members';
import { deleteMemberSchema, listMembersSchema } from '@/schemas/member-schema';
import { appMiddleware } from '@/server/server-fn';

/** One page of the Mitglieder for the author's table. */
export const listMembers = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(listMembersSchema)
  .handler(({ data }) => listMembersPage(data));

/** Deletes a Mitglied's account with everything it holds; its Bewertungen leave the statistics. */
export const deleteMember = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(deleteMemberSchema)
  .handler(({ data }) => deleteMemberAccount(data.userId));
