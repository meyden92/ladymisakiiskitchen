import { createServerFn } from '@tanstack/react-start';
import { deleteMemberAccount, listMembersPage, MEMBERS_PAGE_SIZE } from '@/db/queries/members';
import { deleteMemberSchema, listMembersSchema } from '@/schemas/member-schema';
import { appMiddleware } from '@/server/server-fn';

/** One page of the Mitglieder for the author's table. */
export const listMembers = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(listMembersSchema)
  .handler(async ({ data }) => {
    const { rows, total } = await listMembersPage(data);
    return { rows, total, pageCount: Math.max(1, Math.ceil(total / MEMBERS_PAGE_SIZE)) };
  });

/** Deletes a Mitglied's account with everything it holds; its Bewertungen leave the statistics. */
export const deleteMember = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(deleteMemberSchema)
  .handler(({ data }) => deleteMemberAccount(data.userId));
