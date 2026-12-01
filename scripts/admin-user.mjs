// Creates or updates a dashboard admin. Run where DATABASE_URL is set, e.g.
// inside the app container on Dokploy:
//   node scripts/admin-user.mjs add you@example.com            (asks for a password)
//   node scripts/admin-user.mjs password you@example.com       (new password)
//   node scripts/admin-user.mjs reset-2fa you@example.com      (lost phone)
//   node scripts/admin-user.mjs disable you@example.com
// ADMIN_PASSWORD=… skips the prompt. Passwords: 12+ characters.
// Hash format matches src/lib/admin/crypto.ts (scrypt).
import { randomBytes, scrypt } from "node:crypto";
import { createInterface } from "node:readline";
import postgres from "postgres";

const [cmd, rawEmail] = process.argv.slice(2);
const email = rawEmail?.trim().toLowerCase();
const usage = () => {
  console.error(
    "usage: node scripts/admin-user.mjs add|password|reset-2fa|disable <email>",
  );
  process.exit(2);
};
if (!email || !["add", "password", "reset-2fa", "disable"].includes(cmd))
  usage();
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

function hash(pw) {
  const salt = randomBytes(16);
  const [N, r, p] = [2 ** 15, 8, 1];
  return new Promise((res, rej) =>
    scrypt(pw, salt, 32, { N, r, p, maxmem: 64 * 1024 * 1024 }, (e, k) =>
      e
        ? rej(e)
        : res(
            [
              "scrypt",
              N,
              r,
              p,
              salt.toString("base64url"),
              k.toString("base64url"),
            ].join("$"),
          ),
    ),
  );
}

/** Reads a line without echoing it. */
function ask(q) {
  if (process.env.ADMIN_PASSWORD)
    return Promise.resolve(process.env.ADMIN_PASSWORD);
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  });
  rl._writeToOutput = (s) => rl.output.write(s.includes(q) ? s : "");
  return new Promise((res) =>
    rl.question(q, (a) => {
      rl.close();
      process.stdout.write("\n");
      res(a);
    }),
  );
}

async function newPassword() {
  const a = await ask("Password: ");
  if (a.length < 12) throw new Error("use at least 12 characters");
  if (!process.env.ADMIN_PASSWORD && a !== (await ask("Again: ")))
    throw new Error("passwords don't match");
  return hash(a);
}

const sql = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  if (cmd === "add") {
    const h = await newPassword();
    // from the server's shell = an owner; owners invite the rest in /admin/team
    await sql`INSERT INTO admin_users (email, password_hash, role) VALUES (${email}, ${h}, 'owner')
              ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, disabled = false, role = 'owner'`;
    console.log(
      `✓ ${email} is an owner and can sign in at /admin (2FA is set up on first sign-in)`,
    );
  } else {
    const [u] = await sql`SELECT id FROM admin_users WHERE email = ${email}`;
    if (!u) throw new Error(`no admin ${email}`);
    if (cmd === "password")
      await sql`UPDATE admin_users SET password_hash = ${await newPassword()} WHERE id = ${u.id}`;
    if (cmd === "reset-2fa")
      await sql`UPDATE admin_users SET totp_secret = NULL, totp_enabled = false, totp_last_step = NULL WHERE id = ${u.id}`;
    if (cmd === "disable")
      await sql`UPDATE admin_users SET disabled = true WHERE id = ${u.id}`;
    // any change signs them out everywhere
    await sql`DELETE FROM admin_sessions WHERE user_id = ${u.id}`;
    console.log(`✓ ${cmd} done for ${email}; their sessions were signed out`);
  }
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
