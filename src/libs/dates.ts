// The app's people live in Germany: dates show in Berlin time, whatever the server's or browser's zone.

/** „20.12.2026, 14:05“: when the Autorin last changed something. */
export const changedAtFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Berlin' });

/** „20.12.2026“: a day, such as a Mitglied's registration. */
export const dayFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeZone: 'Europe/Berlin' });
