// src/utils/logger.ts

/* eslint-disable no-console */

function log(...args: unknown[]): void {
  if (__DEV__) console.log(...args);
}

function warn(...args: unknown[]): void {
  if (__DEV__) console.warn(...args);
}

function error(...args: unknown[]): void {
  if (__DEV__) console.error(...args);
}

export const logger = { log, warn, error };
