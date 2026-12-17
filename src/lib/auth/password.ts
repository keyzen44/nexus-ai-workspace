import bcrypt from 'bcryptjs'

const ROUNDS = 12

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, ROUNDS)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await bcrypt.compare(password, hash)
  } catch {
    return false
  }
}

/** Reject the most common weak passwords before they ever reach the hasher. */
const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  '12345678',
  '123456789',
  'qwerty123',
  'letmein',
  'iloveyou',
  'admin123',
  'welcome1',
  'nexus123',
])

export function passwordIssues(password: string): string[] {
  const issues: string[] = []
  if (password.length < 10) issues.push('Use at least 10 characters.')
  if (!/[a-zA-Z]/.test(password)) issues.push('Include at least one letter.')
  if (!/[0-9]/.test(password)) issues.push('Include at least one number.')
  if (COMMON_PASSWORDS.has(password.toLowerCase())) issues.push('This password is too common.')
  return issues
}
