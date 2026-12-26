import type { components } from '@repo/dfe-engine-types';
import { http, HttpResponse } from 'msw';

type TSchemas = components['schemas'];

/** The problem body the engine refuses a request with. */
const refusal = (status: number, code: string, detail: string) =>
  HttpResponse.json(
    { type: 'about:blank', title: 'Refused', status, code, detail },
    { status },
  );

export const recovery = {
  admin: {
    mockedUrl: '/api/v1/auth/recovery/admin',
    post: {
      success: () =>
        http.post(recovery.admin.mockedUrl, () =>
          HttpResponse.json({ username: 'string', action: 'created' }),
        ),
      error: (status = 409, code = 'not_a_local_admin', detail = 'Refused') =>
        http.post(recovery.admin.mockedUrl, () =>
          refusal(status, code, detail),
        ),
    },
  },
  login: {
    mockedUrl: '/api/v1/auth/recovery/login',
    post: {
      success: () =>
        http.post(recovery.login.mockedUrl, () =>
          HttpResponse.json({
            access_token: 'recovery-session',
            expires_in: 3600,
            user_id: 'recovery-token:00000000',
            roles: [],
            recovery_session: true,
            remaining: 9,
          }),
        ),
    },
  },
  tokens: {
    mockedUrl: '/api/v1/auth/recovery/tokens',
    get: {
      success: (mockedResponse: Partial<TSchemas['RecoveryTokenSet']> = {}) =>
        http.get(recovery.tokens.mockedUrl, () =>
          HttpResponse.json({
            issued_at: '',
            issued_by: '',
            issued: 0,
            remaining: 0,
            ...mockedResponse,
          }),
        ),
      error: (status = 409, code = 'recovery_tokens_unavailable') =>
        http.get(recovery.tokens.mockedUrl, () =>
          refusal(status, code, 'Refused'),
        ),
    },
    post: {
      success: (
        mockedResponse: Partial<TSchemas['IssuedRecoveryTokens']> = {},
      ) =>
        http.post(recovery.tokens.mockedUrl, () =>
          HttpResponse.json(
            {
              tokens: ['dfe_rt_fake_one', 'dfe_rt_fake_two'],
              issued_at: '2026-12-25T00:00:00+00:00',
              remaining: 2,
              live: true,
              git: {
                enabled: true,
                auto_merge: true,
                committed: true,
                merged: true,
              },
              ...mockedResponse,
            },
            { status: 201 },
          ),
        ),
    },
  },
};
