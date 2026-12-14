"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { adminApi } from "./api-client";
import { initialSessionError } from "./auth-state";
import { parseUser } from "./contracts";
import styles from "./admin.module.css";

export default function Login() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let mounted = true;
    Promise.resolve().then(() => adminApi().request("/auth/me")).then(value => { const user = parseUser(value); if (mounted) router.replace(user.must_change_password ? "/admin/cambiar-contrasena" : "/admin"); }).catch(error => { if (mounted) setError(initialSessionError(error)); });
    return () => { mounted = false; };
  }, [router]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError("");
    const data = new FormData(event.currentTarget);
    try { const user = parseUser(await adminApi().request("/auth/login", "POST", { email: data.get("email"), password: data.get("password") })); router.replace(user.must_change_password ? "/admin/cambiar-contrasena" : "/admin"); }
    catch (error) { setError(error instanceof Error ? error.message : "No se pudo iniciar sesión."); }
    finally { setBusy(false); }
  }
  return <main className={styles.loginShell}>
    <aside className={styles.loginPhoto} aria-label="Fachada de MHG Arquitectos">
      <div className={styles.loginPlaque}><strong>Diseñamos. Construimos. Equipamos.</strong><span>mhgarquitectos.com</span></div>
    </aside><section className={styles.loginContent}><div>
    <header className={styles.loginBrand}><span className={styles.loginMonogram} aria-hidden="true">MHG</span><p>MHG Arquitectos<span>Centro de operaciones</span></p></header>
    <h1>Bienvenido de nuevo</h1><p className={styles.loginSubtitle}>Acceso exclusivo para el equipo administrativo.</p>
    {error && <p role="alert" className={styles.errorNotice}>{error}</p>}
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.field}>Correo electrónico<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
      <label className={styles.field}>Contraseña<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
      <button className={styles.primaryButton} disabled={busy}>{busy ? "Iniciando sesión…" : "Iniciar sesión"}</button>
    </form><a className={styles.backLink} href="/">← Volver al sitio</a></div></section></main>;
}
