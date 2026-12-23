import type { Access, PayloadRequest } from 'payload'

/**
 * Staff accounts live in `users`; `customers` is a public self-signup
 * collection. Payload's default access is "any logged-in account", so every
 * write must be restricted explicitly or a visitor who signs up can do it.
 */
export const isAdmin = ({ req }: { req: PayloadRequest }): boolean => req.user?.collection === 'users'

export const adminOnlyWrites: { create: Access; update: Access; delete: Access } = {
  create: isAdmin,
  update: isAdmin,
  delete: isAdmin,
}
