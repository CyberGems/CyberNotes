<p align="center">
  <a href="./README.md">English</a> · Español
</p>

<p align="center">
  <a href="https://cybergems.org/es/apps/cybernotes/">
    <img src="https://cybergems.org/banners/es/cybernotes.png" alt="Notas privadas y flexibles" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/CyberGems/CyberNotes/releases/latest"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2FCyberGems%2FCyberNotes%2Fmain%2Fpackage.json&query=%24.version&prefix=%20Descargar%20v&suffix=%20&style=for-the-badge&label=&labelColor=0891B2&color=0891B2" alt="Descargar la última versión" /><img src="https://img.shields.io/badge/Windows_10%2F11_(64--bit)-2563EB?style=for-the-badge" alt="Windows 10/11 (64 bits)" /></a>
  &nbsp;<a href="https://github.com/CyberGems/CyberNotes/releases"><img src="https://img.shields.io/badge/Todas_las_versiones-30363D?style=for-the-badge&logo=github&logoColor=white" alt="Todas las versiones" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Licencia-GPL--3.0-1F2428.svg?style=flat-square&color=334155" alt="Licencia" />&nbsp;
  <img src="https://img.shields.io/badge/Plataforma-Windows_10%2F11-1F2428.svg?style=flat-square&color=334155" alt="Plataforma" />&nbsp;
  <img src="https://img.shields.io/badge/Electron-42-1F2428.svg?style=flat-square&logo=electron&logoColor=white&color=334155" alt="Electron" />&nbsp;
  <a href="https://github.com/CyberGems/CyberNotes/wiki/Home-es"><img src="https://img.shields.io/badge/Wiki-Documentaci%C3%B3n-1F2428?style=flat-square&logo=gitbook&logoColor=white&color=334155" alt="Wiki" /></a>&nbsp;
  <a href="https://github.com/CyberGems/CyberNotes/blob/main/CHANGELOG.md"><img src="https://img.shields.io/badge/Notas_de_la_versi%C3%B3n-475569?style=flat-square" alt="Notas de la versión" /></a>
</p>

---

<div align="center">

### Guarda notas privadas con formato enriquecido en tu PC. Usa carpetas, pestañas y notas flotantes.

</div>

<p align="center">
  <a href="https://cybergems.org/es/apps/cybernotes/">
    <img src="https://cybergems.org/featured/cybernotes-es.webp" alt="Vista destacada de CyberNotes en escritorio" width="840" />
  </a>
</p>

---

## 📑 Tabla de contenidos

- [👋 Introducción](#-introducción)
- [🖼️ Capturas](#️-capturas)
- [🔒 ¿Por qué CyberNotes?](#-por-qué-cybernotes)
- [✨ Funciones principales](#-funciones-principales)
- [⬇️ Instalación](#️-instalación)
- [🧭 Cómo usar la app](#-cómo-usar-la-app)
- [🛠️ Stack tecnológico y arquitectura](#️-stack-tecnológico-y-arquitectura)
- [⌨️ Atajos de teclado](#️-atajos-de-teclado)
- [⭐ Dale una estrella a CyberNotes](#-dale-una-estrella-a-cybernotes)
- [❤️ Donar](#️-donar)
- [📄 Licencia](#-licencia)
- [❓ Preguntas frecuentes](#-preguntas-frecuentes)
- [🔗 Ver también](#-ver-también)

<details>
<summary><strong>🔗 Enlaces relacionados (fuera de este README)</strong></summary>

- 🌐 [CyberNotes en la web](https://cybergems.org/es/apps/cybernotes/) — resumen, descarga y guía de SmartScreen
- 📚 [Documentación y FAQ — Wiki](https://github.com/CyberGems/CyberNotes/wiki/Home-es) — solución de problemas y guías detalladas
- 💾 [Lanzamientos](https://github.com/CyberGems/CyberNotes/releases) — instaladores, versiones portátiles y changelog
- 🟣 [Suite CyberGems](https://github.com/CyberGems) — todas las apps de código abierto

</details>

---

## 👋 Introducción

La mayoría de las apps de notas piden una cuenta, una suscripción o tus datos en sus servidores. CyberNotes lo guarda todo en tu PC: un editor TipTap con atajos de markdown, imágenes y bloques de código; carpetas con iconos y colores; pestañas y notas flotantes para lo que necesitas a mano; búsqueda instantánea y guardado automático. Una contraseña maestra opcional bloquea la app cuando te alejas, y el cifrado integral opcional (SQLCipher) puede proteger la base de datos, las imágenes y las nuevas copias en reposo. Las copias automáticas en la carpeta que elijas mantienen a salvo cada nota e imagen. Construido con **Electron + React + TypeScript**.

*Gratuito y de código abierto (GPL-3.0-only): sin anuncios, sin rastreo, sin telemetría y sin SDK de analítica. Solo disfrútalo.*


- **Privacidad:** consulta [PRIVACY.es.md](PRIVACY.es.md). CyberNotes no envía tus datos por su cuenta. Las únicas conexiones automáticas están listadas ahí y ninguna contiene datos personales.

> 🌐 La interfaz admite varios idiomas. Consulta [Idiomas y localización](https://github.com/CyberGems/CyberNotes/wiki/Languages-and-Localization-es) para ver la lista actual y cómo cambiarlos.

---

## 🖼️ Capturas

<p align="center">
  <img src="./docs/screenshots/main-es.png" alt="Ventana principal de CyberNotes con seis carpetas de colores, lista de notas poblada, tres pestañas abiertas, barra de formato y nota de plan de lanzamiento" />
</p>
<p align="center"><em>Espacio de tres columnas con carpetas de colores, favoritas, barra de formato enriquecido y nota de bienvenida abierta.</em></p>

<p align="center">
  <img src="./docs/screenshots/floating-note-es.png" alt="Cuatro notas flotantes de CyberNotes en cian neón, amarillo cyber, púrpura medianoche y verde matrix sobre un fondo de escritorio" />
</p>
<p align="center"><em>Las notas flotantes siempre visibles en colores personalizables mantienen listas, atajos, fragmentos de código y citas a la vista sobre cualquier ventana.</em></p>

Consulta la galería completa de capturas en [cybergems.org](https://cybergems.org/es/apps/cybernotes#capturas).

---

## 🔒 ¿Por qué CyberNotes?

Muchos editores son cloud-first o demasiado básicos para ser útiles. CyberNotes te da **lo mejor de ambos mundos**: edición enriquecida, organización potente y seguridad de hierro, todo 100 % sin conexión.

| Necesidad | Solución |
|---|---|
| Mantener las notas privadas | SQLite solo local: sin nube, sin cuentas, sin rastreo |
| No pierdas tus notas | Copias automáticas cada 6, 12 o 24 horas o semanales, en la carpeta que elijas |
| Edición enriquecida sin bloat | Editor TipTap con atajos de markdown, imágenes y bloques de código |
| Mantente organizado | Carpetas con iconos y colores, varias pestañas, notas flotantes, arrastrar y soltar |
| Proteger notas sensibles | Cifrado integral opcional, bloqueo automático y escudo de privacidad |
| Trabajar eficientemente | Guardado automático, restauración de sesión, atajo global, bandeja del sistema |
| Hazlo tuyo | 3 temas, 10 colores de acento, fondos personalizados, efectos de cristal, escalado de la interfaz |

---

## ✨ Funciones principales

### ✍️ Edición de texto enriquecido
- **Editor TipTap**: negrita, cursiva, subrayado, tachado, encabezados (H1–H3), listas con viñetas y numeradas, bloques de código, citas, reglas horizontales y resaltado de texto
- **Tamaños de fuente al estilo Word**: desplegable de tamaño y burbuja flotante en el editor, ciclado con un toque en las notas flotantes
- **Enlaces e imágenes**: detección automática de enlaces, inserción de imágenes con controles de tamaño y alineación, vistas previas en miniatura locales
- **Atajos de Markdown**: escribe `##`, `>`, `-`, `` ``` `` para formatear al instante
- **Herramientas de documento**: contador de líneas y columnas, recuento de palabras y caracteres, tiempo de lectura, minimapa, números de línea e indicadores de continuación
- **Mapa de caracteres y emojis**: busca símbolos Unicode y emojis 18.0 por categoría; inserta uno o reúne varios a la vez
- **Estado de guardado**: estados de guardado, guardando, pendiente y error con hora en el editor y las notas flotantes
- **Opciones de guardado**: guardado automático al escribir, guardado manual con protección de borrador y confirmación al cerrar o navegar
- **Historial de versiones**: las instantáneas locales se guardan automáticamente mientras editas (como máximo una cada 5 minutos, hasta 50 por nota), con vista previa y restauración en un clic desde la barra de herramientas o con `Alt+R`

### 📁 Organización
- **Carpetas**: nombres personalizados, 20 opciones de icono y 20 colores en el selector (un color ya usado por otra carpeta no se ofrece)
- **Notas flotantes**: separa las notas como widgets adhesivos siempre visibles; las acciones desbordadas de la barra se mueven a un menú Más
- **Interfaz de varias pestañas**: trabaja con varias notas a la vez
- **Espacio compacto**: contrae la barra lateral o la columna de números de línea para dar más espacio a la edición
- **Favoritos y anclaje**: fija notas importantes para acceso rápido
- **Arrastrar y soltar**: mueve notas entre carpetas sin esfuerzo
- **Búsqueda instantánea**: búsqueda de texto completo en títulos, vistas previas y contenido
- **Notas recientes**: registra las notas editadas, abiertas y creadas con historial
- **Espacio de bienvenida**: saludo según la hora, estadísticas de notas y atajos de teclado cuando no hay ninguna nota abierta
- **Restauración de sesión**: recuerda las pestañas abiertas, la nota activa y las notas flotantes entre sesiones

### 🔐 Seguridad
- **Contraseña maestra o PIN**. El bloqueo de pantalla básico deja los datos sin cifrar.
- **Cifrado integral opcional**. En Ajustes → Seguridad, guarda una contraseña de al menos 12 caracteres (hasta 72 bytes en UTF-8). Escríbela como contraseña actual, elige Activar cifrado y guarda el nuevo código de recuperación por separado. El PIN no permite activar el cifrado. También puedes elegir el cifrado en la configuración inicial o desde el aviso de seguridad que se muestra a los perfiles existentes.
- **Recuperación**. Si pierdes ambas credenciales, perderás el acceso. Restablecer la contraseña sustituye el código. Para volver a guardar los datos sin cifrar, introduce tu contraseña y desactiva el cifrado. El bloqueo sigue activo. Genera después otro código de recuperación.
- **Alcance**. SQLCipher protege la base de datos, incluidos borradores y revisiones. Los adjuntos y las nuevas copias usan AES-256-GCM. Quedan fuera las copias anteriores, los documentos exportados por separado, el portapapeles y el contenido visible con la sesión abierta. Conserva una copia verificada y espacio libre para una segunda copia durante la conversión.
- **Cómo funciona**. Una clave maestra aleatoria de 256 bits cifra la base de datos con SQLCipher (OpenSSL, 256 000 iteraciones de KDF) y se envuelve con Argon2id (64 MiB, 3 pasadas) en dos ranuras independientes: tu contraseña y un código de recuperación. Ninguna credencial se guarda, y la contraseña no se puede recuperar desde el archivo de claves, porque este solo contiene las dos copias envueltas. La misma clave deriva con HKDF-SHA-256 las claves AES-256-GCM de los adjuntos y las nuevas copias. El cifrado requiere contraseña, así que no está disponible mientras el método de desbloqueo es un PIN.
- **Qué se cifra**. La base de datos `cybernotes.db` (notas, carpetas, borradores e historial de revisiones, ajustes, registro de accesos y estadísticas), cada archivo de `images\` y cada copia `.cnbak` nueva creada con el cifrado activado. Activar o desactivar el cifrado vuelve a cifrar todo el perfil en su lugar y verifica cada imagen, de modo que una conversión fallida deja intacto el estado anterior.
- **Qué no se cifra**. Las copias `.json` sin cifrar hechas antes de activar el cifrado, las exportaciones en Markdown y HTML, el portapapeles y todo lo visible en pantalla con la sesión desbloqueada. Las copias programadas mientras la app está bloqueada se omiten en lugar de escribirse sin cifrar.
- **Límites**. El cifrado solo está disponible en Windows en esta compilación. El módulo nativo de SQLCipher se recompila y verifica para la versión de Electron en uso; consulta la sección de desarrollo. Las copias siguen siendo portables: importar una `.cnbak` en otro PC solo necesita la contraseña o el código de recuperación con el que se creó, y el destino la guarda cifrada solo si el cifrado está activado allí antes.
- **Recuperación sin conexión**: código de recuperación de un solo uso con pista y restablecimiento limitado por tasa desde la pantalla de bloqueo
- **Bloqueo automático**: tiempo de inactividad configurable (1 minuto a 24 horas)
- **Escudo de privacidad**: escudo de pantalla cuando la app está oculta o minimizada
- **Gestor de teclas de bloqueo**: apagado automático de Bloq Mayús tras inactividad con cuenta regresiva temática en la barra y aviso cerrable, además de un aviso en pantalla para Bloq Mayús, Bloq Num, Bloq Despl e Insert con ancla por monitor, duración temporal o persistente, pausa al pasar el ratón, cierre con clic y un sonido sintetizado compartido con interruptor maestro

### 🎨 Personalización
- **3 temas visuales**: CyberNotes (oscuro), Gris y Claro
- **10 colores de acento**: en Configuración → Apariencia, elige uno de diez círculos (pasa el cursor para ver su nombre): Cian, Azul, Violeta, Fucsia, Rosa, Rojo, Coral, Ámbar, Verde o Plata. Se aplica al instante a CyberNotes, Gris y Claro; Plata mantiene Gris en monocromo. Las elecciones antiguas Índigo, Naranja y Menta pasan a Violeta, Ámbar y Verde. La selección se guarda al reiniciar.
- **Intensidad de acento**: ajustable del 0 al 100 % en Configuración → Apariencia; suaviza solo el tinte de acento en los tres temas, el 100 % equivale al nivel 85 % de la escala anterior y los swatches del selector previsualizan el tinte activo
- **Fondo personalizado**: define tu propia imagen de fondo
- **Efectos de cristal**: intensidad de desenfoque configurable (0–40 px) y opacidad de superposición (0–95 %)
- **Escalado de la interfaz**: ajusta el tamaño de la interfaz a tu gusto
- **Anchura de pestañas**: normal o ancha, conmutador de minimapa y controles de densidad
- **Nombre de saludo**: personaliza los saludos según la hora
- **Diseños adaptables**: menús que se ajustan a la pantalla, barra superior y pie del editor para ventanas angostas

### 🖥️ Integración con escritorio
- **Bandeja del sistema**: minimizar o cerrar a la bandeja, menú de bandeja personalizado consciente de DPI
- **Atajo global**: mostrar u ocultar con atajo personalizable (predeterminado: `Alt+Shift+N`)
- **Recomendaciones de la suite**: más de CyberGems en Acerca de y en la bandeja (opcional)
- **Inicio automático**: inicia minimizado con Windows
- **Instancia única**: un segundo lanzamiento enfoca la ventana existente
- **Corrector ortográfico**: bilingüe (inglés/español) con sugerencias al hacer clic derecho
- **Menú contextual**: formato, sugerencias del corrector y controles de enlace e imagen
- **Hoja de atajos de teclado**: pulsa `Ctrl+/` para buscar, filtrar y copiar atajos, restablecer los atajos globales personalizados y ver avisos de conflicto

### 🔄 Actualizaciones y datos
- **Actualizaciones automáticas**: comprobación en segundo plano al iniciar y cada 6 h, barra de progreso, descarga automática y reinicio
- **Las comprobaciones manuales siguen siendo manuales**: las comprobaciones bajo demanda solo comprueban; las descargas y los reinicios requieren tu confirmación
- **Idioma de las notas de versión**: las notas de versión se escriben en inglés y español; la interfaz en español muestra las notas en español y el resto de idiomas muestra las notas en inglés
- **Estadísticas de uso**: estadísticas locales opcionales con rachas, restablecimiento y purga
- **Copias automáticas:** activadas por defecto, escriben un archivo autocontenido (JSON o .cnbak cifrado) cada 6, 12 o 24 horas o cada semana, con notas, carpetas e imágenes incrustadas, conservan 1, 3, 5 o 7 copias en la carpeta que elijas, con copia manual y restauración desde Ajustes
- **Exportación**: Markdown, HTML (con estilo) o una copia de seguridad portátil
- **Importación**: admite archivos JSON o .cnbak. Para importar una copia cifrada en otro PC, introduce su contraseña o código de recuperación original. Activa primero el cifrado en el destino si quieres guardar los datos importados cifrados. Las copias cifradas programadas esperan al desbloqueo.
- **Interfaz en seis idiomas**: inglés, español, alemán, francés, italiano y portugués (Brasil) con cambio instantáneo

---

## ⬇️ Instalación

### Instalación (recomendada)

1. Descarga el instalador más reciente o la build portable desde [Releases](https://github.com/CyberGems/CyberNotes/releases/latest)
2. Ejecuta el instalador `CyberNotes_Setup` o el ejecutable portable
3. Inicia CyberNotes. No necesitas ningún otro requisito: **no** necesitas Node.js ni npm

### 🛡️ Windows SmartScreen

Windows puede mostrar un aviso de SmartScreen la primera vez que ejecutas el instalador de CyberNotes: esta es una app de hobby sin firmar, así que Windows aún no ha construido reputación para el archivo. Esto es esperado; el código fuente es público para que puedas inspeccionar exactamente qué hace. Lo mismo puede ocurrir al lanzar la versión portable.

Para continuar:

<details>
<summary><strong>Cómo ejecutar el instalador (paso a paso)</strong></summary>

Windows muestra este aviso para cualquier instalador sin un certificado de firma de código de pago; no significa que el archivo sea inseguro. No hagas clic en "No ejecutar":

1. Ejecuta el instalador `CyberNotes_Setup_{version}.exe`. Windows puede mostrar el diálogo azul "Windows protegió tu PC".

![Aviso de Windows SmartScreen](https://cybergems.org/branding/smartscreen-warning.svg)

2. Haz clic en el pequeño enlace **Más información**. El diálogo expandido muestra tu instalador: `CyberNotes_Setup_{version}.exe`.

![Diálogo de SmartScreen tras Más información](https://cybergems.org/branding/smartscreen-runanyway.svg)

3. Haz clic en **Ejecutar de todos modos**. El instalador arranca con normalidad.

Puedes verificar el archivo de forma independiente: compara su SHA-256 con el archivo `SHA256SUMS.txt` del release de GitHub, escanéalo en VirusTotal o compila desde el código fuente. Más detalles: [guía de SmartScreen en el sitio web](https://cybergems.org/es/download#smartscreen).

</details>

---

## 🧭 Cómo usar la app

CyberNotes aparece desde cualquier parte con `Alt+Shift+N` y las notas se guardan mientras escribes.

1. Pulsa `Alt+Shift+N` o haz clic en **Nueva nota** y empieza a escribir: no hay botón de guardar.
2. Pon una primera línea clara: esa será el título.
3. Organízalo después con carpetas y favoritos, o pulsa `Alt+Shift+F` para mostrar u ocultar tus notas flotantes activas.

`Ctrl+N` crea una nota, `Ctrl+F` enfoca la barra de búsqueda y ambos atajos globales son personalizables.

Consulta [¿Cómo se usa CyberNotes?](https://github.com/CyberGems/CyberNotes/wiki/How-Do-You-Use-es) para ver ejemplos cotidianos y las guías completas de la wiki.

---

## 🛠️ Stack tecnológico y arquitectura


### Requisitos del sistema

| Requisito | Mínimo |
|---|---|
| **Sistema operativo** | Windows 10 de 64 bits o posterior |
| **Arquitectura** | x64 |
| **Procesador** | Doble núcleo a 2 GHz o equivalente |
| **Memoria** | 4 GB |
| **Espacio en disco** | ~200 MB |
| **Entorno de ejecución** | Ninguno (Electron incluye todas las dependencias) |
| **Privilegios** | Usuario estándar |

- **Plataforma:** Windows 10 / 11
- **Framework:** Electron 42 + React 19 + TypeScript
- **Editor:** TipTap (ProseMirror)
- **Almacenamiento:** better-sqlite3 (SQLite con WAL)
- **Seguridad:** bcryptjs para el bloqueo, Argon2id para las credenciales de cifrado, SQLCipher Community (OpenSSL) para la base de datos cifrada, AES-256-GCM para adjuntos y copias, derivación de claves HKDF-SHA-256
- **Animaciones:** Motion (Framer Motion)
- **Pruebas:** tests unitarios con Vitest (`npm test`)

```
CyberNotes/
├── electron/
│   ├── main.ts           Proceso principal de Electron (ventana, bandeja, adhesivos, manejadores IPC)
│   ├── preload.ts        Puente de contexto (exposición segura de la API)
│   ├── updater.ts        Lógica de actualización automática
│   ├── logger.ts         Registro en archivo (userData/logs)
│   ├── tray-tooltip.ts   Texto del tooltip de bandeja y resumen de atajos
│   ├── trayPinTip.ts     Decisiones y geometría de la ventana de anclado a la bandeja
│   ├── github-star.ts    Petición de estrella en GitHub y mensajes de resultado
│   └── OpenTaskbarSettings.cs  Código auxiliar para la herramienta de anclado a la bandeja
├── shared/               Código compartido por main y renderer (sin APIs de Electron/React)
│   ├── notes.ts          Extracción de miniaturas
│   ├── sticky.ts         Paleta e ids de notas flotantes
│   ├── lang.ts           Ayudantes de idioma
│   ├── dataFolder.ts     Rutas del perfil y migración de la carpeta heredada
│   ├── factoryNotes.ts   Notas de ejemplo sembradas por idioma
│   ├── toolbarDefaults.ts Ids de la barra de herramientas actuales y heredados
│   └── backup.ts         Lógica de copia de seguridad automática (más suites *.test.ts)
├── src/
│   ├── components/
│   │   ├── MainApp.tsx         Distribución principal de la aplicación
│   │   ├── TitleBar.tsx        Barra de título personalizada con menú y saludo
│   │   ├── Sidebar.tsx         Navegación de carpetas y notas recientes
│   │   ├── NoteList.tsx        Panel de lista de notas con búsqueda y papelera
│   │   ├── NoteEditor.tsx      Editor TipTap, pestañas y exportación
│   │   ├── StickyNoteApp.tsx   Widget de nota flotante siempre visible
│   │   ├── SettingsModal.tsx   Configuración con copia de seguridad
│   │   ├── LockScreen.tsx      Pantalla de bloqueo por contraseña
│   │   ├── AboutModal.tsx      Diálogo Acerca de y estado de actualizaciones
│   │   ├── UpdaterBanner.tsx   Banner de progreso de actualización automática
│   │   ├── AppLoader.tsx       Cargador de inicio y escudo de privacidad
│   │   ├── OnboardingModal.tsx Bienvenida y configuración inicial
│   │   ├── WelcomeGreeting.tsx Saludo según la hora con fecha
│   │   ├── WelcomeNameModal.tsx Configuración inicial del nombre
│   │   ├── FolderIcon.tsx      Iconos y colores de carpetas
│   │   ├── CharacterMapModal.tsx Mapa de símbolos Unicode con búsqueda
│   │   ├── EmojiPickerModal.tsx  Selector de emoji con inserción por lotes
│   │   ├── VersionHistoryModal.tsx Instantáneas locales con vista previa y restauración
│   │   ├── SettingsSearch.tsx  Búsqueda en Ajustes y navegación de resultados
│   │   ├── EditorEdgeToggle.tsx Botón para plegar el margen de números de línea
│   │   ├── TrayPinAnimation.tsx Animación del aviso usada por la ventana de anclado a la bandeja
│   │   ├── TitleBarUpdateButton.tsx Indicador de actualización en la barra de título
│   │   ├── ConfirmDialog.tsx   Diálogos de confirmación/alerta reutilizables
│   │   ├── ModalActions.tsx    Movimiento y ayudantes compartidos de ventanas
│   │   ├── Tooltip.tsx         Tooltips personalizados
│   │   ├── ErrorBoundary.tsx   Respaldo ante fallos de renderizado
│   │   └── GlobalErrorToast.tsx Aviso global de errores
│   ├── hooks/
│   │   └── useInputContextMenu.tsx Menús contextuales nativos en campos de entrada
│   ├── utils/
│   │   ├── notes.ts      Ayudantes de metadatos, vista previa y miniaturas de notas
│   │   ├── folderPalette.ts Paleta compartida de 20 colores para carpetas
│   │   └── audio.ts      Sonidos sintetizados de Bloc Mayús
│   ├── types/             Interfaces TypeScript y tipos del puente de API
│   ├── trayPinTip.tsx    Entrada de la ventana emergente de anclado a la bandeja
│   ├── themes.ts          Definiciones de temas
│   ├── fonts.ts           Fuentes del editor
│   ├── languages.ts       Registro de idiomas y ensamblador del catálogo
│   └── locales/           Un catálogo por idioma (en, es, de, fr, it, pt)
├── public/
│   ├── tray-menu.html/.js/.css  Ventana de menú de bandeja personalizada
│   ├── tray-pin-preload.js  Puente preload de la ventana de anclado a la bandeja
│   └── fonts/            Fuentes autoalojadas (totalmente sin conexión)
└── package.json
```

### Compilar desde el código fuente (desarrolladores)

Solo necesario si quieres modificar CyberNotes o compilarlo tú mismo; los usuarios normales pueden omitir esta sección.

#### Requisitos previos

- [Node.js](https://nodejs.org/) con soporte Zstandard, Python, Visual Studio Build Tools con C++ y Windows SDK en Windows x64
- Ejecuta `npm run sqlcipher:build` para compilar y verificar el segundo módulo nativo. Los scripts de desarrollo y empaquetado lo ejecutan automáticamente. La primera compilación requiere acceso a npm, conda-forge y las cabeceras de Electron. Las licencias se incluyen en `resources/sqlcipher`.
- El proceso principal carga siempre el módulo `better-sqlite3` sin cifrar para los perfiles sin cifrar y el módulo SQLCipher para los perfiles cifrados. La compilación de SQLCipher es solo para Windows x64 y la verifica `scripts/check-sqlcipher.cjs` contra la versión de Electron en uso.
- npm (el repositorio incluye `package-lock.json`; usa `npm ci` para instalaciones reproducibles)

#### Desarrollo

```bash
git clone https://github.com/CyberGems/CyberNotes.git
cd CyberNotes
npm install
npm run dev
```

Variables de entorno solo para desarrollo: `VITE_DEV_SERVER_URL` sustituye la URL del renderer que carga el proceso principal de Electron, y `DISABLE_HMR=true` desactiva la recarga en caliente de Vite. La app empaquetada acepta además `--hidden` (arrancar sin mostrar la ventana, lo usa "Iniciar con Windows") y `--debug` (habilitar DevTools en una compilación de producción; solo diagnóstico).

#### Compilación para producción

```bash
npm run build:electron
```

#### Scripts disponibles

| Comando | Descripción |
|---------|-------------|
| `npm run dev` | Inicia el servidor de desarrollo de Vite con recarga en vivo |
| `npm run build` | Compila TypeScript y construye el paquete de producción |
| `npm run build:electron` | Build completo: TypeScript → Vite → instalador electron-builder |
| `npm run preview` | Vista previa local del build de producción |
| `npm run typecheck` | Comprobación de tipos de TypeScript sin emitir archivos (`npm run lint` es un alias) |
| `npm test` | Ejecuta los tests unitarios con Vitest |
| `npm run test:coverage` | Ejecuta los tests unitarios y escribe el informe de cobertura en `coverage/` |
| `npm run test:e2e` | Construye y lanza la suite de extremo a extremo de escritorio |
| `npm run test:keyboard` | Construye y ejecuta el flujo de extremo a extremo de teclado |
| `npm run lint:hooks` | Ejecuta las reglas de hooks de React sobre `src` y `electron` |
| `npm run lint:compiler` | Informa de los hallazgos de React Compiler sin bloquear el build |
| `npm run lint:compiler:check` | Falla cuando los hallazgos de React Compiler superan la línea base |
| `npm run i18n:check` | Verifica cada catálogo: claves ausentes, huérfanas o sin traducir (`--list-unread` lista claves que ningún código lee) |
| `npm run shots` | Captura las capturas con Playwright (`--out`, `--langs`, `--themes`) |
| `npm run demo` | Graba el vídeo y el GIF de demostración (`--out`, `--lang`, `--theme`, `--fps`, `--width`) |
| `npm run test:menu` | Ejecuta la prueba aislada del menú Más de la barra de título |
| `npm run installer-graphics` | Regenera el arte lateral del instalador NSIS |
| `npm run postinstall` | Reconstruye las dependencias nativas de Electron (se ejecuta al instalar) |

#### Distribución

Los artefactos quedan en `release/`:

| Artefacto | Descripción |
|---|---|
| `CyberNotes_Setup_{version}.exe` | Instalador NSIS (asistente interactivo, directorio de instalación personalizado) |
| `CyberNotes_Portable_{version}.exe` | Build portable (sin instalación) |

### 🌍 Ayuda a traducir

¿Encontraste una redacción mejor o un error en una traducción? Abre un pull request contra el catálogo de un idioma en este repositorio. Cambia solo el valor traducido, usa un pull request por idioma y ejecuta la verificación de localización antes de enviarlo. Consulta la [guía de traducciones](https://cybergems.org/es/translations/) o la [ruta del catálogo y el comando](https://github.com/CyberGems/CyberNotes/wiki/Languages-and-Localization-es).

Las traducciones al alemán, francés, italiano y portugués son comunitarias y aún no tienen revisor nativo registrado; considera su redacción provisional hasta que un hablante la revise.

---

## ⌨️ Atajos de teclado

| Tecla | Acción |
|---|---|
| `Alt+Shift+N` | Alternar visibilidad de la ventana (global, personalizable) |
| `Alt+Shift+F` | Mostrar u ocultar todas las notas flotantes activas (global, personalizable) |
| `Ctrl+N` | Crear una nota nueva |
| `Ctrl+Shift+N` | Crear una carpeta nueva |
| `Ctrl+F` | Enfocar la barra de búsqueda |
| `Alt+N` | Abrir notas recientes |
| `Alt+B` | Bloquear aplicación |
| `Alt+L` | Cambiar vista de diseño |
| `Alt+I` | Colapsar o expandir la barra lateral |
| `Alt+O` | Abrir el menú Más opciones |
| `F1` | Abrir Acerca de |
| `Ctrl+/` | Abrir la hoja de atajos de teclado |
| `Ctrl+,` | Abrir Configuración |
| `Ctrl+S` | Guardar la nota manualmente |
| `Alt+E` | Abrir el selector de emoji |
| `Alt+R` | Abrir el historial de versiones de la nota activa |
| `Alt+P` / `Alt+K` / `Alt+X` / `Alt+W` | Exportar como PDF / Markdown / texto plano / HTML |
| `Mayús+F3` | Alternar entre modo oración, minúsculas, MAYÚSCULAS, Capitalizar y alternar mayúsculas |
| `↑` / `↓` | Navegar por las notas de la lista |
| `Intro` | Abrir la nota seleccionada en el editor |
| `Escape` | Devolver el foco a la lista de notas / cerrar la ventana |
| `Alt+F4` | Cerrar la app, incluso si la X de la ventana minimiza a la bandeja |
| `Ctrl+Z` / `Ctrl+Y` | Deshacer / rehacer |
| `Tab` / `Mayús+Tab` | Indentar / quitar sangría |

Para la referencia completa de atajos, incluida la navegación del cursor, los saltos de línea y las teclas de selección de texto, consulta la [wiki de Atajos de teclado](https://github.com/CyberGems/CyberNotes/wiki/Keyboard-Shortcuts-es).

---

## ⭐ Dale una estrella a CyberNotes

¿Te sirve **CyberNotes**? Deja una ⭐ en GitHub para apoyar el desarrollo y ayudar a más personas a encontrarla.

<p align="center">
  <a href="https://github.com/CyberGems/CyberNotes">
    <img src="https://cybergems.org/media/star/cybernotes-star-es.gif" alt="Dale una estrella a CyberNotes en GitHub" width="680" />
  </a>
</p>

---

## ❤️ Donar

**CyberNotes** es 100% gratis y de código abierto. Si te resulta útil, por favor considera [donar](https://cybergems.org/es/donate) o [dar una estrella al repo en GitHub](https://github.com/CyberGems/CyberNotes) para apoyar el desarrollo continuo. [Lee la historia completa](https://cybergems.org/es/about/) del proyecto. ¡Gracias! 🙏

<p align="center">
  <a href="https://github.com/sponsors/CyberGems"><img src="https://img.shields.io/badge/Sponsor-GitHub-EA4AAA?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="Patrocinar CyberGems en GitHub" /></a>
</p>

<p align="center">
  <a href="https://www.paypal.com/donate/?hosted_button_id=M4PY3UPJA5Y6Q"><img src="https://img.shields.io/badge/Donar-PayPal-0070BA?style=for-the-badge&logo=paypal" alt="Donar con PayPal" /></a>
</p>

<p align="center">
  <a href="https://ko-fi.com/cybergems"><img src="https://img.shields.io/badge/Apóyame_en_Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white" alt="Apóyame en Ko-fi" /></a>
</p>

<p align="center">
  <a href="https://buymeacoffee.com/cybergems"><img src="https://img.shields.io/badge/Invítame_a_un_café-FFDD00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black" alt="Invítame a un café" /></a>
</p>

<div align="center">

<details>
<summary><b>Donaciones cripto (BTC, ETH, USDT, LTC, DOGE): haz clic para ver las direcciones</b></summary>

| Activo | Dirección | QR |
|---|---|---|
| **<img src="assets/donate/btc.svg" width="18" height="18" alt="" />&nbsp;&nbsp;BTC** | <pre><code>bc1q5mxzz05nmvsheqzx7970euswta3fksxzcfzag4</code></pre> | <img src="assets/donate/qr-btc.png" width="90" height="90" alt="QR de BTC" /> |
| **<img src="assets/donate/eth.svg" width="18" height="18" alt="" />&nbsp;&nbsp;ETH** | <pre><code>0x79b703Ec0f77493679Fcd280aF3b983E20c580B8</code></pre> | <img src="assets/donate/qr-eth.png" width="90" height="90" alt="QR de ETH" /> |
| **<img src="assets/donate/usdt.svg" width="18" height="18" alt="" />&nbsp;&nbsp;USDT (ERC20 / BEP20)** | <pre><code>0x79b703Ec0f77493679Fcd280aF3b983E20c580B8</code></pre> | <img src="assets/donate/qr-eth.png" width="90" height="90" alt="QR de USDT" /> |
| **<img src="assets/donate/usdt.svg" width="18" height="18" alt="" />&nbsp;&nbsp;USDT (TRC20)** | <pre><code>TSVbSk1HSyZ1NprCnAYiw56ECwXgH887mD</code></pre> | <img src="assets/donate/qr-usdt-tron.png" width="90" height="90" alt="QR de USDT TRC20" /> |
| **<img src="assets/donate/ltc.svg" width="18" height="18" alt="" />&nbsp;&nbsp;LTC** | <pre><code>LWGnEHgcFCE2BRkzLnsdPDD8Y8ZeDK577X</code></pre> | <img src="assets/donate/qr-ltc.png" width="90" height="90" alt="QR de LTC" /> |
| **<img src="assets/donate/doge.svg" width="18" height="18" alt="" />&nbsp;&nbsp;DOGE** | <pre><code>DRJ8XKP6PiSZ2amMWDeBawkfD2Sy2WTBsy</code></pre> | <img src="assets/donate/qr-doge.png" width="90" height="90" alt="QR de DOGE" /> |

> ⚠️ Envía solo el activo seleccionado en la red indicada. Usar la red incorrecta provocará la pérdida permanente de fondos.

</details>

</div>

---

## 📄 Licencia

CyberNotes se distribuye bajo los términos de la Licencia Pública General GNU v3.0. Consulta [LICENSE](LICENSE) para el texto completo de la licencia.

Este proyecto usa asistentes de programación con IA. Consulta la [declaración de uso de IA](AI-DISCLOSURE.es.md).

Copyright (C) 2026 CyberGems

---

## ❓ Preguntas frecuentes

Para preguntas frecuentes, guías de solución de problemas e instrucciones detalladas de configuración, visita las [Preguntas frecuentes](https://github.com/CyberGems/CyberNotes/wiki/FAQ-es) o la [documentación en línea](https://cybergems.org/es/docs/cybernotes/FAQ).

> Fuente de verdad de la documentación: la [wiki de GitHub](https://github.com/CyberGems/CyberNotes/wiki/Home-es) es la canónica (editada desde el checkout `CyberNotes.wiki`). El sitio web la refleja.

---

<div align="center" style="background:#0D0F17; border:1px solid rgba(0,255,255,0.12); border-radius:12px; padding:28px 20px; margin-top:32px;">

### ¡Gracias por usar CyberNotes! 🎉

Creado por [**CyberGems**](https://cybergems.org/es/)

</div>
<p align="center">
  <a href="https://www.reddit.com/submit?url=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcybernotes%2F&title=CyberNotes%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows"><img src="https://img.shields.io/badge/Compartir_en_Reddit-FF4500?style=for-the-badge&logo=reddit&logoColor=white" alt="Compartir en Reddit" /></a>
  &nbsp;<a href="https://twitter.com/intent/tweet?text=CyberNotes%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows&url=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcybernotes%2F"><img src="https://img.shields.io/badge/Compartir_en_X-1DA1F2?style=for-the-badge&logo=x&logoColor=white" alt="Compartir en X" /></a>
  &nbsp;<a href="https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcybernotes%2F"><img src="https://img.shields.io/badge/Compartir_en_Facebook-1877F2?style=for-the-badge&logo=facebook&logoColor=white" alt="Compartir en Facebook" /></a>
  &nbsp;<a href="mailto:?subject=CyberNotes%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows&body=CyberNotes%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows%20https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcybernotes%2F"><img src="https://img.shields.io/badge/Compartir_por_Email-EA4335?style=for-the-badge&logo=gmail&logoColor=white" alt="Compartir por correo" /></a>
  &nbsp;<a href="https://t.me/share/url?url=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcybernotes%2F&text=CyberNotes%3A%20herramienta%20de%20escritorio%20gratuita%20y%20de%20c%C3%B3digo%20abierto%20para%20Windows"><img src="https://img.shields.io/badge/Compartir_en_Telegram-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Compartir en Telegram" /></a>
  &nbsp;<a href="https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fcybergems.org%2Fes%2Fapps%2Fcybernotes%2F"><img src="https://img.shields.io/badge/Compartir_en_LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="Compartir en LinkedIn" /></a>
</p>

---

## 🔗 Ver también

Más aplicaciones gratuitas, de código abierto y con la privacidad primero de [**CyberGems**](https://github.com/CyberGems):

| App | Descripción |
|:---:|---|
| 🕐&nbsp;[**CyberClock**](https://github.com/CyberGems/CyberClock#readme) | Reloj de escritorio con analógico y digital, calendario, temporizador, cronómetro y módulo de relajación. |
| 📢&nbsp;[**CyberFeeds**](https://github.com/CyberGems/CyberFeeds#readme) | Lector RSS y Atom de alto rendimiento y local-first, creado para la velocidad, la privacidad y la lectura limpia. |
| 🚀&nbsp;[**CyberLauncher**](https://github.com/CyberGems/CyberLauncher#readme) | Lanzador de aplicaciones de Windows con esquinas calientes, programador, monitor de sistema y terminal integrada. |
| 💻&nbsp;[**CyberManager**](https://github.com/CyberGems/CyberManager#readme) | Gestor de tareas ligero y de alto rendimiento, virtualizado y nativo de NT, una potente alternativa al Administrador de Tareas. |
| ⚡&nbsp;[**CyberPaste**](https://github.com/CyberGems/CyberPaste#readme) | Gestor de portapapeles con la privacidad primero para texto, código, imágenes, HTML y archivos. |
| 📸&nbsp;[**CyberSnap**](https://github.com/CyberGems/CyberSnap#readme) | Suite de captura y anotación de pantalla con herramientas vectoriales, OCR de alta velocidad, grabación de pantalla y selector de color. |
| ⭐&nbsp;[**CyberTray**](https://github.com/CyberGems/CyberTray#readme) | Lanzador de bandeja de alto rendimiento con hotspots, monitoreo de sistema, gestor de procesos y una estantería con búsqueda de apps, archivos y enlaces. |
| 💫&nbsp;[**CyberViewer**](https://github.com/CyberGems/CyberViewer#readme) | Visor y editor de imágenes completo diseñado para usuarios casuales y avanzados. |
| 🛡️&nbsp;[**CyberWall**](https://github.com/CyberGems/CyberWall#readme) | Cortafuegos de Windows fácil de usar con reglas por aplicación en tiempo real gracias al motor kernel WFP. |

➡️ **[Todas las aplicaciones en cybergems.org](https://cybergems.org/es/)**
