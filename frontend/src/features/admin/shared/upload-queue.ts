export type UploadState = "pendiente" | "subiendo" | "completado" | "error" | "reintentando";
export type UploadJob = { key: string; file: File; state: UploadState; percent: number | null; error: string; retryAt: number };
export function fileKey(file: File) { return `${file.name}:${file.size}:${file.lastModified}`; }
export function fileIssue(file: File): string | null {
  if (/\.hei[cf]$/i.test(file.name) || /image\/hei[cf]/i.test(file.type)) return "Las fotografías HEIC/HEIF todavía no están disponibles. Exporta la imagen como JPG, PNG o WebP.";
  if (!/\.(jpe?g|png|webp)$/i.test(file.name) || (file.type && !["image/jpeg", "image/png", "image/webp"].includes(file.type))) return "Este formato de imagen no está admitido.";
  if (file.size > 8 * 1024 * 1024) return "Esta fotografía supera el tamaño máximo permitido.";
  return null;
}
export class UploadQueue {
  jobs: UploadJob[] = [];
  active = 0;
  pausedUntil = 0;
  private send: (file: File, progress: (n: number | null) => void) => Promise<unknown>;
  private changed: (jobs: UploadJob[]) => void;
  constructor(send: (file: File, progress: (n: number | null) => void) => Promise<unknown>, changed: (jobs: UploadJob[]) => void) { this.send = send; this.changed = changed; }
  emit() { this.changed(this.jobs.map(job => ({ ...job }))); }
  add(files: File[]) {
    let omitted = 0;
    for (const file of files) {
      if (this.jobs.some(job => job.key === fileKey(file))) { omitted++; continue; }
      const error = fileIssue(file);
      if (error) { omitted++; continue; }
      this.jobs.push({ key: fileKey(file), file, state: "pendiente", percent: null, error: "", retryAt: 0 });
    }
    this.emit(); this.pump(); return omitted;
  }
  retry(key: string) {
    const job = this.jobs.find(item => item.key === key);
    if (!job || job.state !== "error" || Date.now() < Math.max(job.retryAt, this.pausedUntil)) return;
    job.state = "reintentando"; job.percent = null; job.error = ""; this.emit(); this.pump();
  }
  pump() {
    if (Date.now() < this.pausedUntil) { setTimeout(() => this.pump(), Math.min(this.pausedUntil - Date.now(), 60000)); return; }
    while (this.active < 2) {
      const job = this.jobs.find(item => item.state === "pendiente" || item.state === "reintentando");
      if (!job) return;
      this.active++; job.state = "subiendo"; this.emit();
      void this.send(job.file, n => { job.percent = n; this.emit(); }).then(() => { job.state = "completado"; }, reason => {
        job.state = "error"; job.error = reason instanceof Error ? reason.message : "No pudimos guardar esta fotografía.";
        if (reason?.status === 429) { this.pausedUntil = Date.now() + (reason.retryAfter || 900000); job.retryAt = this.pausedUntil; }
      }).finally(() => { this.active--; this.emit(); this.pump(); });
    }
  }
}
