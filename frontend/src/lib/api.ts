import type { AnalyzeRequestPayload, AnalyzeResponse } from "@/types/brief";

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";

export interface HealthStatus {
  status: string;
  service: string;
  version: string;
}

export async function checkHealth(): Promise<HealthStatus> {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return res.json() as Promise<HealthStatus>;
}

export async function analyzeRequest(
  payload: AnalyzeRequestPayload,
): Promise<AnalyzeResponse> {
  const res = await fetch(`${API_BASE}/projects/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Analyze request failed (${res.status})`);
  }
  return res.json() as Promise<AnalyzeResponse>;
}
