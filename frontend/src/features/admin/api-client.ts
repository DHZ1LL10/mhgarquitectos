export class ApiError extends Error {
  readonly status: number;
  retryAfter = 0;
  constructor(status: number, message: string) { super(message); this.name = "ApiError"; this.status = status; }
}

function requestTimeoutSignal(): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(15000);
  }
  return undefined;
}

export class AdminApi {
  private readonly base: string;
  private readonly fetcher: typeof fetch;
  constructor(baseUrl: string, fetcher: typeof fetch = fetch) {
    this.fetcher = fetcher.bind(globalThis);
    if (!baseUrl) throw new ApiError(0, "Falta configurar NEXT_PUBLIC_API_BASE_URL para el panel.");
    let url: URL;
    try { url = new URL(baseUrl); } catch { throw new ApiError(0, "La URL de API no es válida."); }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new ApiError(0, "La URL de API no es válida.");
    this.base = url.href.replace(/\/$/, "");
  }
  upload(path: string, file: File, progress: (percent: number | null) => void): Promise<{ id: string }> {
    if (!path.startsWith("/") || path.startsWith("//")) return Promise.reject(new ApiError(0, "Ruta no válida."));
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("POST", this.base + path); xhr.withCredentials = true;
      xhr.timeout = 120000; // transfer + server validation/storage; no automatic retry
      xhr.setRequestHeader("X-MHG-Admin", "1");
      xhr.upload.onprogress = event => progress(event.lengthComputable ? Math.round(event.loaded * 100 / event.total) : null);
      const failure = () => reject(new ApiError(0, "No pudimos confirmar esta fotografía. Revisa la galería y tu conexión antes de reintentar."));
      xhr.onerror = failure; xhr.ontimeout = failure; xhr.onabort = failure;
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try { const value = JSON.parse(xhr.responseText); if (typeof value.id !== "string") throw new Error(); resolve(value); } catch { failure(); }
          return;
        }
        const messages: Record<number, string> = {
          401: "Tu sesión no está activa. Inicia sesión.", 403: "No tienes permiso para administrar estas fotografías.",
          413: "Esta fotografía supera el tamaño máximo permitido.", 415: "Este formato de imagen no está admitido.",
          429: "Alcanzaste temporalmente el límite de fotografías. Espera antes de reintentar.",
          409: "La galería está llena o cambió. Actualiza antes de continuar.",
        };
        const error = new ApiError(xhr.status, messages[xhr.status] || "No pudimos guardar esta fotografía. Inténtalo nuevamente.");
        const retry = xhr.getResponseHeader("Retry-After");
        error.retryAfter = retry ? Math.max(0, Number.isFinite(Number(retry)) ? Number(retry) * 1000 : Date.parse(retry) - Date.now()) : 900000;
        reject(error);
      };
      const data = new FormData(); data.append("file", file); xhr.send(data);
    });
  }
  async request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    if (!path.startsWith("/") || path.startsWith("//")) throw new ApiError(0, "Ruta de API no válida.");
    let response: Response;
    try {
      const multipart = body instanceof FormData;
      const signal = multipart ? AbortSignal.timeout(60000) : requestTimeoutSignal();
      response = await this.fetcher(this.base + path, {
        method, credentials: "include", cache: "no-store",
        ...(signal ? { signal } : {}),
        headers: { Accept: "application/json", "X-MHG-Admin": "1", ...(body === undefined || multipart ? {} : { "Content-Type": "application/json" }) },
        body: multipart ? body : body === undefined ? undefined : JSON.stringify(body),
      });
    } catch { throw new ApiError(0, "No se pudo conectar con la API. Si estabas guardando, recarga la lista antes de volver a enviar."); }
    if (!response.ok) {
      let detail = "";
      try {
        const payload = await response.json();
        detail = payload.error?.message || "";
        if (Array.isArray(payload.error?.details)) detail += ": " + payload.error.details.map((item: { location: string[]; message: string }) => `${item.location.join(".")}: ${item.message}`).join("; ");
      } catch { /* status remains authoritative */ }
      const message = response.status === 401 && path === "/auth/login" ? "Credenciales incorrectas." : response.status === 401 ? "Tu sesión no está activa. Inicia sesión." : response.status === 403 ? "No tienes permiso para esta operación o el origen no está autorizado." : response.status === 429 ? "Demasiados intentos. Espera 15 minutos antes de volver a intentar." : detail || `La API respondió ${response.status}.`;
      throw new ApiError(response.status, message);
    }
    if (response.status === 204) return undefined as T;
    try { return await response.json() as T; } catch { throw new ApiError(0, "La API devolvió una respuesta no válida."); }
  }
}
export function resolveAdminApiBaseUrl(value = process.env.NEXT_PUBLIC_API_BASE_URL) { return value || ""; }
export function adminApi() { return new AdminApi(resolveAdminApiBaseUrl()); }
