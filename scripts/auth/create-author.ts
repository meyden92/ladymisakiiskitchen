/**
 * Creates the author's account, or makes an existing account the author.
 *
 *   bun run auth:create-author <email>
 *
 * A new account is created confirmed, with the password read from stdin
 * (typed hidden, or piped as two lines: password and confirmation). An
 * existing confirmed account keeps its password. An unconfirmed one is
 * refused: anyone could have registered the address, and promoting it would
 * hand the author's role to whoever set its password. There is only ever one
 * author: the script refuses while another account holds the role. Its
 * messages are German, for the operator. It loads the real auth
 * instance and so needs the app's full environment; run it where the app runs.
 */
import { emailSchema, newPasswordSchema } from '../../src/schemas/account-schema';

function fail(message: string): never {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

/**
 * Input read from stdin but not yet consumed. A pipe delivers every line in one
 * chunk, so discarding the remainder after a prompt loses every later answer.
 */
let pending = '';

/** Takes the next complete line out of `pending`, or null if there is none. */
function takeBufferedLine(): string | null {
  const breakAt = pending.search(/\r|\n/);
  if (breakAt === -1) return null;
  const line = pending.slice(0, breakAt);
  pending = pending.slice(breakAt + 1).replace(/^\n/, '');
  return line;
}

/** Reads a line from stdin without echoing it. */
async function promptHidden(question: string): Promise<string> {
  process.stdout.write(question);

  const buffered = takeBufferedLine();
  if (buffered !== null) {
    process.stdout.write('\n');
    return buffered;
  }

  const stdin = process.stdin;
  const wasRaw = stdin.isRaw;
  if (stdin.isTTY) stdin.setRawMode(true);
  stdin.resume();

  const answer = await new Promise<string>((resolve) => {
    const onData = (chunk: Buffer) => {
      pending += chunk.toString('utf8');

      // Ctrl-C has to be handled by hand while the terminal is raw.
      if (pending.includes('\u0003')) {
        if (stdin.isTTY) stdin.setRawMode(wasRaw ?? false);
        process.stdout.write('\n');
        process.exit(130);
      }

      // Backspace, likewise: raw mode delivers it instead of applying it.
      pending = pending.replace(/[^\u007f\b]?[\u007f\b]/g, '');

      const line = takeBufferedLine();
      if (line === null) return;

      stdin.off('data', onData);
      if (stdin.isTTY) stdin.setRawMode(wasRaw ?? false);
      process.stdout.write('\n');
      stdin.pause();
      resolve(line);
    };

    stdin.on('data', onData);
  });

  return answer;
}

/** Creates a confirmed author account with a password, through better-auth so the hash matches sign-in. */
async function createAuthorAccount(email: string, password: string): Promise<void> {
  const { auth } = await import('../../src/libs/auth/auth');
  const ctx = await auth.$context;
  const created = await ctx.internalAdapter.createUser(
    { email, name: '', emailVerified: true, role: 'author' },
    // The provisioning source better-auth's own sign-up passes for password accounts.
    { method: 'email-password' },
  );
  await ctx.internalAdapter.linkAccount({
    userId: created.id,
    providerId: 'credential',
    accountId: created.id,
    password: await ctx.password.hash(password),
  });
}

async function main() {
  const parsedEmail = emailSchema.safeParse(process.argv[2]);
  if (!parsedEmail.success) fail('Aufruf: bun run auth:create-author <email>');
  const email = parsedEmail.data.toLowerCase();

  const { findOtherAuthor, findUserByEmail, promoteToAuthor } = await import('../../src/db/queries/auth');
  const existing = await findUserByEmail(email);

  if (existing && !existing.emailVerified) {
    fail(`Das Konto ${email} ist noch nicht bestätigt. Lösch es und führ das Skript dann noch einmal aus.`);
  }

  const otherAuthor = await findOtherAuthor(existing?.id ?? null);
  if (otherAuthor) fail(`${otherAuthor.email} ist schon die Autorin. Es kann nur eine geben.`);

  if (existing) {
    await promoteToAuthor(existing.id);
    console.log(`\n✔ ${email} ist jetzt die Autorin und behält ihr Passwort.\n`);
    process.exit(0);
  }

  const password = await promptHidden('Passwort (mindestens 10 Zeichen): ');
  const parsedPassword = newPasswordSchema.safeParse(password);
  if (!parsedPassword.success) fail('Das Passwort braucht mindestens 10 Zeichen.');
  if ((await promptHidden('Passwort wiederholen: ')) !== password) fail('Die Passwörter stimmen nicht überein.');

  await createAuthorAccount(email, password);
  console.log(`\n✔ Das Konto der Autorin ${email} ist angelegt.\n`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
