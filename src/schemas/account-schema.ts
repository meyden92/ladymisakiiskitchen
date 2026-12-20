import { z } from 'zod';
import { STATUS_MAX_LENGTH, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from '@/libs/limits';

/** Global Constraint: passwords have at least 10 characters. */
export const PASSWORD_MIN_LENGTH = 10;

export const emailSchema = z.email('Bitte gib eine gültige E-Mail-Adresse ein.');

/** A Benutzername: letters (umlauts included), digits, `.`, `_` and `-`. */
export const usernameSchema = z
  .string()
  .trim()
  .min(USERNAME_MIN_LENGTH, `Dein Benutzername braucht mindestens ${USERNAME_MIN_LENGTH} Zeichen.`)
  .max(USERNAME_MAX_LENGTH, `Dein Benutzername hat höchstens ${USERNAME_MAX_LENGTH} Zeichen.`)
  .regex(/^[\p{L}\p{N}._-]+$/u, 'Erlaubt sind Buchstaben, Ziffern, Punkt, Unterstrich und Bindestrich.');

export const newPasswordSchema = z.string().min(PASSWORD_MIN_LENGTH, `Dein Passwort braucht mindestens ${PASSWORD_MIN_LENGTH} Zeichen.`);

const passwordSchema = z.string().min(1, 'Bitte gib dein Passwort ein.');

export const registerSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  password: newPasswordSchema,
  /** The honeypot: hidden from people, so only a bot fills it. */
  website: z.string(),
});

export const signInSchema = z.object({ email: emailSchema, password: passwordSchema });

export const usernameOnlySchema = z.object({ username: usernameSchema });

export const emailOnlySchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z.object({ password: newPasswordSchema });

export const changePasswordSchema = z.object({ currentPassword: passwordSchema, newPassword: newPasswordSchema });

export const deleteAccountSchema = z.object({ password: passwordSchema });

/** A Status as the form edits it; an empty field means none. */
export const statusSchema = z.object({
  status: z.string().trim().max(STATUS_MAX_LENGTH, `Dein Status hat höchstens ${STATUS_MAX_LENGTH} Zeichen.`),
});
