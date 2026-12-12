"use client";
import { useState } from "react";
import { adminApi } from "../api-client";
import { useAdminSession } from "./session";
import { useAdminQuery } from "./use-admin-query";
import styles from "../admin.module.css";
export type Person = { id: string; name: string };
export function Assignment({ kind, id, assigned, reload, workflow }: { kind: "appointments" | "kitchens"; id: string; assigned?: string | null; reload: () => Promise<void>; workflow?: string | null }) {
  const { user, handleError } = useAdminSession();
  const people = useAdminQuery<Person[]>(user.role === "owner" ? "/admin/assignments/people" : null);
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState("");
  async function save(value: string) { setBusy(true); try { await adminApi().request(`/admin/assignments/${kind}/${id}`, "POST", { assigned_user_id: value || null }); await reload(); setMessage("Responsable actualizado."); } catch (reason) { setMessage(handleError(reason)); } finally { setBusy(false); } }
  async function changeWorkflow(value: string) { setBusy(true); try { await adminApi().request(`/kitchen-configurations/${id}/workflow`, "PATCH", { workflow_status: value }); await reload(); setMessage("Estado actualizado."); } catch (reason) { setMessage(handleError(reason)); } finally { setBusy(false); } }
  return <section className={styles.formSection}><h2>Responsable</h2>{user.role === "owner" ? <label className={styles.field}>Asignar a<select value={assigned || ""} disabled={busy || people.loading} onChange={event => void save(event.target.value)}><option value="">Sin asignar</option>{people.data?.map(person => <option value={person.id} key={person.id}>{person.name}</option>)}</select></label> : <p>{!assigned ? "Sin asignar" : assigned === user.id ? "Asignada a ti" : "Otro responsable · Sólo lectura"}</p>}<p role="status">{message || people.error}</p>{kind === "kitchens" && <label className={styles.field}>Seguimiento<select value={workflow || ""} disabled={busy || (user.role !== "owner" && assigned !== user.id)} onChange={event => void changeWorkflow(event.target.value)}><option value="" disabled>Sin seguimiento registrado</option><option value="pending">Pendiente</option><option value="in_progress">En proceso</option><option value="completed">Completada</option></select></label>}</section>;
}
export function AssignmentFilter({ scope, setScope, assignee, setAssignee }: { scope: string; setScope: (s: string) => void; assignee: string; setAssignee: (s: string) => void }) {
  const { user } = useAdminSession(); const people = useAdminQuery<Person[]>(user.role === "owner" ? "/admin/assignments/people" : null);
  return <div className={styles.filters}><button type="button" aria-pressed={scope === "mine"} onClick={() => setScope("mine")}>Mías</button><button type="button" aria-pressed={scope === "all"} onClick={() => setScope("all")}>Todas</button>{user.role === "owner" && scope === "all" && <select aria-label="Filtrar responsable" value={assignee} onChange={event => setAssignee(event.target.value)}><option value="">Todos los responsables</option>{people.data?.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select>}</div>;
}
