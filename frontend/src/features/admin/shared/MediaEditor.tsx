"use client";
import { useRef, useState } from "react";
import { adminApi, ApiError } from "../api-client";
import { previewImage } from "@/features/projects/media";
import { useAdminSession } from "./session";
import { UploadQueue, fileIssue, type UploadJob } from "./upload-queue";
import styles from "../admin.module.css";
export type EditableImage = { id: string; url: string; alt: string; cover: boolean };
export default function MediaEditor({ kind, id, images, reload }: { kind: "projects" | "properties"; id: string; images: EditableImage[]; reload: () => Promise<void> }) {
  const { handleError } = useAdminSession();
  const [jobs, setJobs] = useState<UploadJob[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [order, setOrder] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<EditableImage | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef<string | null>(null);
  const base = `/admin/media/${kind}/${id}`;
  const [queue] = useState(() => new UploadQueue(async (file, progress) => {
    try { const result = await adminApi().upload(`${base}/upload`, file, progress); await reload(); return result; }
    catch (reason) { if (reason instanceof ApiError && reason.status === 401) handleError(reason); throw reason; }
  }, setJobs));
  const sorted = order ? [...images].sort((a,b) => order.indexOf(a.id) - order.indexOf(b.id)) : images;
  function add(files: File[]) {
    const omitted = queue.add(files);
    setNotice(`${files.length - omitted} fotografías encontradas · ${omitted} archivos omitidos`);
    const issues = [...new Set(files.map(fileIssue).filter(Boolean))]; setError(issues.join(" "));
  }
  async function action(operation: "cover" | "remove") {
    if (operation === "remove" && !window.confirm(`¿Eliminar estas ${selected.length} fotografías? Esta acción no se puede deshacer.`)) return;
    setBusy(true); setError(""); let completed = 0;
    try {
      for (const imageId of selected) { await adminApi().request(`${base}/images/${imageId}/${operation}`, "POST"); completed++; setSelected(previous => previous.filter(value => value !== imageId)); }
      setNotice(operation === "cover" ? "Portada actualizada." : `${completed} fotografías eliminadas.`);
    } catch (reason) { setError(`${completed} operaciones confirmadas. ${handleError(reason)}`); }
    finally { await reload(); setBusy(false); }
  }
  async function move(source: string, target: string) {
    if (busy || source === target) return;
    const ids = sorted.map(image => image.id); ids.splice(ids.indexOf(source), 1); ids.splice(ids.indexOf(target), 0, source);
    setOrder(ids); setBusy(true); setError("");
    try { await adminApi().request(`${base}/reorder`, "POST", { ids }); await reload(); setNotice("Orden guardado."); }
    catch (reason) { setError(handleError(reason)); }
    finally { setOrder(null); setBusy(false); }
  }
  return <section className={styles.formSection} aria-label="Galería">
    <h2>Fotografías</h2>
    <div className={styles.mediaDropzone} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (!drag.current) add(Array.from(event.dataTransfer.files)); }}>
      <strong>Arrastra tus fotografías aquí</strong><p>JPG, PNG o WebP · hasta 8 MiB por fotografía</p>
      <label className={styles.secondaryButton}>Seleccionar fotografías<input type="file" multiple accept="image/jpeg,image/png,image/webp,.heic,.heif" onChange={event => { add(Array.from(event.target.files || [])); event.target.value = ""; }}/></label>
      <label className={styles.secondaryButton}>Seleccionar carpeta<input type="file" multiple {...{ webkitdirectory: "" }} onChange={event => { add(Array.from(event.target.files || [])); event.target.value = ""; }}/></label>
    </div>
    <p role="status">{notice}</p>{error && <p role="alert" className={styles.errorNotice}>{error}</p>}
    <ul className={styles.uploadJobs}>{jobs.map(job => <li key={job.key}><strong>{job.file.name}</strong> · {job.state}
      {job.state === "subiendo" && (job.percent === null ? <span> Subiendo…</span> : <><progress value={job.percent} max={100}/><span>{job.percent === 100 ? "Guardando fotografía…" : `${job.percent}% transferido`}</span></>)}
      {job.error && <p>{job.error}</p>}{job.state === "error" && <button type="button" onClick={() => { if (Date.now() < Math.max(job.retryAt, queue.pausedUntil)) setError("Espera a que termine el límite temporal antes de reintentar."); else queue.retry(job.key); }}>Reintentar esta fotografía</button>}
    </li>)}</ul>
    {selected.length > 0 && <div className={styles.mediaToolbar} aria-live="polite"><strong>{selected.length} seleccionadas</strong>{selected.length === 1 && <button type="button" disabled={busy} onClick={() => void action("cover")}>Usar como portada</button>}<button type="button" disabled={busy} onClick={() => void action("remove")}>Eliminar {selected.length}</button><button type="button" onClick={() => setSelected([])}>Cancelar selección</button></div>}
    <div className={styles.mediaGrid}>{sorted.map((image, index) => <article className={styles.mediaTile} key={image.id} draggable={!busy} onDragStart={() => { drag.current = image.id; }} onDragEnd={() => { drag.current = null; }} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); event.stopPropagation(); if (drag.current) void move(drag.current, image.id); drag.current = null; }}>
      <span className={styles.mediaNumber}>{index + 1}</span><input className={styles.mediaSelect} type="checkbox" aria-label={`Seleccionar fotografía ${index + 1}`} checked={selected.includes(image.id)} onChange={event => setSelected(previous => event.target.checked ? [...previous, image.id] : previous.filter(value => value !== image.id))}/>
      <button type="button" className={styles.mediaPreview} aria-label={`Ver fotografía ${index + 1}`} onClick={() => { setPreview(image); dialog.current?.showModal(); }}><img src={previewImage(image.url)} alt={image.alt} loading="lazy"/></button>
      {image.cover && <strong>Portada</strong>}
      <details><summary>Mover fotografía</summary><button type="button" disabled={busy || index === 0} onClick={() => void move(image.id, sorted[index - 1].id)}>Mover antes</button><button type="button" disabled={busy || index === sorted.length - 1} onClick={() => void move(image.id, sorted[index + 1].id)}>Mover después</button></details>
    </article>)}</div>
    <dialog ref={dialog} className={styles.mediaDialog} aria-label="Vista previa"><button type="button" onClick={() => dialog.current?.close()}>Cerrar</button>{preview && <img src={previewImage(preview.url, 1600)} alt={preview.alt}/>}</dialog>
  </section>;
}
