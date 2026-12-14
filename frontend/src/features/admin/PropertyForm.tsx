"use client";

import { useRef, useState, type ReactNode, type FormEvent } from "react";
import type { PropertyInput } from "./types";
import { propertyInput } from "./contracts";
import { publicationCopy, publicationIssues, slugAfterTitleChange } from "./properties/property-utils";
import { currency } from "./shared/format";
import styles from "./admin.module.css";

const constructionStatuses = [
  "Proyecto / por iniciar", "Obra negra", "Obra gris", "Etapa final / acabados",
  "Terminada / lista para habitar", "En remodelación", "No aplica",
];

const sections = [["general", "Información"], ["location", "Ubicación"], ["features", "Características"], ["price", "Precio"], ["photos", "Fotografías"], ["publication", "Publicación"]] as const;

export default function PropertyForm({ initial, gallery, media, saving, canPublish, onSave, onCancel }: { initial: PropertyInput; gallery?: PropertyInput["images"]; media?: ReactNode; saving: boolean; canPublish: boolean; onSave: (value: PropertyInput, prepare?: boolean) => Promise<boolean>; onCancel: () => void }) {
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState(() => propertyInput(initial));
  const [customStatus, setCustomStatus] = useState(() =>
    Boolean(initial.features.construction_status && !constructionStatuses.includes(initial.features.construction_status))
  );
  const slugEdited = Boolean(initial.slug);
  const [publicationError, setPublicationError] = useState("");
  const change = <K extends keyof PropertyInput>(key: K, value: PropertyInput[K]) => setDraft(previous => ({ ...previous, [key]: value }));
  const feature = (key: keyof PropertyInput["features"], value: unknown) => change("features", { ...draft.features, [key]: value });
  const listFeature = (key: "distribution" | "amenities", value: string) => feature(key, value.split("\n").map(item => item.trim()).filter(Boolean));
  function validateFields() {
    const controls = Array.from(formRef.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input,textarea,select") || []);
    const invalid = controls.find(control => !control.checkValidity());
    if (!invalid) return true;
    const section = invalid.closest<HTMLElement>("[data-step]");
    setStep(Number(section?.dataset.step || 0)); setPublicationError("Completa los campos indicados antes de continuar.");
    requestAnimationFrame(() => { invalid.focus(); invalid.reportValidity(); }); return false;
  }
  async function navigate(next: number) {
    if (next >= 4 && !media) {
      if (!validateFields()) return;
      if (!await onSave({ ...propertyInput(draft), status: "draft" }, true)) return;
    }
    setStep(next);
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!validateFields()) return;
    const issues = publicationIssues({ ...draft, images: gallery ?? draft.images });
    if (issues.length) { setPublicationError(`Completa antes de publicar: ${issues.join(", ")}.`); setStep(5); return; }
    setPublicationError(""); await onSave(propertyInput(draft));
  }
  const completed = [Boolean(draft.title.trim() && draft.description.trim()), Object.values(draft.location).every(value => value.trim()), draft.features.area_m2 > 0, Number(draft.price) > 0, Boolean((gallery ?? draft.images).length), Boolean(media) && publicationIssues({ ...draft, images: gallery ?? draft.images }).length === 0];
  const formattedPrice = Number(draft.price) > 0 ? currency(draft.price, draft.currency) : "Define el precio público";

  return <form ref={formRef} noValidate className={styles.propertyEditor} onSubmit={submit}>
    <nav className={styles.formNav} aria-label="Pasos de la propiedad">{sections.map(([id, label], index) => <button type="button" aria-current={step === index ? "step" : undefined} disabled={saving} onClick={() => void navigate(index)} key={id}><span>{completed[index] ? "✓" : index + 1}</span>{label}</button>)}</nav>
    {publicationError && <p role="alert" className={styles.errorNotice}>{publicationError}</p>}
    <fieldset disabled={saving} className={styles.form}>
      <section className={styles.formSection} id="general" data-step="0" hidden={step !== 0}><h2>Información general</h2><p>Nombre público, descripción y URL del inmueble.</p><div className={styles.fieldGrid}><label className={styles.field}>Título<input required maxLength={200} value={draft.title} onChange={event => { const title = event.target.value; setDraft(previous => ({ ...previous, title, slug: slugAfterTitleChange(title, previous.slug, slugEdited) })); }}/></label><label className={styles.fullField}>Descripción<textarea required maxLength={20000} value={draft.description} onChange={event => change("description", event.target.value)}/></label></div></section>

      <section className={styles.formSection} id="location" data-step="1" hidden={step !== 1}><h2>Ubicación</h2><p>La zona comercial es pública; las coordenadas son opcionales.</p><div className={styles.fieldGrid}>{([['city','Ciudad'],['state','Estado'],['neighborhood','Colonia o zona']] as const).map(([key,label]) => <label className={styles.field} key={key}>{label}<input required maxLength={key === "neighborhood" ? 160 : 120} value={draft.location[key]} onChange={event => change("location", { ...draft.location, [key]: event.target.value })}/></label>)}</div><details className={styles.advancedLocation}><summary>Ubicación avanzada</summary><p>Usa coordenadas sólo cuando exista un pin público verificado.</p><div className={styles.fieldGrid}>{([['latitude','Latitud'],['longitude','Longitud']] as const).map(([key,label]) => <label className={styles.field} key={key}>{label}<input type="number" step="any" min={key === "latitude" ? -90 : -180} max={key === "latitude" ? 90 : 180} value={draft[key] ?? ""} onChange={event => change(key, event.target.value === "" ? null : Number(event.target.value))}/></label>)}</div></details></section>

      <section className={styles.formSection} id="features" data-step="2" hidden={step !== 2}><h2>Características</h2><p>Deja vacíos los datos opcionales que todavía no estén confirmados.</p><div className={styles.fieldGrid}><label className={styles.field}>Tipo<select value={draft.property_type} onChange={event => change("property_type", event.target.value as PropertyInput["property_type"])}><option value="house">Casa</option><option value="apartment">Departamento</option><option value="land">Terreno</option></select></label>{([['area_m2','Superficie (m²)',true],['construction_area_m2','Construcción (m²)',false],['land_area_m2','Terreno (m²)',false],['garden_area_m2','Jardín (m²)',false],['bedrooms','Recámaras',true],['bathrooms','Baños',true],['half_bathrooms','Medios baños',false],['parking_spaces','Estacionamientos',false],['construction_progress','Avance de obra (%)',false]] as const).map(([key,label,required]) => <label className={styles.field} key={key}>{label}<input type="number" required={required} min="0" max={key === "construction_progress" ? 100 : undefined} step={key.includes("area") ? "any" : "1"} value={draft.features[key] ?? ""} onChange={event => feature(key, event.target.value === "" ? null : Number(event.target.value))}/></label>)}
        <label className={styles.field}>Estado de construcción
          <select value={customStatus ? "other" : draft.features.construction_status || ""} onChange={event => {
            const value = event.target.value;
            setCustomStatus(value === "other");
            feature("construction_status", value === "other" ? null : value || null);
          }}>
            <option value="">Sin especificar</option>
            {constructionStatuses.map(status => <option key={status} value={status}>{status}</option>)}
            <option value="other">Otro...</option>
          </select>
        </label>
        {customStatus && <label className={styles.field}>Especifica el estado de construcción
          <input maxLength={200} value={draft.features.construction_status || ""} onChange={event => feature("construction_status", event.target.value || null)}/>
        </label>}
        <label className={styles.fullField}>Espacios y distribución
          <small>Un elemento por línea. Ejemplos: Sala-comedor, Cocina, Recámara principal con baño, Cochera para 2 autos.</small>
          <textarea defaultValue={(initial.features.distribution || []).join("\n")} onChange={event => listFeature("distribution", event.target.value)}/>
        </label>
        <label className={styles.fullField}>Amenidades y acabados
          <small>Un elemento por línea. Ejemplos: Jardín privado, Alberca, Roof garden, Carpintería incluida, Acabados en mármol.</small>
          <textarea defaultValue={(initial.features.amenities || []).join("\n")} onChange={event => listFeature("amenities", event.target.value)}/>
        </label>
      </div></section>

      <section className={styles.formSection} id="price" data-step="3" hidden={step !== 3}><h2>Precio</h2><p>El importe se mostrará en pesos mexicanos en el catálogo.</p><div className={styles.pricePreview}>{formattedPrice}<small>{draft.operation === "sale" ? "Precio de venta" : "Renta mensual"}</small></div><div className={styles.fieldGrid}><label className={styles.field}>Operación<select value={draft.operation} onChange={event => change("operation", event.target.value as PropertyInput["operation"])}><option value="sale">Venta</option><option value="rent">Renta</option></select></label><label className={styles.field}>Precio<input type="number" required min="0" max="999999999999.99" step="0.01" value={draft.price} onChange={event => change("price", event.target.value)}/></label><label className={styles.field}>Moneda<select value={draft.currency} onChange={event => change("currency", event.target.value)}><option value="MXN">MXN · Peso mexicano</option></select></label></div></section>

      <section className={styles.formSection} id="photos" data-step="4" hidden={step !== 4}>{media || <p>Completa los pasos anteriores para añadir fotografías.</p>}</section>

      <section className={styles.formSection} id="publication" data-step="5" hidden={step !== 5}><h2>Publicación</h2><p><strong>{draft.title}</strong> · {draft.location.city} · {formattedPrice} · {(gallery ?? draft.images).length} fotografías</p><p>El estado define si la propiedad puede consultarse desde el sitio público.</p><div className={styles.publicationOptions}>{([['draft','Borrador'],['published','Publicada'],['archived','Archivada']] as const).map(([value,label]) => <label className={draft.status === value ? styles.publicationActive : ""} key={value}><input type="radio" name="property-status" value={value} checked={draft.status === value} disabled={value === "published" && !canPublish} onChange={() => { setPublicationError(""); change("status", value); }}/><strong>{label}</strong><small>{value === "published" && !canPublish ? "Requiere permiso para publicar." : publicationCopy(value)}</small></label>)}</div>{draft.status === "published" && <p className={styles.publishWarning}><strong>Se publicará al guardar.</strong> Verifica título, descripción, ubicación, precio, características y fotografías antes de continuar.</p>}{publicationError && <p className={styles.errorNotice} role="alert">{publicationError}</p>}</section>

      <div className={styles.formActions}>{step > 0 && <button type="button" className={styles.secondaryButton} onClick={() => void navigate(step - 1)}>Anterior</button>}{step < 5 && <button type="button" className={styles.primaryButton} disabled={saving} onClick={() => void navigate(step + 1)}>Continuar</button>}<span>{draft.status === "published" ? "Cambios públicos al guardar" : "Sin cambios públicos inmediatos"}</span><button type="button" className={styles.secondaryButton} onClick={onCancel}>Cancelar</button><button className={styles.primaryButton} hidden={step !== 5}>{saving ? "Guardando…" : "Guardar propiedad"}</button></div>
    </fieldset>
  </form>;
}
