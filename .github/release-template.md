<p align="center">
  <img src="https://raw.githubusercontent.com/CyberGems/CyberNotes/main/public/icon.png" width="120" alt="CyberNotes">
</p>

## 📰 CyberNotes {{VERSION}}: Release Notes

### 🚀 What's new in this release

<!-- IMPORTANT FOR AGENTS & MAINTAINERS: Always rewrite this entire section and highlights with the ACTUAL release notes for this specific new version before tagging. NEVER leave or copy previous version notes! Use 25-45 words for the summary, lead with user-facing changes, and do not repeat the app name or version. Keep the Spanish mirror inside the details block in sync: translate the summary and rewrite the highlights. -->
<!-- COVERAGE: list every commit since the previous tag before drafting. Give every user-facing change at least one highlight and group related commits into one. Skip internal refactors, CI, tests and dependency bumps with no visible effect; keep small visible fixes such as copy, tooltips, shortcuts, themes, icons, spacing, stability and perceptible performance. Review the draft if 15+ user-facing commits produce fewer than 6 highlights, or 40+ total commits fewer than 8. Patch releases may have 1-3 highlights or a plain maintenance-only note. -->
<!-- changelog-summary:start -->
Adds a searchable keyboard shortcuts sheet with copy, reset and conflict warnings, a Lock keys settings tab with an on-screen toast, new title bar hotkeys, accent-insensitive search, safer password recovery, and portable image storage.
<!-- changelog-summary:end -->

> **New to CyberNotes?** A privacy-focused Windows notes app with rich text, folders, tabs, floating notes, and fully local data.

---

### ✨ Key Features & Highlights

**New features**

- ⌨️ **Searchable shortcuts sheet**: open it with `Ctrl+/`, from More options → Help, About or Settings → General. Filter by group, jump with the arrow keys, press Enter or click to copy a shortcut, copy the whole filtered list, and see global window shortcuts with their Customized badge, default chord and Reset action. Conflicts show a warning in the sheet and are rejected in Settings.
- 🔒 **Lock keys tab and toast**: a dedicated Settings tab gathers Caps Lock auto-unlock, notified keys (Caps Lock, Num Lock, Scroll Lock and Insert), the on-screen toast and the shared sound. The toast remembers an anchor per monitor, pauses on hover, dismisses on click, supports a persistent duration and previews every notified key; INS now routes through the system Insert key and badge toggles are faster.
- 🧭 **More title bar shortcuts**: `Alt+N` opens recent notes, `Alt+B` locks the app, `Alt+L` cycles the layout, `Alt+I` toggles the sidebar and `Alt+O` opens the More menu. They work while the editor has focus, and the recent notes popover is fully keyboard navigable.

**Improvements**

- 🔎 **Smarter search and lists**: note search ignores accents and case, date groups stay in chronological order and refresh at midnight, and search bars show the `Ctrl+F` hint until focused.
- 🧱 **Editor and tabs**: the toolbar fits two compact rows and shows every control by default; tabs gain Move to folder, an optional title scroll on hover, smoother wheel scrolling and a visible unsaved dot.
- 🔐 **Harder lock screen**: the recovery code is single use and rotates on reset, password and recovery attempts are throttled after repeated failures, and the current password is revalidated when changing or removing it.
- ♿ **Keyboard and focus**: dialogs trap focus, every control gets a visible focus ring and accessible name, the tab strip is a real tablist, every editable field opens the app text menu on right click, and focus restore no longer pops tooltips.
- 🎨 **Theme polish**: the startup screen follows the active theme and accent, the light theme keeps tab hover outlines and quote blocks visible, the Gray theme gets a muted red danger color, and reduced motion is respected everywhere.
- 🪟 **Floating notes and settings**: floating note windows follow runtime language changes and move overflowing controls into a More menu; each settings tab gains a title and description, and closing Settings opened from the tray returns focus to the editor.

**Security**

- 🖼️ **Portable images and backups**: attached images use a canonical app scheme in development and packaged builds, legacy paths migrate on startup with a safety copy, and JSON backups now include the background image.

**Maintenance**

- 📦 **Docs and tests**: a Windows desktop end-to-end suite covers images, backups, lock keys and tabs, emoji names are localized in all six languages, and the lock screen glow and motion are softer.

<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>

### 🚀 Novedades de esta versión

Añade una hoja de atajos de teclado con búsqueda, copia, restablecimiento y avisos de conflicto, una pestaña de Teclas de bloqueo con aviso en pantalla, nuevos atajos en la barra de título, búsqueda sin acentos, recuperación de contraseña más segura y almacenamiento portátil de imágenes.

> **¿Nuevo en CyberNotes?** Una app de notas para Windows centrada en la privacidad, con texto enriquecido, carpetas, pestañas, notas flotantes y datos totalmente locales.

---

### ✨ Novedades destacadas

**Funciones nuevas**

- ⌨️ **Hoja de atajos con búsqueda**: ábrela con `Ctrl+/`, desde Más opciones → Ayuda, Acerca de o Ajustes → General. Filtra por grupo, muévete con las flechas, pulsa Enter o haz clic para copiar un atajo, copia toda la lista filtrada y consulta los atajos globales de ventana con su distintivo Personalizado, su atajo predeterminado y la acción Restablecer. Los conflictos muestran un aviso en la hoja y se rechazan en Ajustes.
- 🔒 **Pestaña Teclas de bloqueo y aviso flotante**: una pestaña propia en Ajustes reúne el desbloqueo automático de Bloq Mayús, las teclas notificadas (Bloq Mayús, Bloq Num, Bloq Despl e Insert), el aviso en pantalla y el sonido compartido. El aviso recuerda un ancla por monitor, se pausa al pasar el ratón, se cierra con un clic, admite duración persistente y previsualiza cada tecla notificada; INS se enruta por la tecla Insert del sistema y los distintivos cambian más rápido.
- 🧭 **Más atajos en la barra de título**: `Alt+N` abre notas recientes, `Alt+B` bloquea la app, `Alt+L` cambia el diseño, `Alt+I` alterna la barra lateral y `Alt+O` abre el menú Más. Funcionan aunque el editor tenga el foco, y el panel de notas recientes se maneja por completo con el teclado.

**Mejoras**

- 🔎 **Búsqueda y listas más listas**: la búsqueda de notas ignora acentos y mayúsculas, los grupos de fecha mantienen el orden cronológico y se actualizan a medianoche, y las barras de búsqueda muestran la pista `Ctrl+F` hasta recibir el foco.
- 🧱 **Editor y pestañas**: la barra de herramientas cabe en dos filas compactas y muestra todos los controles por defecto; las pestañas añaden Mover a carpeta, desplazamiento opcional del título al pasar el ratón, rueda más suave y un punto visible de cambios sin guardar.
- 🔐 **Pantalla de bloqueo más dura**: el código de recuperación es de un solo uso y se renueva al restablecer, los intentos de contraseña y recuperación se limitan tras varios fallos y la contraseña actual se revalida al cambiarla o quitarla.
- ♿ **Teclado y foco**: los diálogos atrapan el foco, cada control tiene anillo de foco visible y nombre accesible, las pestañas son un tablist real, todos los campos editables abren el menú de texto de la app con clic derecho y restaurar el foco ya no abre tooltips.
- 🎨 **Retoques de tema**: la pantalla de arranque sigue el tema y el acento activos, el tema claro mantiene visibles los contornos de pestaña y los bloques de cita, el tema Gris estrena un rojo apagado para acciones destructivas y el movimiento reducido se respeta en toda la app.
- 🪟 **Notas flotantes y Ajustes**: las ventanas de notas flotantes siguen los cambios de idioma en tiempo de ejecución y mueven los controles desbordados a un menú Más; cada pestaña de Ajustes añade título y descripción, y cerrar Ajustes abierto desde la bandeja devuelve el foco al editor.

**Seguridad**

- 🖼️ **Imágenes y copias portátiles**: las imágenes adjuntas usan un esquema canónico de la app en desarrollo y en la versión empaquetada, las rutas antiguas se migran al iniciar con una copia de seguridad y las copias JSON incluyen ya la imagen de fondo.

**Mantenimiento**

- 📦 **Documentación y pruebas**: una suite de extremo a extremo de escritorio en Windows cubre imágenes, copias, teclas de bloqueo y pestañas, los nombres de emoji se localizan en los seis idiomas y el brillo y movimiento de la pantalla de bloqueo son más suaves.

### ℹ️ Antes de instalar

- **Windows:** esta versión aún no está firmada digitalmente. SmartScreen puede avisar antes de ejecutarla: **Más información › Ejecutar de todas formas**. Cuando Smart App Control está activado, Windows rechaza programas sin firmar; consulta la [política de firma de código](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verifica la descarga con los checksums SHA256 que aparecen más abajo.

</details>

---

### ℹ️ Before you install

- **Windows:** this release is not code-signed yet. SmartScreen may ask before it runs: **More info › Run anyway**. Where Smart App Control is on, Windows refuses unsigned programs; see the [code signing policy](https://github.com/CyberGems/.github/blob/main/CODE_SIGNING.md). Verify the download with the SHA256 checksums below.

---

### 📦 Downloads & Packages

> ⬇️ **Direct download:** click a file name to download it now. Same files as in **Assets** at the bottom of this page.

| File | Description | Platform |
| :--- | :--- | :--- |
| **[`CyberNotes_Setup_{{RAW_VERSION}}.exe`](https://github.com/CyberGems/CyberNotes/releases/download/{{VERSION}}/CyberNotes_Setup_{{RAW_VERSION}}.exe)** | 🚀 **Recommended Installer** (NSIS wizard, custom install dir, Start Menu + Desktop shortcuts) | Windows 10 / 11 (x64) |
| **[`CyberNotes_Portable_{{RAW_VERSION}}.exe`](https://github.com/CyberGems/CyberNotes/releases/download/{{VERSION}}/CyberNotes_Portable_{{RAW_VERSION}}.exe)** | Portable build (zero-install) | Windows 10 / 11 (x64) |

---

### 🔐 VirusTotal and SHA256

> 🇺🇸 🛡️ The report opens on VirusTotal and does not download anything. Sometimes one or two antivirus providers flag a safe file while the rest clear it; that is usually a false alarm. Our software is threat-free and the [source code is public](https://github.com/CyberGems/CyberNotes), so anyone can check it. Compare the SHA-256 below with your download and use only the links on this page.
> 🇪🇸 🛡️ El informe se abre en VirusTotal y no descarga nada. A veces uno o dos proveedores de antivirus marcan un archivo seguro como amenaza, mientras los demás lo dan por limpio; suele ser una falsa alarma. Nuestro software está libre de amenazas y el [código es público](https://github.com/CyberGems/CyberNotes), cualquiera puede comprobarlo. Compara el SHA-256 de abajo con tu descarga y usa solo los enlaces de esta página.

**Installer**: [View VirusTotal report](https://www.virustotal.com/gui/file/{{INSTALLER_HASH}})

```text
{{INSTALLER_HASH}}
```

**Portable**: [View VirusTotal report](https://www.virustotal.com/gui/file/{{PORTABLE_HASH}})

```text
{{PORTABLE_HASH}}
```

The checksums are also available as a downloadable [SHA256SUMS.txt](https://github.com/CyberGems/CyberNotes/releases/download/{{VERSION}}/SHA256SUMS.txt).

---

📜 **Full changelog:** browse every version in [CHANGELOG.md](https://github.com/CyberGems/CyberNotes/blob/main/CHANGELOG.md).

*Crafted with precision by [CyberGems](https://cybergems.org) · 🇺🇸 Support the project: [Donate](https://cybergems.org/donate) · 🇪🇸 Apoya el proyecto: [Donar](https://cybergems.org/donate)*
