import { z } from 'zod';
import { ROLES } from '@/libs/auth/roles';
import { emailSchema } from './account-schema';
import { idSchema } from './id-schema';

export const listMembersSchema = z.object({ q: z.string().trim().max(254).default(''), page: z.number().int().min(1).default(1) });

export const deleteMemberSchema = z.object({ userId: idSchema });

export const inviteMemberSchema = z.object({ email: emailSchema });

export const setMemberRoleSchema = z.object({ userId: idSchema, role: z.enum(ROLES) });
