import type { APIRequestContext, APIResponse } from '@playwright/test';
import { expect } from '@playwright/test';
import crypto from 'node:crypto';
import { signBody } from './signature';
import { uniqueEmail } from './testData';

export interface Tenant {
  id: string;
  secret: string;
}

interface SignedCallbackOpts {
  signature?: string;
  signAs?: Tenant;
  omitSignature?: boolean;
}

// Обёртка над HTTP — аналог page object для API-тестов
export class WalletApiClient {
  constructor(private readonly request: APIRequestContext) {}

  // публичный, хотя сейчас его вызывает только registerUser() — это 1:1 с эндпоинтом,
  // пригодится напрямую для будущих негативных тестов регистрации (дубль email и т.п.)
  register(tenantId: string, email: string, password: string): Promise<APIResponse> {
    return this.request.post('/api/v1/auth/register', {
      data: { email, password, tenantId },
    });
  }

  async registerUser(tenant: Tenant, label: string): Promise<{ userId: string; token: string }> {
    const res = await this.register(tenant.id, uniqueEmail(label), 'Passw0rd!');
    expect(res.status()).toBe(201);
    return res.json();
  }

  getBalance(tenantId: string, token: string): Promise<APIResponse> {
    return this.request.get('/api/v1/wallet/balance', {
      headers: { 'X-Tenant-ID': tenantId, Authorization: `Bearer ${token}` },
    });
  }

  pspCallback(
    tenant: Tenant,
    body: {
      userId: string;
      amount: number;
      currency: string;
      status: string;
      idempotencyKey: string;
    },
    opts: SignedCallbackOpts = {}
  ): Promise<APIResponse> {
    return this.sendSignedCallback('/api/v1/psp/callback', tenant, body, opts);
  }

  gspCallback(
    tenant: Tenant,
    body: {
      userId: string;
      roundId: string;
      type: 'bet' | 'win';
      amount: number;
      currency: string;
      idempotencyKey: string;
    },
    opts: SignedCallbackOpts = {}
  ): Promise<APIResponse> {
    return this.sendSignedCallback('/api/v1/gsp/callback', tenant, body, opts);
  }

  private sendSignedCallback(
    url: string,
    tenant: Tenant,
    body: Record<string, unknown>,
    opts: SignedCallbackOpts
  ): Promise<APIResponse> {
    const payload = { tenantId: tenant.id, transactionId: crypto.randomUUID(), ...body };
    const raw = JSON.stringify(payload);
    const headers: Record<string, string> = {};
    if (!opts.omitSignature) {
      headers['X-Signature'] = opts.signature ?? signBody(raw, (opts.signAs ?? tenant).secret);
    }
    return this.request.post(url, { headers, data: raw });
  }
}
