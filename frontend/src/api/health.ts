import { api } from "./client";

export interface HealthStatus {
  status: string;
}

// /health lives at the backend root (not under /api), but the Vite proxy
// forwards it too. Override baseURL for this one call.
export async function getHealth(): Promise<HealthStatus> {
  const { data } = await api.get<HealthStatus>("/health", { baseURL: "/" });
  return data;
}
