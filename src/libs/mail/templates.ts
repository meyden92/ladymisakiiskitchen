import { env } from '../env';

type Template = { subject: string; text: string; html: string };

/*
 * Mail clients know no CSS custom properties, so the branding colours are
 * written out here: the values of --color-bg, --color-surface, --color-text,
 * --color-text-muted and --color-primary from docs/branding/README.md. This
 * file is the one allowed exception to "colours only through tokens".
 */
const COLOR = {
  bg: '#18161B',
  surface: '#232027',
  text: '#F3EEF4',
  muted: '#B5ACB8',
  primary: '#F49AC1',
} as const;

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

/** One mail: a dark header with the logo, a paragraph, a button and the plain link. */
function layout({
  subject,
  intro,
  button,
  url,
  outro,
}: {
  subject: string;
  intro: string;
  button: string;
  url: string;
  outro: string;
}): Template {
  const logo = new URL('/apple-touch-icon.png', env.BETTER_AUTH_URL).toString();
  const href = escapeHtml(url);
  const html = `<!doctype html>
<html lang="de">
<body style="margin:0;padding:0;background:${COLOR.bg};font-family:Arial,Helvetica,sans-serif;color:${COLOR.text};">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLOR.bg};padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:${COLOR.surface};border-radius:16px;overflow:hidden;">
        <tr><td style="background:${COLOR.bg};padding:24px;text-align:center;">
          <img src="${escapeHtml(logo)}" width="64" height="64" alt="JulsKitchen" style="display:inline-block;border:0;">
        </td></tr>
        <tr><td style="padding:32px 32px 8px;font-size:16px;line-height:1.6;">
          <p style="margin:0 0 16px;">Hallo!</p>
          <p style="margin:0 0 24px;">${escapeHtml(intro)}</p>
          <p style="margin:0 0 24px;text-align:center;">
            <a href="${href}" style="display:inline-block;background:${COLOR.primary};color:${COLOR.bg};text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:999px;">${escapeHtml(button)}</a>
          </p>
          <p style="margin:0 0 16px;color:${COLOR.muted};font-size:14px;">Falls der Button nicht funktioniert, kopier diesen Link in deinen Browser:<br><a href="${href}" style="color:${COLOR.primary};word-break:break-all;">${href}</a></p>
          <p style="margin:0 0 24px;color:${COLOR.muted};font-size:14px;">${escapeHtml(outro)}</p>
        </td></tr>
      </table>
      <p style="color:${COLOR.muted};font-size:12px;margin:16px 0 0;">JulsKitchen</p>
    </td></tr>
  </table>
</body>
</html>`;
  const text = `Hallo!\n\n${intro}\n\n${button}:\n${url}\n\n${outro}\n\nJulsKitchen\n`;
  return { subject, text, html };
}

/** The mail that confirms a new account's address. */
export function verifyEmail({ url }: { url: string }): Template {
  return layout({
    subject: 'Bestätige deine E-Mail-Adresse',
    intro: 'Schön, dass du bei JulsKitchen mitmachen möchtest. Bestätige bitte deine E-Mail-Adresse, dann ist dein Konto startklar.',
    button: 'E-Mail-Adresse bestätigen',
    url,
    outro: 'Der Link gilt 24 Stunden. Wenn du dich nicht registriert hast, kannst du diese Mail einfach ignorieren.',
  });
}

/** The mail with the link to set a new password. */
export function resetPassword({ url }: { url: string }): Template {
  return layout({
    subject: 'Setz dein Passwort zurück',
    intro: 'Du möchtest ein neues Passwort für dein Konto bei JulsKitchen festlegen. Über den Button geht das in einem Schritt.',
    button: 'Neues Passwort festlegen',
    url,
    outro:
      'Der Link gilt eine Stunde und funktioniert nur einmal. Wenn du das nicht warst, ignorier diese Mail einfach, dein Passwort bleibt dann unverändert.',
  });
}

/** The invitation the Autorin sends from the member list: its link sets the first password. */
export function inviteMember({ url }: { url: string }): Template {
  return layout({
    subject: 'Du bist zu JulsKitchen eingeladen',
    intro: 'Jul hat dir ein Konto bei JulsKitchen angelegt. Leg über den Button dein Passwort fest, dann kannst du dich anmelden.',
    button: 'Passwort festlegen',
    url,
    outro:
      'Der Link gilt eine Stunde und funktioniert nur einmal. Ist er abgelaufen, fordere unter „Passwort vergessen“ einen neuen an. Die Einladung verfällt nach 7 Tagen.',
  });
}
