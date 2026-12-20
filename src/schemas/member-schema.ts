import { z } from 'zod';
import { idSchema } from './id-schema';

export const listMembersSchema = z.object({ q: z.string().trim().max(254).default(''), page: z.number().int().min(1).default(1) });

export const deleteMemberSchema = z.object({ userId: idSchema });
