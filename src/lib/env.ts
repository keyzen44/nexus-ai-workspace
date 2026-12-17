/**
 * Server-only environment access. Never import this from a client component.
 */
export const serverEnv = {
  get databaseUrl() {
    return process.env.DATABASE_URL ?? ''
  },
  get authSecret() {
    return process.env.AUTH_SECRET ?? ''
  },
  get appUrl() {
    return (process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '')
  },
  get automationSecret() {
    return process.env.AUTOMATION_RUN_SECRET ?? ''
  },
  ai: {
    get apiKey() {
      return process.env.AI_API_KEY ?? process.env.OPENAI_API_KEY ?? ''
    },
    get baseUrl() {
      return (process.env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '')
    },
    get model() {
      return process.env.AI_MODEL ?? 'gpt-4o-mini'
    },
  },
}

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL)
}

export function isAiConfigured() {
  return Boolean(serverEnv.ai.apiKey)
}

export class AppError extends Error {
  code: string
  status: number
  constructor(message: string, options: { code?: string; status?: number } = {}) {
    super(message)
    this.name = 'AppError'
    this.code = options.code ?? 'APP_ERROR'
    this.status = options.status ?? 400
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'You must be signed in to do that.') {
    super(message, { code: 'UNAUTHORIZED', status: 401 })
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have access to this resource.') {
    super(message, { code: 'FORBIDDEN', status: 403 })
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Not found.') {
    super(message, { code: 'NOT_FOUND', status: 404 })
  }
}

export class AiNotConfiguredError extends AppError {
  constructor() {
    super(
      'No AI provider is configured. Add AI_API_KEY (and optionally AI_BASE_URL / AI_MODEL) to your environment to enable NEXUS Intelligence.',
      { code: 'AI_NOT_CONFIGURED', status: 503 },
    )
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many requests. Please slow down and try again shortly.') {
    super(message, { code: 'RATE_LIMITED', status: 429 })
  }
}
