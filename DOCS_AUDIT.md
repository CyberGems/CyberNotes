# Auditoría de documentación — CyberNotes

Fecha: 2026-12-06. Alcance: `README.md`, `README.es.md`, `PRIVACY*.md`, `AI-DISCLOSURE*.md`, `CHANGELOG.md`, `.github/`, `winget-*.yaml`, `docs/`, `scripts/` y los flujos de CI. No se modificó ningún archivo de código de la aplicación ni ninguna documentación: este archivo es solo el informe.

La wiki local (`C:\CyberGems\CyberNotes.wiki`) se revisa como **anexo** porque ambos README la declaran fuente canónica, aunque es un repositorio distinto. El mismo criterio aplica a los datos del sitio web (`C:\CyberGems\_Website`): no se encontraron contradicciones nuevas respecto de los README.

Prioridades: **Alta** = dato falso que afecta instalación, seguridad o comportamiento visible; **Media** = información desactualizada o laguna relevante; **Baja** = pulido y coherencia.

## Resumen por categoría

| Categoría | Problemas |
|---|---:|
| A. Instalación y requisitos | 5 |
| B. Atajos y features renombradas/eliminadas | 4 |
| C. Capturas y valores de ejemplo de configuración | 2 |
| D. Variables de entorno y flags sin documentar | 3 |
| E. Comandos y scripts | 1 |
| F. Localización de la propia documentación | 4 |
| G. CHANGELOG, release y declaraciones | 2 |
| H. Arquitectura y enlaces | 1 |
| I. Cifras de features | 2 |
| **Total** | **24** |

## Verificado sin cambios

- No hay enlaces relativos rotos ni imágenes locales ausentes en los README, PRIVACY, AI-DISCLOSURE, CHANGELOG ni en la plantilla de release. Las cuatro capturas de `docs/screenshots/` y los SVG/PNG de `assets/donate/` existen.
- Todos los archivos listados en el árbol de arquitectura de los README existen. La tabla de artefactos de `winget-*.yaml` y la plantilla `.github/release-template.md` usan marcadores coherentes con `release.yml`.
- `PRIVACY.md` y `PRIVACY.es.md` son correctos: ruta `%APPDATA%\CyberNotes\`, `cybernotes.db`, `images\`, `backups\`, logs y diccionarios; `CYBERNOTES_USER_DATA_DIR`; legado `%APPDATA%\cyber-notes` conservado; ausencia de `deleteAppDataOnUninstall`; comprobación de actualizaciones 8 s tras el inicio y cada 6 h; claves `auto_check_updates` y `spellcheck_enabled`. Evidencia: `shared/dataFolder.ts:4-7`, `electron/main.ts:104-132,270-276,4446-4448,2840-2912`, `electron/updater.ts:11-12,133-136,241-243`.
- Los valores 20 iconos, 10 colores de acento, intensidad 0–100 %, desenfoque 0–40 px, opacidad 0–95 %, bloqueo 1 min–24 h, copias 6/12/24 h o semanales con 1/3/5/7 copias, Emoji 18.0, corrector inglés/español, historial de versiones, vista de tarjetas, vídeos, registro de accesos y Zona de peligro existen en el código. Las dos excepciones están en I1 e I2.
- `CHANGELOG.md` mantiene el mismo número de viñetas en inglés y español en las 20 versiones publicadas.
- No hay rastro de `F6` como atajo de CyberNotes en código ni documentación; no hay nada que corregir al respecto.

---

## A. Instalación y requisitos

### A1 · Alta · Versión de artefacto fijada en los README

- **Archivo:** `README.md:321-322` y `README.es.md:321-322`.
- **Qué está mal:** la tabla "Distribution" anuncia `CyberNotes_Setup_1.19.0.exe` y `CyberNotes_Portable_1.19.0.exe`, pero `package.json:5` declara `1.19.3` y las plantillas (`package.json:45,66`) generan el nombre con `${version}`. Además, la convención del repositorio prohíbe fijar versiones actuales en documentación de usuario.
- **Texto propuesto (ambos README):**

```text
| Artifact | Description |
|---|---|
| `CyberNotes_Setup_{version}.exe` | NSIS installer (interactive wizard, custom install dir) |
| `CyberNotes_Portable_{version}.exe` | Portable build (zero-install) |
```

En español: `Instalador NSIS (asistente interactivo, directorio personalizado)` y `Compilación portable (sin instalación)`.

### A2 · Alta · Nombre incorrecto del instalador en la guía de SmartScreen

- **Archivo:** `README.md:188,192` y `README.es.md:188,192`.
- **Qué está mal:** se indica `CyberNotes-Setup.exe` con guion y sin versión. El artefacto real es `CyberNotes_Setup_<version>.exe`, con guion bajo (véase A1).
- **Texto propuesto:**

```text
1. Run the `CyberNotes_Setup_{version}.exe` installer. Windows may show the blue "Windows protected your PC" dialog.
2. Click the small More info link. The expanded dialog shows your installer: `CyberNotes_Setup_{version}.exe`.
```

Español: `Ejecuta el instalador \`CyberNotes_Setup_{version}.exe\`. Windows puede mostrar...` y `El diálogo expandido muestra tu instalador: \`CyberNotes_Setup_{version}.exe\`.`

### A3 · Alta · Requisito mínimo de Node.js equivocado

- **Archivo:** `README.md:286` y `README.es.md:286`.
- **Qué está mal:** "Node.js v18+ (LTS recommended)". Electron `42.11.18` declara `node >= 22.12.0` en `package-lock.json:4542-4544`, y todos los flujos usan Node 22 (`release.yml:32`, `smoke.yml:17,36`, `tray-tooltip-check.yml:19`). Vite por sí solo acepta 18, pero la herramienta del proyecto no.
- **Texto propuesto:**

```text
- Node.js 22.12 or newer (LTS recommended; CI uses Node 22)
```

Español: `- Node.js 22.12 o superior (se recomienda LTS; CI usa Node 22)`.

### A4 · Baja · "npm o yarn" sin base real

- **Archivo:** `README.md:287` y `README.es.md:287`.
- **Qué está mal:** el repositorio incluye `package-lock.json` y no `yarn.lock`; CI usa `npm ci`. Recomendar yarn crea instalaciones no reproducibles.
- **Texto propuesto:**

```text
- npm (the repository ships package-lock.json; use npm ci for reproducible installs)
- npm (el repositorio incluye package-lock.json; usa npm ci para instalaciones reproducibles)
```

### A5 · Baja · Verificación de integridad desactualizada

- **Archivo:** `README.md:198` y `README.es.md:198`.
- **Qué está mal:** "compare the SHA with the GitHub release" no menciona `SHA256SUMS.txt`, que ahora se publica en cada release (`release.yml:179-209`, `.github/release-template.md:82`).
- **Texto propuesto:** `You can verify the file independently: compare its SHA-256 with the \`SHA256SUMS.txt\` asset in the GitHub release, scan it on VirusTotal, or build from source.` / `Puedes verificar el archivo de forma independiente: compara su SHA-256 con \`SHA256SUMS.txt\` en los archivos del release...`.

---

## B. Atajos y features renombradas/eliminadas

### B1 · Alta · `Alt+Shift+F` no crea una nota flotante

- **Archivo:** `README.md:210,335` y `README.es.md:210,335`.
- **Qué está mal:** ambos README dicen "Create new floating note" / "Crear nueva nota flotante". El atajo existe, pero llama a `toggleAllStickyNotes()` (`electron/main.ts:1652-1666`), que solo muestra/oculta las notas ya abiertas y devuelve `false` si no hay ninguna (`electron/main.ts:1533-1537`). La propia UI lo describe bien en `src/locales/en.json:623`: "Global shortcut to show/hide all active floating notes".
- **Texto propuesto:**

```text
| `Alt+Shift+F` | Show/hide all active floating notes (global, customizable) |
```

Español: `| \`Alt+Shift+F\` | Mostrar u ocultar todas las notas flotantes activas (global, personalizable) |`. En "Using the App" (línea 210): `...o usa \`Alt+Shift+F\` para mostrar u ocultar las notas flotantes activas.`

Si el comportamiento deseado es **crear** una nota, entonces el cambio es de código (`electron/main.ts:1652-1666`), no de documentación; ver la sección "Qué necesito de ti".

### B2 · Media · `Alt+M` documentado dos veces con acciones distintas

- **Archivo (wiki, anexo):** `Keyboard-Shortcuts.md:40,108` y `Keyboard-Shortcuts-es.md:40,108`.
- **Qué está mal:** la misma tecla aparece como "App Menu" y como "Character Map". En el código ambas acciones están activas: menú de la barra en `TitleBar.tsx:251-266` y mapa de caracteres en `NoteEditor.tsx:3724-3729`. El lector no puede saber cuál se ejecuta.
- **Texto propuesto:** mantener una sola fila por contexto y avisar del conflicto:

```text
| `Alt+M` | App Menu | Opens the title bar More menu when focus is outside the editor |
| `Alt+M` | Character Map | Opens the character map when the editor has focus; note: both handlers are currently active |
```

### B3 · Media · `Alt+V` documentado solo para vídeo, pero también cambia la vista

- **Archivo (wiki, anexo):** `Keyboard-Shortcuts.md:107` y `Keyboard-Shortcuts-es.md:107`.
- **Qué está mal:** "Insert Video" es real (`NoteEditor.tsx:3718-3723`), pero `Alt+V` también alterna el modo de vista de la lista (`NoteList.tsx:702-714`). `CHANGELOG.md:167,174` documentó el atajo de vistas y `CHANGELOG.md:58,77` añadió el de vídeo sin resolver la colisión.
- **Texto propuesto:** `| \`Alt+V\` | Insert Video / Cycle note views | Inserts a video when the editor has focus; otherwise cycles the note-list view. Both handlers are currently active; consider resolving the conflict in code. |` (y la versión española equivalente).

### B4 · Baja · Tablas de atajos incompletas tras los cambios posteriores a v1.19.3

- **Archivo:** `README.md:332-345` y `README.es.md:332-345`; wiki `Keyboard-Shortcuts.md` y `-es.md`.
- **Qué está mal:** el código añadió atajos tras la última versión etiquetada y no aparecen en ninguna tabla: exportar PDF/Markdown/Texto/HTML con `Alt+P`, `Alt+K`, `Alt+X`, `Alt+W` (`4b7c2f7`, `TitleBar.tsx`), `Alt+F4` cierra aunque X esté configurada para minimizar, y `Alt+E` abre el selector de emoji (`NoteEditor.tsx:3730-3735`). `Alt+E` tampoco está en la tabla resumida del README.
- **Texto propuesto:** añadir al README, después de la fila de `Ctrl+S`:

```text
| `Alt+E` | Open emoji picker |
| `Alt+P` / `Alt+K` / `Alt+X` / `Alt+W` | Export as PDF / Markdown / plain text / HTML |
| `Alt+F4` | Close the app (even when X minimizes to tray) |
```

Español: `Abrir el selector de emoji`, `Exportar como PDF / Markdown / texto plano / HTML` y `Cerrar la app (incluso si X minimiza a la bandeja)`. La wiki debe ampliarse con las mismas filas.

---

## C. Capturas y valores de ejemplo de configuración

### C1 · Alta · Bloque de código falso en las capturas principales

- **Archivo:** `docs/screenshots/main-en.png` y `docs/screenshots/main-es.png`, mostrados en `README.md:78-80` y `README.es.md:78-80`.
- **Qué está mal:** la nota "Weekly plan" muestra un fragmento `export interface OrionSyncConfig { storageMode: 'local-sqlite'; backupIntervalHours: 6 | 12 | 24; keepSnapshots: number; }` y un `defaultConfig` con `backupIntervalHours: 12, keepSnapshots: 5`. Ninguno de esos identificadores existe en CyberNotes (búsqueda en `src/`, `electron/` y `shared/` sin resultados). Un lector puede creer que son claves de configuración reales.
- **Texto propuesto:** regenerar la capa de código de la captura con un ejemplo honesto, por ejemplo:

```text
// CyberNotes keeps notes in a local SQLite database.
// Backups: every 6 / 12 / 24 hours or weekly.
// Keep 1, 3, 5 or 7 copies in the folder you choose.
```

O, si se prefiere mantener seudocódigo, añadir encima la línea `// Illustrative example, not CyberNotes setting names.` El pie de imagen actual ("code blocks") puede conservarse.

### C2 · Alta · JSON de configuración falso en las capturas de notas flotantes

- **Archivo:** `docs/screenshots/floating-note-en.png` y `docs/screenshots/floating-note-es.png`, en `README.md:83-85` y `README.es.md:83-85`.
- **Qué está mal:** la nota "Snapshot config" muestra `{ "storage": "local-sqlite", "backupHours": 12, "keepSnapshots": 5 }`. Tampoco son claves reales: las opciones reales son intervalo 6/12/24 h o semanal y número de copias 1/3/5/7 (`shared/backup.ts:3-6`, `SettingsModal.tsx:3386-3391`).
- **Texto propuesto:** sustituir el bloque por contenido de nota no configurativo, por ejemplo `Local by default. Automatic backups every 12 hours, keeping 5 copies in your chosen folder.` / `Por defecto en local. Copias automáticas cada 12 horas, conservando 5 ejemplares en la carpeta que elijas.` Si se decide mantener el JSON, rotularlo como `Illustrative sample, not app settings` / `Ejemplo ilustrativo, no ajustes de la app`.

---

## D. Variables de entorno y flags sin documentar

### D1 · Media · Flags de la aplicación ausentes

- **Archivo:** `README.md:204-214` y `README.es.md:204-214` (sección "Using the App").
- **Qué está mal:** `--hidden` (`electron/main.ts:2589`, usado por el inicio minimizado) y `--debug` (`electron/main.ts:2675-2679`, habilita DevTools en una compilación de producción) no aparecen en ninguna guía.
- **Texto propuesto:** nuevo apartado corto:

```text
### Advanced launch flags

- `--hidden` starts CyberNotes without showing the main window (used by "Start with Windows").
- `--debug` enables DevTools in a packaged build. Diagnostic use only; leave it off for normal use.
```

Español: `--hidden inicia CyberNotes sin mostrar la ventana principal (lo usa "Iniciar con Windows")` y `--debug habilita DevTools en una compilación empaquetada. Solo diagnóstico; déjalo desactivado en el uso normal`.

### D2 · Media · Variables de desarrollo ausentes

- **Archivo:** `README.md:280-302` y `README.es.md:280-302` ("Building from Source").
- **Qué está mal:** `VITE_DEV_SERVER_URL` (`electron/main.ts:44,47`) y `DISABLE_HMR=true` (`vite.config.ts:66`) se usan en el arranque de desarrollo y no se documentan.
- **Texto propuesto:** añadir tras "Development":

```text
Development-only environment variables: `VITE_DEV_SERVER_URL` overrides the renderer URL used by the Electron main process; `DISABLE_HMR=true` disables Vite hot reload.
```

Español: `Variables solo para desarrollo: \`VITE_DEV_SERVER_URL\` sustituye la URL del renderer que usa el proceso principal; \`DISABLE_HMR=true\` desactiva la recarga en caliente de Vite.`

### D3 · Baja · Flags de los scripts de soporte ausentes

- **Archivo:** `README.md:304-313` y `README.es.md:304-313`; `scripts/capture-shots.mjs:25-35`, `scripts/record-demo.mjs:28-32`, `scripts/check-i18n.cjs:522,531`, `scripts/test-more-menu.cjs:21`, `test/more-menu-smoke.cjs:9,176-179`.
- **Qué está mal:** no se documentan `--out/--langs/--themes` (capturas), `--out/--lang/--theme/--fps/--width` (demo), `--list-unread` (i18n) ni `CYBERNOTES_MENU_TEST_DIR`, `CYBERNOTES_MENU_TEST_SHOT` y `ELECTRON_RUN_AS_NODE` (pruebas). Tampoco se menciona que `LOCALAPPDATA` se usa para la caché de ffmpeg en la grabación.
- **Texto propuesto:** ampliar la tabla de scripts con una columna "Options" o una nota: `npm run shots -- --out test-results/shots --langs en,es --themes cyber-dark,graphite,light`; `npm run demo -- --out ... --lang es --fps 30`; `npm run i18n:check -- --list-unread`. Las variables de prueba pueden quedar en un apartado "Internal test flags" de la wiki de contribución.

---

## E. Comandos y scripts

### E1 · Media · Tabla "Available Scripts" incompleta

- **Archivo:** `README.md:304-313` y `README.es.md:304-313`.
- **Qué está mal:** se listan 6 de los 12 scripts de `package.json:13-24`. Faltan `i18n:check`, `shots`, `demo`, `test:menu`, `installer-graphics` y `postinstall`. El apartado "Help translate" (línea 326) pide ejecutar la comprobación de localización sin dar el comando.
- **Texto propuesto:** añadir filas:

```text
| `npm run i18n:check` | Check every shipped locale for missing, orphaned or untranslated keys |
| `npm run shots` | Capture screenshots with Playwright (`--out`, `--langs`, `--themes`) |
| `npm run demo` | Record the demo video/GIF (`--out`, `--lang`, `--theme`, `--fps`, `--width`) |
| `npm run test:menu` | Run the isolated title-bar More menu smoke test |
| `npm run installer-graphics` | Regenerate the NSIS sidebar artwork |
| `npm run postinstall` | Rebuild native Electron dependencies (runs automatically on install) |
```

Español: verificar catálogos; capturar capturas con Playwright; grabar el vídeo/GIF de demostración; ejecutar la prueba aislada del menú Más; regenerar el arte del instalador; reconstruir dependencias nativas (se ejecuta automáticamente al instalar).

---

## F. Localización de la propia documentación

### F1 · Media · Encabezado sin traducir en el README en español

- **Archivo:** `README.es.md:34`.
- **Qué está mal:** `## 📑 Table of Contents`, igual que en el README inglés.
- **Texto propuesto:** `## 📑 Tabla de contenidos`. El resto de encabezados ES sí está traducido y mantiene el mismo orden que en inglés.

### F2 · Baja · Texto de resumen sin traducir en el README en español

- **Archivo:** `README.es.md:51,55`.
- **Qué está mal:** `<summary>🔗 Related links (outside this README)</summary>` y el elemento de lista `💾 [Releases]` están en inglés.
- **Texto propuesto:** `<summary>🔗 Enlaces relacionados (fuera de este README)</summary>` y `💾 [Lanzamientos](https://github.com/CyberGems/CyberNotes/releases)`.

### F3 · Alta · La wiki dice que la interfaz solo está en inglés y español

- **Archivo (wiki, anexo):** `FAQ.md:97` y `FAQ-es.md:97`.
- **Qué está mal:** "Yes. Full English and Spanish UI with instant switching." / "Sí. Interfaz completa en inglés y español con cambio instantáneo." El repositorio ships seis catálogos (`src/locales/`: en, es, de, fr, it, pt) y el README ya lo documenta en la línea 165.
- **Texto propuesto:** `Yes. Full interface in English, Spanish, German, French, Italian and Portuguese (Brazil), with instant switching.` / `Sí. Interfaz completa en inglés, español, alemán, francés, italiano y portugués (Brasil), con cambio instantáneo.`

### F4 · Alta · La página de Ajustes de la wiki sigue mostrando solo dos idiomas

- **Archivo (wiki, anexo):** `Settings.md:13` y `Settings-es.md:13`.
- **Qué está mal:** `| **Interface Language** | Español / English, applied immediately |` y su espejo español. Contradice `Languages-and-Localization.md:7`, que sí describe los seis idiomas objetivo.
- **Texto propuesto:** `| **Interface Language** | English, Español, Deutsch, Français, Italiano or Português (Brasil); applied immediately |` / `| **Idioma de la interfaz** | English, Español, Deutsch, Français, Italiano o Português (Brasil); se aplica al instante |`.

---

## G. CHANGELOG, release y declaraciones

### G1 · Media · El CHANGELOG no cubre los cambios publicados desde v1.19.3

- **Archivo:** `CHANGELOG.md:5` (última sección `1.19.3 - 2026-11-19`).
- **Qué está mal:** hay 92 commits desde esa etiqueta, muchos de ellos visibles para el usuario: interfaz en seis idiomas, sección GitHub Star, diez colores de acento persistentes, atajos de la barra de título, capturas bilingües y vídeo de demostración, guía de donaciones con Dogecoin. El README ya describe varias de esas funciones, pero el CHANGELOG no las registra. La convención del repositorio prohíbe un apartado `[Unreleased]`, así que la solución no es añadir uno.
- **Texto propuesto:** al crear la siguiente etiqueta, añadir una sección nueva arriba con el formato exigido:

```text
## [X.Y.Z] - YYYY-MM-DD

### 🇺🇸 English

- Ship the interface in six languages ...
- Add a bilingual GitHub Star section and the persistent accent palette ...
- Standardize title bar export shortcuts and Alt+F4 handling ...

### 🇪🇸 Español

- Publica la interfaz en seis idiomas ...
- Añade la sección bilingüe GitHub Star y la paleta de acento persistente ...
- Estandariza los atajos de exportación y el comportamiento de Alt+F4 ...
```

La lista completa debe construirse con `git log v1.19.3..HEAD` antes del tag, agrupando commits relacionados.

### G2 · Baja · La declaración de IA afirma builds en CI en cada push

- **Archivo:** `AI-DISCLOSURE.md:9-11` y `AI-DISCLOSURE.es.md:10-12`.
- **Qué está mal:** "Automated checks (builds, tests and repository conventions) run in CI on every push". No existe un flujo de build en cada push: `release.yml:3-7` solo se dispara por etiquetas `v*` o ejecución manual; los push ejecutan pruebas y guardas (`smoke.yml`, `shortcut-check.yml`, `tray-tooltip-check.yml`, `readme-sync.yml`).
- **Texto propuesto:** `Automated checks (tests, localization and repository conventions) run in CI on every push and pull request; installer builds run when a release tag is pushed. They complement, not replace, human review.` / `Las comprobaciones automáticas (pruebas, localización y convenciones del repositorio) se ejecutan en CI en cada push y pull request; los instaladores se compilan al publicar una etiqueta de release. Complementan, pero no sustituyen, la revisión humana.`

---

## H. Arquitectura y enlaces

### H1 · Baja · El árbol de arquitectura no incluye módulos añadidos recientemente

- **Archivo:** `README.md:228-278` y `README.es.md:228-278`.
- **Qué está mal:** todas las rutas listadas existen, pero faltan módulos que ya forman parte del proyecto: `src/components/VersionHistoryModal.tsx`, `CharacterMapModal.tsx`, `EmojiPickerModal.tsx`, `SettingsSearch.tsx`, `TrayPinAnimation.tsx`, `EditorEdgeToggle.tsx`, `TitleBarUpdateButton.tsx`, `electron/tray-tooltip.ts`, `electron/github-star.ts`, `shared/dataFolder.ts`, `shared/factoryNotes.ts` y `shared/toolbarDefaults.ts`.
- **Texto propuesto:** añadir esas entradas en su carpeta correspondiente, con descripciones cortas paralelas en ambos README, por ejemplo `│   │   ├── VersionHistoryModal.tsx  Local snapshots with preview and restore` / `... Instantáneas locales con vista previa y restauración`. No hay enlaces rotos que corregir: la comprobación automática de rutas relativas e imágenes dio cero fallos.

---

## I. Cifras de features

### I1 · Media · "20 colores únicos (unicidad garantizada)" no es cierto

- **Archivo:** `README.md:120` y `README.es.md:120`.
- **Qué está mal:** el selector de `Sidebar.tsx:59-65` ofrece 20 colores, pero la lista usada para excluir colores repetidos en `MainApp.tsx:1624-1637` repite `#06b6d4` y omite `#e2e8f0`. Por tanto, dos carpetas pueden acabar con el mismo color. La documentación afirma una garantía que el código no ofrece.
- **Texto propuesto (mientras no se corrija el código):** `- **Folders**: Custom names, 20 icon options and 20 colors in the picker` / `- **Carpetas**: nombres personalizados, 20 opciones de icono y 20 colores en el selector`. Si se prefiere conservar "enforced uniqueness", hay que corregir primero `MainApp.tsx:1632` (fuera del alcance de esta auditoría).

### I2 · Media · "5 synthesized presets" cuenta el modo silenciado

- **Archivo:** `README.md:136` y `README.es.md:136`.
- **Qué está mal:** `src/utils/audio.ts` implementa 4 presets sintetizados (`mechanical-click`, `cyber-beep`, `digital-chime`, `glitch-blip`); el quinto valor del desplegable es `off` / "Muted" (`SettingsModal.tsx:2099-2105`, `src/locales/en.json:439-445`).
- **Texto propuesto:** `- **Caps Lock Manager**: Auto-off after inactivity with a themed title-bar countdown and dismissible notice, plus 4 synthesized sound presets and a Muted option` / `- **Gestor de Bloc Mayús**: apagado automático tras la inactividad con cuenta regresiva temática en la barra y aviso cerrable, además de 4 presets de sonido sintetizado y la opción Silenciar`.
