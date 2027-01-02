/**
 * Logging-related constants for Tauri service
 */

// Internal marker used by Rust log_frontend command
export const FRONTEND_MARKER = '[WDIO-FRONTEND]' as const;

// User-facing log prefixes
export const PREFIXES = {
  frontend: '[Tauri:Frontend]' as const,
  backend: '[Tauri:Backend]' as const,
} as const;
