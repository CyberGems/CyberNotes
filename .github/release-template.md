<p align="center">
  <img src="https://raw.githubusercontent.com/CyberGems/CyberNotes/main/public/icon.png" width="120" alt="CyberNotes">
</p>

## 📰 CyberNotes {{VERSION}}: Release Notes

### 🚀 What's new in this release

<!-- IMPORTANT FOR AGENTS & MAINTAINERS: Always rewrite this entire section and highlights with the ACTUAL release notes for this specific new version before tagging. NEVER leave or copy previous version notes! Use 25-45 words for the summary, lead with user-facing changes, and do not repeat the app name or version. Keep the Spanish mirror inside the details block in sync: translate the summary and rewrite the highlights. -->
<!-- COVERAGE: list every commit since the previous tag before drafting. Give every user-facing change at least one highlight and group related commits into one. Skip internal refactors, CI, tests and dependency bumps with no visible effect; keep small visible fixes such as copy, tooltips, shortcuts, themes, icons, spacing, stability and perceptible performance. Review the draft if 15+ user-facing commits produce fewer than 6 highlights, or 40+ total commits fewer than 8. Patch releases may have 1-3 highlights or a plain maintenance-only note. -->
<!-- changelog-summary:start -->
Speaks six languages with instant switching, adds ten persistent accent colors, and trims the emoji picker to base entries with a tone strip. Also brings consistent title bar shortcuts, a working Alt+F4 close, one action per key, and update notifications in Settings.
<!-- changelog-summary:end -->

> **New to CyberNotes?** A privacy-focused Windows notes app with rich text, folders, tabs, floating notes, and fully local data.

---

### ✨ Key Features & Highlights

- 🌍 **Six-language interface**: English, Spanish, German, French, Italian and Portuguese (Brazil), switchable instantly from Settings. German, French, Italian and Portuguese have no native reviewer on record yet.
- 🎨 **Ten accent colors**: Original cyan, Indigo, Pink, Green, Orange, Violet, Blue, Red, Mint and Amber, saved across restarts. Gray stays neutral and keeps your pick for the other themes.
- 😀 **Tidier emoji picker**: skin-tone variants collapse under their base emoji, cutting the browse grid from 3,972 cells to 1,972, with a tone strip under the preview and a toggle back to the flat list.
- ⌨️ **Consistent shortcuts**: the title bar uses single-modifier keys, `Alt+F4` closes the app even when X minimizes to the tray, and `Alt+M` and `Alt+V` now run one action each instead of two.
- 📁 **Folder colors that hold**: the picker and the duplicate check share one palette, so no swatch is offered twice and two folders cannot share a color.
- 🔔 **Update notifications in Settings**: the flow is centralized in the floating notice, and manual downloads and installs stay actionable.
- 🖥️ **Clearer window feedback**: the active note appears in the window title, the tray tooltip shows the global shortcut, and the title bar tooltips list the Windows window gestures.
- 📦 **Release and docs**: `SHA256SUMS.txt` ships with every release, the README screenshots show real content, and `npm run shots` and `npm run demo` regenerate them.

<details>
<summary><b>🇪🇸 Ver notas de la versión en Español</b></summary>

### 🚀 Novedades de esta versión

Habla seis idiomas con cambio instantáneo, añade diez colores de acento persistentes y reduce el selector de emoji a las entradas base con una tira de tonos. También trae atajos coherentes en la barra de título, un cierre real con Alt+F4, una acción por tecla y avisos de actualización en Ajustes.

> **¿Nuevo en CyberNotes?** Una app de notas para Windows centrada en la privacidad, con texto enriquecido, carpetas, pestañas, notas flotantes y datos totalmente locales.

---

### ✨ Novedades destacadas

- 🌍 **Interfaz en seis idiomas**: inglés, español, alemán, francés, italiano y portugués (Brasil), con cambio instantáneo desde Ajustes. El alemán, francés, italiano y portugués aún no tienen un revisor nativo registrado.
- 🎨 **Diez colores de acento**: Original cian, Índigo, Rosa, Verde, Naranja, Violeta, Azul, Rojo, Menta y Ámbar, guardados entre reinicios. El tema Gris se mantiene neutro y conserva tu elección para los demás temas.
- 😀 **Selector de emoji más ordenado**: las variantes de tono de piel se agrupan bajo su emoji base, reduciendo la rejilla de 3.972 celdas a 1.972, con una tira de tonos bajo la vista previa y un interruptor para volver a la lista plana.
- ⌨️ **Atajos coherentes**: la barra de título usa teclas de un solo modificador, `Alt+F4` cierra la app aunque la X minimice a la bandeja, y `Alt+M` y `Alt+V` ejecutan ahora una acción cada uno en lugar de dos.
- 📁 **Colores de carpeta fiables**: el selector y la comprobación de duplicados comparten una sola paleta, así que ninguna muestra se ofrece dos veces y dos carpetas no pueden compartir color.
- 🔔 **Avisos de actualización en Ajustes**: el flujo se centraliza en el aviso flotante y las descargas e instalaciones manuales siguen siendo accionables.
- 🖥️ **Ventana más informativa**: la nota activa aparece en el título de la ventana, el tooltip de la bandeja muestra el atajo global y los tooltips de la barra listan los gestos de ventana de Windows.
- 📦 **Release y documentación**: `SHA256SUMS.txt` acompaña a cada release, las capturas del README muestran contenido real y `npm run shots` y `npm run demo` las regeneran.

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

*Crafted with precision by [CyberGems](https://cybergems.org)*
