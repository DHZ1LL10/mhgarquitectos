"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adminApi } from "../api-client";
import { emptyProperty } from "../contracts";
import type { Property, PropertyInput } from "../types";
import MediaEditor from "../shared/MediaEditor";
import PropertyForm from "../PropertyForm";
import { ErrorState, LoadingState, PageHeader } from "../shared/ui";
import { useAdminSession } from "../shared/session";
import { useAdminQuery } from "../shared/use-admin-query";
import styles from "../admin.module.css";
import { can } from "../permissions";

export default function PropertyEditorView({ id }: { id?: string }) {
  const router = useRouter();
  const { user, handleError } = useAdminSession();
  const [savedId, setSavedId] = useState(id);
  const [success, setSuccess] = useState("");
  const query = useAdminQuery<Property>(savedId ? `/admin/properties/${savedId}` : null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  if (!can(user, "properties.manage")) return <ErrorState message="No tienes permiso para editar propiedades." retry={() => router.push("/admin/propiedades")}/>;
  if (id && query.loading && !query.data) return <LoadingState rows={8}/>;
  if (id && (query.error || !query.data)) return <ErrorState message={query.error || "Propiedad no encontrada."} retry={query.reload}/>;
  const initial: PropertyInput = query.data || emptyProperty();
  const save = async (value: PropertyInput, prepare = false) => {
    setSaving(true); setError("");
    try {
      const { images, ...fields } = value; const payload = savedId ? fields : { ...fields, images };
      const saved = await adminApi().request<Property>(savedId ? `/properties/${savedId}` : "/properties", savedId ? "PATCH" : "POST", payload);
      setSavedId(saved.id); query.setData(saved); setSuccess(prepare ? "Borrador guardado. Ya puedes añadir fotografías." : "Cambios guardados.");
      return true;
    } catch (reason) { setError(handleError(reason)); return false; }
    finally { setSaving(false); }
  };
  return <>
    <Link className={styles.textLink} href="/admin/propiedades">← Volver a propiedades</Link>
    <PageHeader eyebrow="Catálogo inmobiliario" title={id ? `Editar ${query.data?.title}` : "Nueva propiedad"} description="Organiza la información antes de publicarla en el catálogo."/>
    {success && <p role="status" className={styles.successNotice}>{success}</p>}
    {error && <p className={styles.errorNotice} role="alert">{error}</p>}
    <PropertyForm key={id || "new"} initial={initial} media={savedId && query.data ? <MediaEditor kind="properties" id={savedId} reload={query.reload} images={query.data.images.map((image, index) => ({ id: image.id!, url: image.url, alt: image.alt, cover: index === 0 }))}/> : null} gallery={query.data?.images} saving={saving} canPublish={can(user, "properties.publish")} onSave={save} onCancel={() => router.push("/admin/propiedades")}/>

  </>;
}
