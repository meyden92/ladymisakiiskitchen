import { z } from 'zod';
import { NOTE_MAX_LENGTH } from '@/libs/limits';

/** What the Notiz editor submits; an empty text deletes the Notiz. */
export const noteFormSchema = z.object({
  text: z.string().trim().max(NOTE_MAX_LENGTH, `Deine Notiz darf höchstens ${NOTE_MAX_LENGTH} Zeichen haben.`),
});
