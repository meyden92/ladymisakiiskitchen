import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../env';
import { UserFacingError } from '../errors';

// Server-only module. Do NOT import from client components.

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
}

let transport: Transporter | undefined;

/** Created on first send, so importing this module never reads the environment. */
function getTransport(): Transporter {
  transport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
  });
  return transport;
}

/** Sends one mail. A failure is logged and surfaces as a German message the visitor can act on. */
export async function sendMail({ to, subject, text, html }: Mail): Promise<void> {
  try {
    await getTransport().sendMail({ from: env.MAIL_FROM, to, subject, text, html });
  } catch (error) {
    console.error('[mail] sending failed', { subject, error });
    throw new UserFacingError('Die E-Mail konnte gerade nicht verschickt werden. Versuch es gleich noch einmal.', 503);
  }
}
