import { z } from 'zod';

/** A Notiz holds 1–5000 characters (the table's CHECK counts the same bound). */
export const NOTE_MAX_LENGTH = 5000;

/** What the Notiz editor submits; an empty text deletes the Notiz. */
export const noteFormSchema = z.object({
  text: z.string().trim().max(NOTE_MAX_LENGTH, `Deine Notiz darf höchstens ${NOTE_MAX_LENGTH} Zeichen haben.`),
});
