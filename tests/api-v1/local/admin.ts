// The admin account the seed creates in the throwaway database. The password
// comes from the local, gitignored .env: this repository is public.
const password = process.env.LOCAL_ADMIN_PASSWORD
if (!password) throw new Error('Set LOCAL_ADMIN_PASSWORD in .env (any random value) before seeding or checking.')

export const LOCAL_ADMIN = { email: 'local-admin@example.test', password }
