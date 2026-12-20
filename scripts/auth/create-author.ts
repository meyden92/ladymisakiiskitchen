/**
 * Creates an author account, or makes an existing account an author. Further
 * authors are usually made in the member list; this script makes the first.
 *
 *   bun run auth:create-author <email> [benutzername]
 *
 * A new account is created confirmed, with the given Benutzername (left out,
 * it is asked for at the first sign-in) and the password read from stdin
 * (typed hidden, or piped as two lines: password and confirmation). An
 * existing confirmed account keeps its password. An unconfirmed one is
 * refused: anyone could have registered the address, and promoting it would
 * hand the author's role to whoever set its password. Its messages are German, for the operator. It loads the real auth
 * instance and so needs the app's full environment; run it where the app runs.
 */
import { emailSchema, newPasswordSchema, usernameSchema } from '../../src/schemas/account-schema';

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

/** Creates a confirmed author account with a password, hashed by better-auth so it matches sign-in. */
async function createAuthorAccount(email: string, username: string | null, password: string): Promise<void> {
  const [{ auth }, { insertAuthor }] = await Promise.all([import('../../src/libs/auth/auth'), import('../../src/db/queries/auth')]);
  const ctx = await auth.$context;
  await insertAuthor(email, username, await ctx.password.hash(password));
}

async function main() {
  const parsedEmail = emailSchema.safeParse(process.argv[2]);
  if (!parsedEmail.success) fail('Aufruf: bun run auth:create-author <email> [benutzername]');
  const email = parsedEmail.data.toLowerCase();
  const parsedUsername = process.argv[3] === undefined ? null : usernameSchema.safeParse(process.argv[3]);
  if (parsedUsername && !parsedUsername.success) fail(parsedUsername.error.issues[0]?.message ?? 'Ungültiger Benutzername.');
  const username = parsedUsername?.data ?? null;

  const { findUserByEmail, promoteToAuthor } = await import('../../src/db/queries/auth');
  const existing = await findUserByEmail(email);

  if (existing && !existing.emailVerified) {
    fail(`Das Konto ${email} ist noch nicht bestätigt. Lösch es und führ das Skript dann noch einmal aus.`);
  }

  if (existing) {
    await promoteToAuthor(existing.id);
    console.log(`\n✔ ${email} ist jetzt Autorin und behält das Passwort.\n`);
    process.exit(0);
  }

  const password = await promptHidden('Passwort (mindestens 10 Zeichen): ');
  const parsedPassword = newPasswordSchema.safeParse(password);
  if (!parsedPassword.success) fail('Das Passwort braucht mindestens 10 Zeichen.');
  if ((await promptHidden('Passwort wiederholen: ')) !== password) fail('Die Passwörter stimmen nicht überein.');

  if (username !== null) {
    const { isUsernameTaken } = await import('../../src/db/queries/account');
    if (await isUsernameTaken(username)) fail(`Der Benutzername ${username} ist schon vergeben.`);
  }

  await createAuthorAccount(email, username, password);
  console.log(`\n✔ Das Autorinnen-Konto ${email} ist angelegt.\n`);
  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
