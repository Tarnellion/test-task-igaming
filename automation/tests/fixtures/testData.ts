import type { APIResponse } from '@playwright/test';
import crypto from 'node:crypto';

// Уникальный email на тест — параллельные воркеры Playwright не должны сталкиваться
export function uniqueEmail(label: string): string {
  return `${label}.${crypto.randomUUID()}@example.test`;
}

export function uniqueKey(label: string): string {
  return `${label}-${crypto.randomUUID()}`;
}

// Для race-тестов: сколько из параллельных ответов реально применились, а сколько — дубли
export async function countOutcomes(responses: APIResponse[]): Promise<{ applied: number; duplicate: number }> {
  const bodies = await Promise.all(responses.map((r) => r.json()));
  return {
    applied: bodies.filter((b) => b.applied === true).length,
    duplicate: bodies.filter((b) => b.duplicate === true).length,
  };
}
