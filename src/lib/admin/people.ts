/** Admin accounts, and a read-only view of visitor accounts. */
import { and, asc, count, desc, eq, ne, sql } from 'drizzle-orm'
import { getDb } from '@/db/client'
import { customers, prompts, savedPrompts, users } from '@/db/schema'
import { claimAttempt } from '@/lib/auth/lockout'
import { hashPassword, verifyPassword } from '@/lib/auth/password'
import { endAdminSessions } from './auth'
import { AdminError } from './errors'

export const MIN_PASSWORD = 8
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function listUsers() {
  return getDb()
    .select({ id: users.id, name: users.name, email: users.email, createdAt: users.createdAt, lockedUntil: users.lockedUntil })
    .from(users)
    .orderBy(asc(users.id))
}

export async function getUser(id: number) {
  const [row] = await getDb().select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.id, id))
  return row ?? null
}

function checkLength(password: string) {
  if (password.length < MIN_PASSWORD) throw new AdminError(`Password must be at least ${MIN_PASSWORD} characters.`)
}

export async function saveUser(id: number | null, values: { email: string; name: string; password: string }, actingUserId: number): Promise<number> {
  const db = getDb()
  const email = values.email.trim().toLowerCase()
  const name = values.name.trim() || null
  if (!EMAIL.test(email)) throw new AdminError('Enter a valid email.')
  if (!id || values.password) checkLength(values.password)
  if (id === actingUserId && values.password) throw new AdminError('Change your own password on the “My password” page.')

  const same = eq(sql`lower(${users.email})`, email)
  const [taken] = await db.select({ id: users.id }).from(users).where(id ? and(same, ne(users.id, id)) : same)
  if (taken) throw new AdminError('A user with that email already exists.')

  const passwordHash = values.password ? await hashPassword(values.password) : undefined
  if (!id) {
    const [row] = await db.insert(users).values({ email, name, passwordHash: passwordHash! }).returning({ id: users.id })
    return row.id
  }
  const changed = await db
    .update(users)
    .set({ email, name, updatedAt: new Date(), ...(passwordHash ? { passwordHash, failedAttempts: 0, lockedUntil: null } : {}) })
    .where(eq(users.id, id))
    .returning({ id: users.id })
  if (!changed.length) throw new AdminError('This user no longer exists.')
  if (passwordHash) await endAdminSessions(id)
  return id
}

export async function deleteUser(id: number, actingUserId: number): Promise<void> {
  // Refusing this also guarantees that one admin always remains.
  if (id === actingUserId) throw new AdminError('You can’t delete yourself.')
  await getDb().delete(users).where(eq(users.id, id))
}

export async function changePassword(userId: number, current: string, next: string, keepToken: string): Promise<void> {
  const db = getDb()
  checkLength(next)
  const [account] = await db.select().from(users).where(eq(users.id, userId))
  if (!account) throw new AdminError('This user no longer exists.')
  // Counted like sign-ins, so a stolen session cannot be used to guess the password.
  if (!(await claimAttempt(users, userId, new Date()))) throw new AdminError('Too many wrong attempts. Wait ten minutes.')
  if (!(await verifyPassword(current, account.passwordHash))) throw new AdminError('The current password is not right.')
  await db.update(users).set({ passwordHash: await hashPassword(next), failedAttempts: 0, lockedUntil: null, updatedAt: new Date() }).where(eq(users.id, userId))
  await endAdminSessions(userId, keepToken)
}

export const CUSTOMERS_PER_PAGE = 30

export async function listCustomers(page: number) {
  const db = getDb()
  const [{ total }] = await db.select({ total: count() }).from(customers)
  const docs = await db
    .select({ id: customers.id, name: customers.name, email: customers.email, createdAt: customers.createdAt, savedCount: count(savedPrompts.promptId) })
    .from(customers)
    .leftJoin(savedPrompts, eq(savedPrompts.customerId, customers.id))
    .groupBy(customers.id)
    .orderBy(desc(customers.createdAt), desc(customers.id))
    .limit(CUSTOMERS_PER_PAGE)
    .offset((Math.max(1, page) - 1) * CUSTOMERS_PER_PAGE)
  return { docs, totalDocs: total, totalPages: Math.max(1, Math.ceil(total / CUSTOMERS_PER_PAGE)), page: Math.max(1, page) }
}

export async function getCustomer(id: number) {
  const db = getDb()
  const [customer] = await db
    .select({ id: customers.id, name: customers.name, email: customers.email, createdAt: customers.createdAt })
    .from(customers)
    .where(eq(customers.id, id))
  if (!customer) return null
  const saved = await db
    .select({ id: prompts.id, title: prompts.title, status: prompts.status })
    .from(savedPrompts)
    .innerJoin(prompts, eq(prompts.id, savedPrompts.promptId))
    .where(eq(savedPrompts.customerId, id))
    .orderBy(asc(savedPrompts.position), asc(savedPrompts.createdAt))
  return { ...customer, saved }
}
