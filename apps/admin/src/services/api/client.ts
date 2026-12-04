import "server-only";
import { API_VERSION_PREFIX } from "@srb/contracts";
import { config } from "@/services/config";
import { getSessionToken, endExpiredSession } from "@/services/session/session";
import { parseApiError, unreachableError } from "@/services/api/errors";

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type RequestOptions = {
  method?: Method;
  body?: unknown;
  /** Attach the session bearer token (default true). A 401 then ends the session. */
  auth?: boolean;
};

async function authorization(auth: boolean): Promise<Record<string, string>> {
  if (!auth) {
    return {};
  }

  const token = await getSessionToken();

  if (!token) {
    return endExpiredSession();
  }

  return { authorization: `Bearer ${token}` };
}

async function buildHeaders(options: RequestOptions): Promise<Record<string, string>> {
  const base: Record<string, string> = { accept: "application/json" };

  if (options.body !== undefined) {
    base["content-type"] = "application/json";
  }

  return { ...base, ...(await authorization(options.auth ?? true)) };
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();

  if (text.length === 0) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function fetchApi(path: string, options: RequestOptions, headers: Record<string, string>): Promise<Response> {
  try {
    return await fetch(`${config.apiUrl}${API_VERSION_PREFIX}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(config.requestTimeoutMs),
    });
  } catch (cause) {
    throw unreachableError(cause);
  }
}

/** Sends a request and throws ApiRequestError on any non-2xx response (401 on authed calls redirects to /login). */
async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers = await buildHeaders(options);
  const response = await fetchApi(path, options, headers);

  if (response.status === 401 && (options.auth ?? true)) {
    return endExpiredSession();
  }

  if (!response.ok) {
    throw parseApiError(response.status, await readJson(response));
  }

  return response;
}

/** JSON response, typed at the service boundary. The api is ours and returns the contract types. */
export async function apiJson<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options);

  return (await response.json()) as T;
}

export async function apiVoid(path: string, options: RequestOptions = {}): Promise<void> {
  await send(path, options);
}
