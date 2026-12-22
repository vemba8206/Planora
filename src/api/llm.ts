/**
 * Planora Frontend AI Client
 * Calls single centralized backend AI service — zero API keys in frontend.
 * Never fabricates or mocks AI responses when backend is unavailable.
 */
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:8000";

export class BackendAIError extends Error {
  status: number;
  constructor(message: string, status = 0) {
    super(message);
    this.name = "BackendAIError";
    this.status = status;
  }
}

async function postJson<T = any>(endpoint: string, payload: any, timeoutMs = 45000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${BACKEND_URL}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errBody = await response.json().catch(() => ({ detail: response.statusText }));
      throw new BackendAIError(errBody.detail || `Backend error (${response.status})`, response.status);
    }
    return (await response.json()) as T;
  } catch (err: any) {
    if (err instanceof BackendAIError) throw err;
    if (err?.name === "AbortError") {
      throw new BackendAIError("Assistant request timed out. Check backend status and retry.", 408);
    }
    throw new BackendAIError(
      `AI backend is unreachable at ${BACKEND_URL}. Start the FastAPI server to use AI features.`,
      0
    );
  } finally {
    window.clearTimeout(timer);
  }
}

export async function processAIMessage(payload: Record<string, any>) {
  return postJson("/api/ai/process", payload, 45000);
}

export async function parseTimetableFile(file: File) {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Failed to read file."));
    reader.readAsDataURL(file);
  });

  return postJson(
    "/api/timetable/parse",
    {
      filename: file.name,
      mime_type: file.type || "application/octet-stream",
      data_base64: base64,
    },
    60000
  );
}

export async function checkBackendHealth(): Promise<{ status: string; active_provider?: string | null }> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(`${BACKEND_URL}/health`, { signal: controller.signal });
    window.clearTimeout(timer);
    if (!resp.ok) return { status: "error", active_provider: null };
    return await resp.json();
  } catch {
    return { status: "unavailable", active_provider: null };
  }
}
