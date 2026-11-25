import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  AxiosError,
  AxiosHeaders,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import apiClient from './api';

/** Build a successful axios response without touching the network. */
const buildResponse = <T>(
  config: InternalAxiosRequestConfig,
  data: T,
): AxiosResponse<T> => ({
  data,
  status: 200,
  statusText: 'OK',
  headers: new AxiosHeaders(),
  config,
});

/** Swap the client's adapter for a stub; restored in afterEach. */
const useAdapter = (
  handler: (config: InternalAxiosRequestConfig) => Promise<AxiosResponse>,
): void => {
  apiClient.defaults.adapter = handler;
};

const buildAxiosError = (message: string, status: number, body: unknown): AxiosError => {
  const config = { headers: new AxiosHeaders() } as InternalAxiosRequestConfig;
  return new AxiosError(message, 'ERR_BAD_REQUEST', config, undefined, {
    data: body,
    status,
    statusText: 'Bad Request',
    headers: new AxiosHeaders(),
    config,
  });
};

const originalAdapter = apiClient.defaults.adapter;

describe('apiClient response interceptor', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  afterEach(() => {
    apiClient.defaults.adapter = originalAdapter;
    sessionStorage.clear();
  });

  it('unwraps the { success, data } envelope into response.data', async () => {
    useAdapter(async (config) =>
      buildResponse(config, { success: true, data: { id: 'rule-1', name: 'Promo' } }),
    );

    const response = await apiClient.get('/discounts');

    expect(response.data).toEqual({ id: 'rule-1', name: 'Promo' });
  });

  it('leaves non-enveloped responses untouched', async () => {
    const payload = { success: false, items: [1, 2, 3] };
    useAdapter(async (config) => buildResponse(config, payload));

    const response = await apiClient.get('/plain');

    // No `data` key alongside `success`, so the body is passed through as-is.
    expect(response.data).toEqual(payload);
  });

  it('replaces the axios error message with the backend { error } message', async () => {
    useAdapter(async () => {
      throw buildAxiosError('Request failed with status code 400', 400, {
        error: 'Stok produk tidak mencukupi',
      });
    });

    await expect(apiClient.post('/pos/checkout', {})).rejects.toMatchObject({
      message: 'Stok produk tidak mencukupi',
    });
  });

  it('keeps the original message when the error body has no usable error field', async () => {
    useAdapter(async () => {
      throw buildAxiosError('Request failed with status code 500', 500, { error: '   ' });
    });

    await expect(apiClient.get('/boom')).rejects.toMatchObject({
      message: 'Request failed with status code 500',
    });
  });

  it('attaches the stored JWT as a Bearer token on requests', async () => {
    sessionStorage.setItem('fidelia_token', 'token-123');
    let authorization: string | null | undefined;
    let requestUrl: string | undefined;

    useAdapter(async (config) => {
      authorization = config.headers?.get('Authorization')?.toString();
      requestUrl = config.url;
      return buildResponse(config, { ok: true });
    });

    await apiClient.get('/auth/me');

    expect(authorization).toBe('Bearer token-123');
    expect(requestUrl).toBe('/auth/me');
  });

  it('omits the Authorization header when no token is stored', async () => {
    let authorization: string | null | undefined = 'not-set';

    useAdapter(async (config) => {
      authorization = config.headers?.get('Authorization')?.toString() ?? null;
      return buildResponse(config, { ok: true });
    });

    await apiClient.get('/public');

    expect(authorization).toBeNull();
  });
});
