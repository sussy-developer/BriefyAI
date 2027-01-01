import type {
  AnalyzeRequest,
  AnalyzeResponse,
  AudioTranscriptionResponse,
  BriefUpdateRequest,
  ExportRequest,
  ExportResponse,
  HealthResponse,
  ItemUpdateRequest,
  ProjectSummary,
} from "../types/api";

export class ApiError extends Error {
  readonly status: number;
  readonly detail: unknown;

  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

export function resolveApiBase(rawBase?: string): string {
  if (!rawBase || !rawBase.trim()) {
    return "/api";
  }
  const trimmed = rawBase.trim().replace(/\/+$/, "");
  return trimmed.endsWith("/api") ? trimmed : `${trimmed}/api`;
}

const API_BASE = resolveApiBase(import.meta.env.VITE_API_BASE_URL);

if (typeof document !== "undefined" && /^https?:\/\//i.test(API_BASE)) {
  try {
    const apiOrigin = new URL(API_BASE).origin;
    if (!document.querySelector(`link[rel="preconnect"][href="${apiOrigin}"]`)) {
      const link = document.createElement("link");
      link.rel = "preconnect";
      link.href = apiOrigin;
      link.crossOrigin = "anonymous";
      document.head.appendChild(link);
    }
  } catch {
    // Ignore malformed API URLs during preconnect setup.
  }
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload === "string" && payload.trim()) {
    return payload.trim();
  }
  if (payload && typeof payload === "object" && "detail" in payload) {
    const detail = (payload as { detail: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) {
      return detail.trim();
    }
    if (Array.isArray(detail)) {
      const messages = detail
        .map((entry) => {
          if (
            entry &&
            typeof entry === "object" &&
            "msg" in entry &&
            typeof (entry as { msg: unknown }).msg === "string"
          ) {
            return (entry as { msg: string }).msg;
          }
          return null;
        })
        .filter((msg): msg is string => Boolean(msg));
      if (messages.length > 0) {
        return messages.join("; ");
      }
    }
  }
  return fallback;
}

async function requestApi<T>(
  path: string,
  init: {
    method?: "GET" | "POST" | "PATCH";
    headers?: Record<string, string>;
    body?: BodyInit;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const { method = "GET", headers = {}, body, signal } = init;

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...headers,
      },
      body,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      0,
      "Unable to reach the BriefReady backend. Make sure the FastAPI server is running on port 8000.",
      err,
    );
  }

  const contentType = response.headers.get("content-type") ?? "";
  let payload: unknown = null;
  if (contentType.includes("application/json")) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  } else {
    try {
      payload = await response.text();
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const fallback = `Request failed with status ${response.status}`;
    throw new ApiError(
      response.status,
      extractErrorMessage(payload, fallback),
      payload,
    );
  }

  return payload as T;
}

function requestJson<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH";
    body?: unknown;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const { method = "GET", body, signal } = options;
  return requestApi<T>(path, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : {},
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  });
}

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health", { signal });
}

export function listProjects(signal?: AbortSignal): Promise<ProjectSummary[]> {
  return requestJson<ProjectSummary[]>("/projects", { signal });
}

export function getProject(
  projectId: string,
  signal?: AbortSignal,
): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>(
    `/projects/${encodeURIComponent(projectId)}`,
    { signal },
  );
}

export function analyzeProject(
  payload: AnalyzeRequest,
  signal?: AbortSignal,
): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>("/projects/analyze", {
    method: "POST",
    body: payload,
    signal,
  });
}

export function updateFindingItem(
  projectId: string,
  itemId: string,
  payload: ItemUpdateRequest,
): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>(
    `/projects/${encodeURIComponent(projectId)}/items/${encodeURIComponent(itemId)}`,
    {
      method: "PATCH",
      body: payload,
    },
  );
}

export function updateBrief(
  projectId: string,
  payload: BriefUpdateRequest,
): Promise<AnalyzeResponse> {
  return requestJson<AnalyzeResponse>(
    `/projects/${encodeURIComponent(projectId)}/brief`,
    {
      method: "PATCH",
      body: payload,
    },
  );
}

export function exportBrief(
  projectId: string,
  payload: ExportRequest,
): Promise<ExportResponse> {
  return requestJson<ExportResponse>(
    `/projects/${encodeURIComponent(projectId)}/export`,
    {
      method: "POST",
      body: payload,
    },
  );
}

export function transcribeAudio(
  audio: Blob | File,
  options: {
    filename?: string;
    language?: string;
    signal?: AbortSignal;
  } = {},
): Promise<AudioTranscriptionResponse> {
  const formData = new FormData();
  const fallbackName =
    audio instanceof File && audio.name ? audio.name : "voice-note.webm";
  const safeName = options.filename?.trim() || fallbackName;
  formData.append("file", audio, safeName);
  if (options.language?.trim()) {
    formData.append("language", options.language.trim());
  }

  return requestApi<AudioTranscriptionResponse>("/projects/transcribe", {
    method: "POST",
    body: formData,
    signal: options.signal,
  });
}
