import { z } from 'zod'
import { passwordIssues } from '@/lib/auth/password'

const email = z
  .string()
  .trim()
  .min(1, 'Email is required.')
  .email('Enter a valid email address.')
  .max(254)
  .transform((value) => value.toLowerCase())

export const passwordSchema = z.string().min(1, 'Password is required.').superRefine((value, ctx) => {
  for (const issue of passwordIssues(value)) ctx.addIssue({ code: 'custom', message: issue })
})

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your name.').max(80, 'Name is too long.'),
  email,
  password: passwordSchema,
})

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required.'),
})

export const forgotPasswordSchema = z.object({ email })

export const resetPasswordSchema = z.object({
  token: z.string().min(10, 'This reset link is invalid.'),
  password: passwordSchema,
})

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
