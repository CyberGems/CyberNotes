<p align="center">
  <img src="https://raw.githubusercontent.com/CyberGems/CyberNotes/main/public/icon.png" width="120" alt="CyberNotes">
</p>

## 📰 CyberNotes {{VERSION}}: Release Notes

### 🚀 What's new in this release

<!-- IMPORTANT FOR AGENTS & MAINTAINERS: Always rewrite this entire section and highlights with the ACTUAL release notes for this specific new version before tagging. NEVER leave or copy previous version notes! Use 25-45 words for the summary, lead with user-facing changes, and do not repeat the app name or version. Keep the Spanish mirror inside the details block in sync: translate the summary and rewrite the highlights. -->
<!-- COVERAGE: list every commit since the previous tag before drafting. Give every user-facing change at least one highlight and group related commits into one. Skip internal refactors, CI, tests and dependency bumps with no visible effect; keep small visible fixes such as copy, tooltips, shortcuts, themes, icons, spacing, stability and perceptible performance. Review the draft if 15+ user-facing commits produce fewer than 6 highlights, or 40+ total commits fewer than 8. Patch releases may have 1-3 highlights or a plain maintenance-only note. -->
<!-- LENGTH: GitHub cuts release bodies around 10,000 characters on the releases list page and can split a link or table there, so keep this rendered body under 9,700 characters. `node .github/scripts/validate-release-summary.mjs` enforces it. -->
<!-- changelog-summary:start -->
Adds a searchable keyboard shortcuts sheet with copy, reset and conflict warnings, a Lock keys settings tab with an on-screen toast, new title bar hotkeys, accent-insensitive search, safer password recovery, and portable image storage.
<!-- changelog-summary:end -->

---

### ✨ Key Features & Highlights

**New features**

- ⌨️ **Searchable shortcuts sheet**: open it with `Ctrl+/`, from More options → Help, About or Settings → General. Filter by group, move with the arrow keys, press Enter or click to copy a shortcut, or copy the filtered list. Global window shortcuts show their Customized badge, default chord and Reset action, and conflicts warn in the sheet and are rejected in Settings.
- 🔒 **Lock keys tab and toast**: a Settings tab gathers Caps Lock auto-unlock, notified keys (Caps Lock, Num Lock, Scroll Lock and Insert), the on-screen toast and the shared sound. The toast remembers an anchor per monitor, pauses on hover, dismisses on click, supports a persistent duration and previews each key; INS routes through the system Insert key and badge toggles are faster.
- 🧭 **More title bar shortcuts**: `Alt+N` opens recent notes, `Alt+B` locks the app, `Alt+L` cycles the layout, `Alt+I` toggles the sidebar and `Alt+O` opens the More menu. They work while the editor has focus, and the recent notes popover is fully keyboard navigable.

**Improvements**

- 🔎 **Smarter search and lists**: note search ignores accents and case, date groups stay in chronological order and refresh at midnight, and search bars show the `Ctrl+F` hint until focused.
- 🧱 **Editor and tabs**: the toolbar fits two compact rows with every control by default; tabs gain Move to folder, optional title scroll on hover, smoother wheel scrolling and a visible unsaved dot.
- 🔐 **Harder lock screen**: the recovery code is single use and rotates on reset, attempts are throttled after repeated failures, and the current password is revalidated when changing or removing it.
- ♿ **Keyboard and focus**: dialogs trap focus, every control gets a visible focus ring and accessible name, the tab strip is a real tablist, and every editable field opens the app text menu on right click.
- 🎨 **Theme polish**: the startup screen follows the active theme and accent, the light theme keeps tab hover outlines and quote blocks visible, Gray gets a muted red danger color, and reduced motion is respected everywhere.
- 🪟 **Floating notes and settings**: floating windows follow runtime language changes and move overflowing controls into a More menu; each settings tab gains a title and description, and closing tray-opened Settings returns focus to the editor.

**Security**

- 🖼️ **Portable images and backups**: attached images use a canonical app scheme in development and packaged builds, legacy paths migrate on startup with a safety copy, and JSON backups include the background image.

**Maintenance**

- 📦 **Docs and tests**: a Windows desktop end-to-end suite covers images, backups, lock keys and tabs, emoji names are localized in six languages, and lock screen glow and motion are softer.

<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>

### 🚀 Novedades de esta versión

Añade una hoja de atajos de teclado con búsqueda, copia, restablecimiento y avisos de conflicto, una pestaña de Teclas de bloqueo con aviso en pantalla, nuevos atajos en la barra de título, búsqueda sin acentos, recuperación de contraseña más segura y almacenamiento portátil de imágenes.

---

### ✨ Novedades destacadas

**Funciones nuevas**

- ⌨️ **Hoja de atajos con búsqueda**: ábrela con `Ctrl+/`, desde Más opciones → Ayuda, Acerca de o Ajustes → General. Filtra por grupo, muévete con las flechas, pulsa Enter o haz clic para copiar un atajo, o copia la lista filtrada. Los atajos globales muestran su distintivo Personalizado, su atajo predeterminado y Restablecer, y los conflictos avisan en la hoja y se rechazan en Ajustes.
- 🔒 **Pestaña Teclas de bloqueo y aviso flotante**: una pestaña de Ajustes reúne el desbloqueo automático de Bloq Mayús, las teclas notificadas (Bloq Mayús, Bloq Num, Bloq Despl e Insert), el aviso en pantalla y el sonido compartido. El aviso recuerda un ancla por monitor, se pausa al pasar el ratón, se cierra con un clic, admite duración persistente y previsualiza cada tecla; INS se enruta por la tecla Insert del sistema y los distintivos cambian más rápido.
- 🧭 **Más atajos en la barra de título**: `Alt+N` abre notas recientes, `Alt+B` bloquea la app, `Alt+L` cambia el diseño, `Alt+I` alterna la barra lateral y `Alt+O` abre el menú Más. Funcionan aunque el editor tenga el foco, y el panel de notas recientes se maneja por completo con el teclado.

**Mejoras**

- 🔎 **Búsqueda y listas más listas**: la búsqueda ignora acentos y mayúsculas, los grupos de fecha mantienen el orden cronológico y se actualizan a medianoche, y las barras de búsqueda muestran la pista `Ctrl+F` hasta recibir el foco.
- 🧱 **Editor y pestañas**: la barra de herramientas cabe en dos filas compactas con todos los controles por defecto; las pestañas añaden Mover a carpeta, desplazamiento opcional del título, rueda más suave y un punto visible de cambios sin guardar.
- 🔐 **Pantalla de bloqueo más dura**: el código de recuperación es de un solo uso y se renueva al restablecer, los intentos se limitan tras varios fallos y la contraseña actual se revalida al cambiarla o quitarla.
- ♿ **Teclado y foco**: los diálogos atrapan el foco, cada control tiene anillo de foco visible y nombre accesible, las pestañas son un tablist real y cada campo editable abre el menú de texto con clic derecho.
- 🎨 **Retoques de tema**: la pantalla de arranque sigue el tema y el acento activos, el tema claro mantiene visibles los contornos de pestaña y las citas, el tema Gris estrena un rojo apagado para acciones destructivas y se respeta el movimiento reducido.
- 🪟 **Notas flotantes y Ajustes**: las notas flotantes siguen los cambios de idioma y mueven los controles desbordados a un menú Más; cada pestaña de Ajustes añade título y descripción, y cerrar Ajustes desde la bandeja devuelve el foco al editor.

**Seguridad**

- 🖼️ **Imágenes y copias portátiles**: las imágenes adjuntas usan un esquema canónico en desarrollo y en la versión empaquetada, las rutas antiguas migran al iniciar con copia de seguridad y las copias JSON incluyen la imagen de fondo.

**Mantenimiento**

- 📦 **Documentación y pruebas**: una suite de extremo a extremo de escritorio cubre imágenes, copias, teclas de bloqueo y pestañas, los nombres de emoji se localizan en seis idiomas y el brillo y movimiento de la pantalla de bloqueo son más suaves.

### ℹ️ Antes de instalar

- **Windows:** esta versión no está firmada. Si SmartScreen avisa, elige **Más información › Ejecutar de todas formas**. Con Smart App Control activado, Windows bloquea programas sin firmar; consulta la [política de firma de código](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verifica el SHA256 de abajo.

</details>

---

### ℹ️ Before you install

- **Windows:** this release is not code-signed yet. If SmartScreen warns, choose **More info › Run anyway**. With Smart App Control on, Windows blocks unsigned programs; see the [code signing policy](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verify the SHA256.

---

### 📦 Downloads & Packages

> ⬇️ **Direct download:** click a file name to download it now.

| File | Description | Platform |
| :--- | :--- | :--- |
| **[`CyberNotes_Setup_{{RAW_VERSION}}.exe`](https://github.com/CyberGems/CyberNotes/releases/download/{{VERSION}}/CyberNotes_Setup_{{RAW_VERSION}}.exe)** | 🚀 **Recommended Installer** (NSIS Setup) | Windows 10 / 11 (x64) |
| **[`CyberNotes_Portable_{{RAW_VERSION}}.exe`](https://github.com/CyberGems/CyberNotes/releases/download/{{VERSION}}/CyberNotes_Portable_{{RAW_VERSION}}.exe)** | Portable build (zero-install) | Windows 10 / 11 (x64) |

---

### 🔐 VirusTotal and SHA256

> 🇺🇸 🛡️ The report opens on VirusTotal and does not download anything. One or two antivirus providers may flag a safe file while the rest clear it; that is usually a false alarm. The software is threat-free and the [source code is public](https://github.com/CyberGems/CyberNotes). Compare the SHA-256 below with your download.
> 🇪🇸 🛡️ El informe se abre en VirusTotal y no descarga nada. A veces uno o dos proveedores de antivirus marcan un archivo seguro mientras los demás lo dan por limpio; suele ser una falsa alarma. El software está libre de amenazas y el [código es público](https://github.com/CyberGems/CyberNotes). Compara el SHA-256 de abajo con tu descarga.

**Installer**: [View VirusTotal report](https://www.virustotal.com/gui/file/{{INSTALLER_HASH}})

```text
{{INSTALLER_HASH}}
```

**Portable**: [View VirusTotal report](https://www.virustotal.com/gui/file/{{PORTABLE_HASH}})

```text
{{PORTABLE_HASH}}
```

Checksums are also in [SHA256SUMS.txt](https://github.com/CyberGems/CyberNotes/releases/download/{{VERSION}}/SHA256SUMS.txt).

---

📜 **Changelog:** [CHANGELOG.md](https://github.com/CyberGems/CyberNotes/blob/main/CHANGELOG.md).

*Crafted with precision by [CyberGems](https://cybergems.org) · 🇺🇸 Support the project: [Donate](https://cybergems.org/donate) · 🇪🇸 Apoya el proyecto: [Donar](https://cybergems.org/donate)*
