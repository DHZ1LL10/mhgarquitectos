# Fase 4I — Admin Operator UX + Media Resilience

## Alcance y estado

Cierre técnico local del 11 de diciembre de 2026, en `phase-4g-users-permissions`.
Base de la fase: `9fd76d1`. Bloques A y B: `e13eb66` y `924cf2a`.
El tercer commit incorpora asignación, permisos, guards y regresiones de cierre.
No se realizó push, deploy, merge, cambios remotos ni escrituras de producción.
`fotos.code-workspace` queda fuera de Git. No cambian assets originales ni derivados.

## 4I-A: fotografías

Flujo conservado: navegador → API autenticada → validación del archivo → Cloudinary
server-side → PostgreSQL. El uploader anterior era secuencial y una excepción
interrumpía el lote; los fallos de transporte terminaban en un mensaje genérico.

- Cola de hasta dos transferencias simultáneas; un fallo no detiene las demás.
- Estados por archivo: pendiente, subiendo, completado, error y reintentando.
- Retry individual conserva el `File`; deduplicación durante la sesión por
  nombre/tamaño/fecha de modificación. No hay retry automático de una escritura incierta.
- XHR informa progreso real de transferencia; 100% muestra «Guardando fotografía…»,
  porque todavía falta confirmar el almacenamiento. Timeout total de 120 segundos;
  timeout del proveedor permanece en 45 segundos.
- `429` pausa la cola según `Retry-After`; cabecera expuesta mediante CORS.
  Se conserva el presupuesto PostgreSQL de 120 imágenes/15 minutos por usuario,
  configurable, y el límite de 8 MiB. Sin uploads unsigned ni secretos cliente.
- Selección múltiple, selector de carpeta y dropzone; rechazo explícito HEIC/HEIF
  y filtrado de archivos no admitidos. Validación real JPEG/PNG/WebP en backend.
- Errores SDK controlados como 503; logs sólo registran el tipo de excepción.
- Galería 3/2/1 columnas según ancho, miniaturas con proporción estable, selección,
  preview, portada, eliminación confirmada y reorder persistente. Botones «Mover
  antes/después» sirven como alternativa accesible al drag & drop.
- Eliminación múltiple usa las operaciones individuales existentes, secuenciales:
  conserva el resultado confirmado y muestra el punto de fallo. No promete atomicidad
  del lote ni introduce borrado masivo de base de datos.
- Reorder exige exactamente el conjunto de IDs del registro, sin duplicados ni IDs
  ajenos; bloqueo de fila, posiciones transitorias para evitar colisiones y auditoría.
  Proyectos conservan portada explícita; en Propiedades la primera imagen sigue siendo portada.

## 4I-B: operación administrativa

Se conserva la identidad verde/crema, tipografía y arquitectura existentes. Sidebar,
campos, botones y foco tienen mayor legibilidad; tablas conservan su adaptación a
tarjetas móviles y el sidebar su drawer. Inicio incorpora accesos de creación
condicionados a permisos.

Propiedades tiene seis pasos: Información, Ubicación, Características, Precio,
Fotografías y Publicación. Sólo uno visible; navegación directa y anterior/siguiente,
indicadores de completitud y resumen. Antes de abrir Fotografías se valida y persiste
un borrador real, conservando el estado del formulario sin remount. La edición de
datos no reemplaza la galería. Publicación conserva validaciones del dominio.

Proyectos mantiene su formulario corto en secciones y comparte el editor de media;
no se le añade un stepper de seis pasos innecesario. Los usuarios tienen presets
Recepción, Comercial, Arquitecto y Contenido, además de permisos personalizados.
Owner conserva su rol de control total, sin convertirlo en un preset staff.

## 4I-C: permisos y asignación

| Permiso / rol | Efecto |
| --- | --- |
| `projects.view` | Consultar proyectos |
| `projects.manage` | Crear/editar borradores y media de borradores; requiere view |
| `projects.publish` | Publicar/despublicar y modificar publicados, incluida su media; requiere view/manage |
| `appointments.manage_assigned` | Modificar citas sólo cuando el usuario es responsable; requiere appointments.view |
| `appointments.manage` | Conserva la gestión global ya existente para personal autorizado |
| Owner | Bypass completo; único que asigna/reasigna responsables |

Arquitecto: dashboard, appointments.view/manage_assigned y kitchens.view.
Puede consultar todas, UI inicia en «Mías», puede cambiar a «Todas»; otros registros
quedan de sólo lectura. No recibe Clientes, Propiedades, Proyectos ni Usuarios.
El acceso al contacto relacionado se resuelve por las relaciones del registro;
listado y detalle global de Clientes continúan protegidos en backend.

Contenido: dashboard y view/manage/publish de Propiedades y Proyectos, sin acceso
operativo a clientes/citas/cocinas. Los permisos se verifican en cada mutación;
esconder o deshabilitar controles es sólo una ayuda UX.

La migración `0008_operator_assignments`, sobre `0007_managed_projects`, añade:

- `assigned_user_id` nullable a citas y cotizaciones, FK a AdminUser con SET NULL,
  e índice en cada tabla. Históricos siguen sin asignar; no se infiere a partir de advisor.
- `workflow_status` nullable de cocina, con CHECK pending/in_progress/completed.
  Es seguimiento operativo; no modifica el snapshot comercial ni el estado de su cita.
- Los usuarios con projects.manage reciben projects.view y projects.publish para
  preservar su capacidad anterior; no se alteran los demás usuarios.

Endpoints nuevos (prefijo `/api/v1`):

- GET `/admin/assignments/people`, sólo owner.
- POST `/admin/assignments/{appointments|kitchens}/{id}`, sólo owner; admite null
  para quitar responsable y valida usuario activo con acceso al módulo.
- PATCH `/kitchen-configurations/{id}/workflow`, owner o responsable actual con kitchens.view.
- POST `/admin/media/{projects|properties}/{id}/reorder`, permisos del recurso y auditoría.
- Listados administrativos de citas/cocinas aceptan `scope=mine|all` y
  `assigned_user_id`; filtrado antes de paginar. API mantiene all por compatibilidad;
  UI aplica el default según permisos. Owner dispone de filtro de responsable.

Sesiones HttpOnly, CSRF, CORS exacto, Argon2id, rate limits y auditoría se conservan.
La asignación no sustituye advisor, no cambia folios y no ejecuta seeds sobre bases reales.

## Validación técnica

- Suite completa PostgreSQL Docker: **157 passed**, una advertencia de deprecación
  preexistente de Starlette/httpx. Sin SQLite ni Cloudinary real.
- Las dos pruebas de acceso operativo se vuelven a ejecutar después de ampliar
  aserciones de cocinas ajenas y revocación inmediata tras desasignación.
- Ruff check, Ruff format check (86 archivos) y compileall correctos.
- Upgrade/downgrade/upgrade de 0008 verificado previamente en PostgreSQL de prueba.
  Al retomar se confirma head, los permisos migrados del usuario fixture y se ejecuta
  de nuevo el runner Alembic: upgrade/current/check, sin nuevas operaciones.
- Frontend: **122 passed**; incluye lógica de cola y contratos de selección, reorder,
  responsive, stepper, presets, controles únicos y guards. Los contratos de fuente
  no equivalen a pruebas visuales ni de interacción en navegador.
- Typecheck, lint y build correctos con DEPLOYMENT_ENV=staging y las seis variables
  de despliegue explícitas. Un primer typecheck sin esas variables fue rechazado
  correctamente por la validación estricta; no se relajó configuración.
- verify:legacy: 415 hashes originales y 415 copias públicas íntegros. Sin cambios
  bajo frontend/public respecto a 9fd76d1; portfolio de 381 imágenes intacto.
- verify:routes: 23 rutas principales 200, rutas privadas/ilegales 404, 45 assets
  de proyectos y optimización Next/Image, sitemap/robots y ausencia de galerías
  completas en HTML/RSC de listados. Prueba HTTP, no navegador.
- Para HTTP se usó el build staging con runtime local y API temporal en 127.0.0.1:8002
  contra test-db; bootstrap de 24 proyectos y Mata Larga exclusivamente allí.
- git diff --check y escáner existente scripts/check_tracked_secrets.py antes del commit.

## QA manual pendiente (no ejecutada)

Repetir estos recorridos en desktop 1280/1440/1920 y móvil 360/390/430:

- [ ] Propiedad nueva → cuatro pasos de datos → borrador persistido → Fotografías.
- [ ] Soltar nueve imágenes; provocar fallo de una, verificar continuidad y reintentar.
- [ ] Seleccionar portada, multiselección, eliminar con confirmación y reordenar.
- [ ] Recargar, publicar y comprobar galería pública; confirmar integridad de Mata Larga.
- [ ] Proyecto nuevo → galería → portada → reorder → publicar → portfolio público.
- [ ] Arquitecto: login → Mías → cambiar estado propio → otra cita/cocina de sólo lectura.
- [ ] Intentar mutación ajena devuelve 403; Todas muestra registros y contacto relacionado.
- [ ] Clientes globales bloqueados; sin enlaces a módulos no autorizados.
- [ ] Contenido: propiedades/proyectos/publicación; usuarios/clientes/citas/cocinas bloqueados.
- [ ] Owner: asignar/reasignar/desasignar; comprobar revocación de edición del responsable anterior.
- [ ] Presets y permisos personalizados, incluidos projects.view/manage/publish.
- [ ] Drawer, stepper horizontal, toolbar, foco por teclado, preview, carga y errores legibles.
- [ ] Reorder en móvil usando botones; en desktop drag & drop; sin overflow ni saltos graves.
- [ ] Cloudinary real en staging: éxito, indisponibilidad, timeout y 429/Retry-After.

## Riesgos y siguiente operación autorizada

No hay QA visual ni prueba con Cloudinary real en esta fase. Archivos pendientes de
upload viven en memoria y no sobreviven a cerrar/recargar la pestaña. Ante timeout
de resultado incierto, revisar la galería antes de reintentar para evitar duplicar
una imagen que el servidor pudiera haber guardado. La deduplicación de cola no es
una garantía de idempotencia distribuida. Borrado por lote puede completarse parcialmente.

No se requieren variables nuevas: se mantienen las CLOUDINARY_* server-side y
MEDIA_MAX_FILE_BYTES=8388608, MEDIA_UPLOAD_LIMIT=120, MEDIA_UPLOAD_WINDOW_SECONDS=900.
Una futura liberación autorizada debe respaldar DB, migrar a head antes de habilitar
frontend nuevo, comprobar permisos migrados y ejecutar esta checklist en staging.
El downgrade es para reversión controlada: conserva registros comerciales, pero
elimina asignaciones/seguimiento y permisos nuevos; respaldar esos datos antes de usarlo.
Nada de ese despliegue se ejecutó durante este cierre.
