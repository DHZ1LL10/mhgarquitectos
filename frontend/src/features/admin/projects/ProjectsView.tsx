"use client";
import Icon from "../shared/Icon";
import Link from "next/link";
import { can } from "../permissions";
import { useAdminSession } from "../shared/session";
import { useState } from "react";
import { categories, type ProjectSummary } from "@/features/projects/types";
import { useAdminQuery } from "../shared/use-admin-query";
import { ErrorState, LoadingState, PageHeader } from "../shared/ui";
import styles from "../admin.module.css";
import { formatDateTime } from "../shared/format";

export default function ProjectsView() {
  const { user } = useAdminSession();
  const query = useAdminQuery<ProjectSummary[]>("/admin/projects");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  if (!query.data && query.loading) return <LoadingState/>;
  if (query.error) return <ErrorState message={query.error} retry={query.reload}/>;
  const projects = (query.data || []).filter(project => (!category || project.category === category) && project.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  return <><PageHeader eyebrow="Portfolio" title="Proyectos" description="Administra los trabajos reales y elige qué mostrar en portada."/>
    <div className={styles.projectTools}>
    {can(user, "projects.manage") && <Link href="/admin/proyectos/nuevo" className={styles.primaryButton}>Nuevo proyecto</Link>}
    <div className={styles.fieldGrid}><label className={styles.field}><span><Icon name="search" size={15}/> Buscar</span><input value={search} onChange={e => setSearch(e.target.value)}/></label><label className={styles.field}>Categoría<select value={category} onChange={e => setCategory(e.target.value)}><option value="">Todas</option>{categories.map(c => <option key={c.slug} value={c.slug}>{c.label}</option>)}</select></label></div></div>
    <div className={styles.projectGrid}>{projects.map(project => <article key={project.id} className={styles.projectCard}>
      <div className={styles.projectCover}>{project.cover_image ? <img src={project.cover_image.secure_url} alt={project.cover_image.alt_text} loading="lazy"/> : <span>Sin portada</span>}</div>
      <div className={styles.projectBody}><h2>{project.name}</h2><p>{categories.find(c => c.slug === project.category)?.label} · {project.image_count} fotos</p><div className={styles.projectBadges}><span data-published={project.status === "published"}>{project.status === "published" ? "Publicado" : "Borrador"}</span>{project.featured && <span>★ Portada {project.featured_order}</span>}</div>{project.updated_at && <small>Actualizado {formatDateTime(project.updated_at)}</small>}<Link href={`/admin/proyectos/${project.id}`} className={styles.secondaryButton}>Editar proyecto</Link></div>
    </article>)}</div>{!projects.length && <p>No hay proyectos con estos filtros.</p>}</>;
}
