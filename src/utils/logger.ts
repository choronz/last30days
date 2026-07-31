/**
 * Logger for last30days providers.
 * Mirrors Python lib/log.py source_log pattern (tty_only=False always).
 */

import process from "node:process";

const SOURCE_LABEL_MAX = 12;

export function sourceLog(
  source: string,
  message: string,
  ttyOnly = false,
): void {
  // Always write — never silently drop in non-TTY contexts.
  const padded = source.padEnd(SOURCE_LABEL_MAX);
  const line = `[${padded}] ${message}`;
  process.stderr.write(line + "\n");
}

export function debugLog(message: string): void {
  if (process.env.LAST30DAYS_DEBUG) {
    process.stderr.write(`[DEBUG] ${message}\n`);
  }
}
