import { z } from 'zod';

const searchResult = z.object({ messages: z.array(z.object({ ID: z.string() })) });

const mailSchema = z.object({
  ID: z.string(),
  Subject: z.string(),
  To: z.array(z.object({ Address: z.string() })),
  Text: z.string(),
  HTML: z.string(),
});

export type Mail = z.infer<typeof mailSchema>;

/** How long `latestTo` waits for a mail to arrive: the app sends after it answers. */
const ARRIVAL_TIMEOUT_MS = 15_000;

/** Mailpit's API on the stack: the mails the app sent, newest first. */
export function createMailbox(mailpitUrl: string) {
  async function getJson(path: string): Promise<unknown> {
    const response = await fetch(`${mailpitUrl}${path}`);
    if (!response.ok) throw new Error(`Mailpit answered ${response.status} for ${path}`);
    return response.json();
  }

  return {
    /** The newest mail to `address`, waiting until one arrives. */
    async latestTo(address: string): Promise<Mail> {
      const deadline = Date.now() + ARRIVAL_TIMEOUT_MS;
      while (Date.now() < deadline) {
        const { messages } = searchResult.parse(await getJson(`/api/v1/search?limit=1&query=${encodeURIComponent(`to:"${address}"`)}`));
        const [newest] = messages;
        if (newest) return mailSchema.parse(await getJson(`/api/v1/message/${newest.ID}`));
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      throw new Error(`No mail to ${address} arrived within ${ARRIVAL_TIMEOUT_MS / 1000}s`);
    },

    /** The first link in the mail's plain-text body. */
    extractLink(mail: Mail): string {
      const link = mail.Text.match(/https?:\/\/\S+/)?.[0];
      if (!link) throw new Error(`Mail "${mail.Subject}" contains no link`);
      return link;
    },
  };
}

export type Mailbox = ReturnType<typeof createMailbox>;
