// Sets a new admin password and lifts any lockout. For when nobody can sign in.
//
//   node admin-password.mjs                 lists the admin accounts
//   node admin-password.mjs you@example.com asks for the new password, twice
//
// Needs DATABASE_URI, which the app's container already has. It uses only `pg`
// and Node, because the production image has no TypeScript tooling. The password
// is typed at a prompt (or piped in), never passed as an argument, so it does not
// land in the shell history or the process list.
import { randomBytes, scryptSync } from 'node:crypto'
import { createInterface } from 'node:readline'
import pg from 'pg'

const MIN_LENGTH = 12
const email = process.argv[2]?.trim().toLowerCase()

function fail(message) {
  console.error(message)
  process.exit(1)
}

/** Two lines: hidden when typed at a terminal, or piped in. */
async function readPasswords() {
  const terminal = Boolean(process.stdin.isTTY)
  const lines = createInterface({ input: process.stdin, output: terminal ? process.stdout : undefined, terminal })
  if (terminal) lines._writeToOutput = () => {}
  const queue = []
  const waiting = []
  lines.on('line', (line) => (waiting.length ? waiting.shift()(line) : queue.push(line)))
  lines.on('close', () => waiting.splice(0).forEach((resolve) => resolve('')))
  const next = () => new Promise((resolve) => (queue.length ? resolve(queue.shift()) : waiting.push(resolve)))
  const ask = async (question) => {
    process.stdout.write(question)
    const answer = await next()
    process.stdout.write('\n')
    return answer
  }
  const first = await ask('New password (hidden): ')
  const second = await ask('Type it again: ')
  lines.close()
  return [first, second]
}

/** The format lib/auth/password.ts verifies. */
function hash(password) {
  const salt = randomBytes(16)
  const key = scryptSync(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 128 * 1024 * 1024 })
  return `scrypt$32768$8$3$${salt.toString('base64')}$${key.toString('base64')}`
}

if (!process.env.DATABASE_URI) fail('Set DATABASE_URI.')
const client = new pg.Client({ connectionString: process.env.DATABASE_URI })
await client.connect()
try {
  const { rows } = await client.query('SELECT id, email, name, locked_until FROM cms.users ORDER BY id')
  const account = rows.find((row) => row.email.toLowerCase() === email)
  if (!account) {
    console.log(email ? `No admin account with the address ${email}. The admin accounts are:` : 'Admin accounts:')
    for (const row of rows) console.log(`  ${row.email}${row.locked_until > new Date() ? '  (locked)' : ''}`)
    if (email) process.exitCode = 1
    else console.log('\nRun again with one of these addresses to set its password.')
  } else {
    console.log(`Setting a new password for ${account.email}.`)
    const [password, again] = await readPasswords()
    if (password.length < MIN_LENGTH) throw new Error(`Use at least ${MIN_LENGTH} characters. Nothing was changed.`)
    if (password !== again) throw new Error('The two entries differ. Nothing was changed.')
    await client.query('BEGIN')
    await client.query('UPDATE cms.users SET password_hash = $1, failed_attempts = 0, locked_until = NULL, updated_at = now() WHERE id = $2', [hash(password), account.id])
    await client.query('DELETE FROM cms.user_sessions WHERE user_id = $1', [account.id])
    await client.query('COMMIT')
    console.log('Done. The account is unlocked and signed out everywhere.')
  }
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
} finally {
  await client.end()
}
