/**
 * HTTP client for last30days providers.
 * Mirrors Python lib/http.py patterns adapted for the agentic runtime.
 */

import axios, { type AxiosInstance, type AxiosRequestConfig } from "axios";

export const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

export class HTTPError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "HTTPError";
    this.status = status;
  }
}

export interface HttpClient {
  get<T = unknown>(url: string, config?: AxiosRequestConfig): Promise<T>;
  post<T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T>;
}

export function createHttpClient(timeout = 30000): AxiosInstance {
  return axios.create({
    timeout,
    headers: {
      "User-Agent": BROWSER_USER_AGENT,
      "Content-Type": "application/json",
    },
  });
}

/**
 * GET with retries and error classification.
 */
export async function httpGet<T = unknown>(
  client: AxiosInstance,
  url: string,
  retries = 2,
): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { data } = await client.get<T>(url);
      return data;
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status && err.response.status >= 500 && attempt < retries) {
        await sleep(1000 * (attempt + 1));
        continue;
      }
      return null;
    }
  }
  return null;
}

/**
 * POST with retries and error classification.
 */
export async function httpPost<T = unknown>(
  client: AxiosInstance,
  url: string,
  data?: unknown,
  retries = 2,
): Promise<T | null> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const { data: response } = await client.post<T>(url, data);
      return response;
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status && err.response.status >= 500 && attempt < retries) {
        await sleep(1000 * (attempt + 1));
        continue;
      }
      return null;
    }
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Classify an HTTP error for retry/timeout decisions.
 */
export function classifyFailure(err: unknown): string {
  if (err instanceof HTTPError) {
    const status = err.status;
    if (status === 429) return "rate_limited";
    if (status && status >= 500) return "server_error";
    if (status === 403) return "forbidden";
    if (status === 401) return "unauthorized";
    return status ? `http_${status}` : "unknown_error";
  }
  if (axios.isAxiosError(err)) {
    if (!err.response) return "network_error";
    const status = err.response.status;
    if (status === 429) return "rate_limited";
    if (status >= 500) return "server_error";
    if (status === 403) return "forbidden";
    if (status === 401) return "unauthorized";
    return `http_${status}`;
  }
  return "unknown_error";
}

