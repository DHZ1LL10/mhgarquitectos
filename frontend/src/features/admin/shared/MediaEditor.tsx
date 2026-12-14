"use client";
import { useLayoutEffect, useRef, useState } from "react";
import Icon from "./Icon";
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
  const confirmDelete = useRef<HTMLDialogElement>(null);
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [overZone, setOverZone] = useState(false);
  const [destination, setDestination] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const gallery = useRef<HTMLDivElement>(null);
  const previousPositions = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const positions = previousPositions.current;
    if (!positions.size) return;
    for (const tile of gallery.current?.querySelectorAll<HTMLElement>("[data-image-id]") ?? []) {
      const previous = positions.get(tile.dataset.imageId!);
      if (!previous) continue;
      const current = tile.getBoundingClientRect();
      const x = previous.left - current.left;
      const y = previous.top - current.top;
      if (x || y) tile.animate([
        { transform: `translate(${x}px, ${y}px)` }, { transform: "none" },
      ], { duration: 210, easing: "cubic-bezier(.2,.7,.25,1)" });
    }
    positions.clear();
  }, [order]);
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
    setBusy(true); setError(""); let completed = 0;
    try {
      for (const imageId of selected) { await adminApi().request(`${base}/images/${imageId}/${operation}`, "POST"); completed++; setSelected(previous => previous.filter(value => value !== imageId)); }
      setNotice(operation === "cover" ? "Portada actualizada." : `${completed} fotografías eliminadas.`);
    } catch (reason) { setError(`${completed} operaciones confirmadas. ${handleError(reason)}`); }
    finally { await reload(); setBusy(false); }
  }
  async function move(source: string, target: string) {
    if (busy || source === target) return;
    const ids = sorted.map(image => image.id); const targetIndex = ids.indexOf(target);
    ids.splice(ids.indexOf(source), 1); ids.splice(targetIndex, 0, source);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const tile of gallery.current?.querySelectorAll<HTMLElement>("[data-image-id]") ?? []) {
        previousPositions.current.set(tile.dataset.imageId!, tile.getBoundingClientRect());
      }
    }
    setOrder(ids); setBusy(true); setError("");
    try { await adminApi().request(`${base}/reorder`, "POST", { ids }); await reload(); setNotice("Orden guardado."); }
    catch (reason) { setError(handleError(reason)); }
    finally { setOrder(null); setBusy(false); }
  }
  const previewIndex = sorted.findIndex(image => image.id === preview?.id);
  function stepPreview(direction: number) {
    if (sorted.length) setPreview(sorted[(previewIndex + direction + sorted.length) % sorted.length]);
  }
  return <section className={styles.formSection} aria-label="Galería">
    <h2>Fotografías</h2>
    <div className={styles.mediaDropzone} data-over={overZone}
      onDragOver={event => { event.preventDefault(); if (!drag.current) setOverZone(true); }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverZone(false); }}
      onDrop={event => { event.preventDefault(); setOverZone(false); if (!drag.current) add(Array.from(event.dataTransfer.files)); }}>
      <Icon name="upload" size={30}/>
      <strong>{overZone ? "Suelta tus fotografías" : "Arrastra tus fotografías aquí"}</strong>
      <p>JPG, PNG o WebP · hasta 8 MiB por fotografía</p>
      <button type="button" className={styles.primaryButton} onClick={() => filesInput.current?.click()}>＋ Seleccionar fotografías</button>
      <button type="button" className={styles.secondaryButton} onClick={() => folderInput.current?.click()}>Seleccionar carpeta</button>
      <input ref={filesInput} hidden type="file" multiple accept="image/jpeg,image/png,image/webp,.heic,.heif" onChange={event => { add(Array.from(event.target.files || [])); event.target.value = ""; }}/>
      <input ref={folderInput} hidden type="file" multiple {...{ webkitdirectory: "" }} onChange={event => { add(Array.from(event.target.files || [])); event.target.value = ""; }}/>
    </div>
    <div role="status">{notice && <p key={notice} className={styles.successNotice}>✓ {notice}</p>}</div>
    {error && <p role="alert" className={styles.errorNotice}>{error}</p>}
    <ul className={styles.uploadJobs}>{jobs.map(job => <li key={job.key} data-state={job.state}>
      <strong>{job.file.name}</strong> <span>{job.state === "completado" ? "✓ Guardada" : job.state === "error" ? "⚠ Error" : job.state}</span>
      {job.state === "subiendo" && <><div className={styles.transfer} role="progressbar" aria-label={job.file.name} aria-valuenow={job.percent ?? undefined}>
        <span style={{width: `${job.percent ?? 0}%`}}/></div>
        <small>{job.percent === null ? "Subiendo…" : job.percent === 100 ? "Guardando fotografía…" : `${job.percent}% transferido`}</small></>}
      {job.error && <p role="alert">{job.error}</p>}{job.state === "error" && <button type="button" className={styles.secondaryButton} onClick={() => { if (Date.now() < Math.max(job.retryAt, queue.pausedUntil)) setError("Espera a que termine el límite temporal antes de reintentar."); else queue.retry(job.key); }}>Reintentar esta fotografía</button>}
    </li>)}</ul>
    {selected.length > 0 && <div className={styles.mediaToolbar} aria-live="polite">
      <strong>✓ {selected.length} {selected.length === 1 ? "fotografía seleccionada" : "fotografías seleccionadas"}</strong>
      {selected.length === 1 && <button type="button" className={styles.primaryButton} disabled={busy} onClick={() => void action("cover")}>★ Usar como portada</button>}
      <button type="button" className={styles.dangerButton} disabled={busy} onClick={() => confirmDelete.current?.showModal()}>Eliminar {selected.length}</button>
      <button type="button" className={styles.secondaryButton} disabled={busy} onClick={() => setSelected([])}>Cancelar</button>
    </div>}
    <div ref={gallery} className={styles.mediaGrid}>{sorted.map((image, index) => <article className={styles.mediaTile} key={image.id} data-image-id={image.id} data-selected={selected.includes(image.id)} data-dragging={dragging === image.id} data-target={destination === image.id && dragging !== image.id} draggable={!busy} onDragStart={() => { drag.current = image.id; setDragging(image.id); }} onDragEnd={() => { drag.current = null; setDragging(null); setDestination(null); }} onDragOver={event => { event.preventDefault(); if (drag.current) setDestination(image.id); }} onDrop={event => { event.preventDefault(); event.stopPropagation(); if (drag.current) void move(drag.current, image.id); drag.current = null; setDragging(null); setDestination(null); }}>
      <span className={styles.mediaNumber}>{index + 1}</span><input className={styles.mediaSelect} type="checkbox" aria-label={`Seleccionar fotografía ${index + 1}`} checked={selected.includes(image.id)} onChange={event => setSelected(previous => event.target.checked ? [...previous, image.id] : previous.filter(value => value !== image.id))}/>
      <button type="button" className={styles.mediaPreview} aria-label={`Ver fotografía ${index + 1}`} onClick={() => { setPreview(image); dialog.current?.showModal(); }}><img src={previewImage(image.url)} alt={image.alt} loading="lazy"/></button>
      {image.cover && <strong className={styles.coverBadge}>★ Portada</strong>}
      <details><summary aria-label="Mover fotografía">⋯</summary><button type="button" disabled={busy || index === 0} onClick={() => void move(image.id, sorted[index - 1].id)} className={styles.secondaryButton}>↑ Mover antes</button><button type="button" disabled={busy || index === sorted.length - 1} onClick={() => void move(image.id, sorted[index + 1].id)} className={styles.secondaryButton}>↓ Mover después</button></details>
    </article>)}</div>
    <dialog ref={dialog} className={styles.mediaDialog} aria-label="Vista previa" onKeyDown={event => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        stepPreview(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
      <button type="button" className={styles.closePreview} aria-label="Cerrar vista previa" onClick={() => dialog.current?.close()}>×</button>
      {preview && <img src={previewImage(preview.url, 1600)} alt={preview.alt}/>}
      <nav aria-label="Fotografías">
        <button type="button" disabled={sorted.length < 2} aria-label="Fotografía anterior" onClick={() => stepPreview(-1)}>←</button>
        <span aria-live="polite">{previewIndex + 1} de {sorted.length}</span>
        <button type="button" disabled={sorted.length < 2} aria-label="Fotografía siguiente" onClick={() => stepPreview(1)}>→</button>
      </nav>
    </dialog>
    <dialog ref={confirmDelete} className={styles.deleteDialog} aria-label="Confirmar eliminación">
      <h2>Eliminar {selected.length} {selected.length === 1 ? "fotografía" : "fotografías"}</h2>
      <p>Esta acción no se puede deshacer.</p>
      <button type="button" className={styles.secondaryButton} onClick={() => confirmDelete.current?.close()}>Cancelar</button>
      <button type="button" className={styles.dangerButton} onClick={() => { confirmDelete.current?.close(); void action("remove"); }}>Confirmar eliminación</button>
    </dialog>
  </section>;
}
