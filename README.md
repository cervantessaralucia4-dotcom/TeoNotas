<div align="center">

<img src="assets/icon-192.png" alt="TeoNotas Web Logo" width="88" height="88" />

# TeoNotas 2.0 — Web & PWA

**Tu cuaderno digital sereno, privado y 100 % offline para tomar apuntes en reuniones, discursos, asambleas y estudio bíblico personal.**

`v2.0.0` · **Web App & PWA Instalable** · **IndexedDB Local** · **Reconocimiento de Citas Bíblicas** · **Exportación PDF y Excel** · **© 2026 Sara Cervantes**

</div>

---

## ¿Qué es TeoNotas?

**TeoNotas** es una **Aplicación Web Progresiva (PWA)** ligera construida con HTML5, CSS3 modular y JavaScript nativo (**cero frameworks y cero dependencias externas**). Funciona directamente desde el navegador en computadora, tablet, **iPhone/iPad (Safari)** y **Android**, guardando toda tu información de forma privada en tu propio dispositivo y permitiendo trabajar **sin conexión a Internet**.

> [!NOTE]
> **Versión Web pura:** este repositorio mantiene la edición **Web / PWA** (lista para hosting HTTPS como **Vercel**). La edición nativa instalable para Android (`.apk` / `.aab` con Capacitor y SQLite) se encuentra en el repositorio hermano `TeoNotas-2.0`.

---

## Características principales

| Característica | Qué incluye |
| :--- | :--- |
| **Inicio inteligente** | Saludo dinámico según la hora del dispositivo, fecha en español, estado real de la base de datos local (`IndexedDB`), accesos rápidos, buscador global y estadísticas en vivo. |
| **Editor en 4 secciones** | **1) Encabezado** (título, tipo de reunión, orador, fecha, ubicación, texto bíblico principal) · **2) Desarrollo** con barra de formato (negrita, cursiva, subrayado, listas, deshacer/rehacer) · **3) Resumen** · **4) Aplicación personal**, con **autoguardado continuo**. |
| **Citas bíblicas automáticas** | Detecta y valida al escribir citas de los **66 libros** en español (`Mateo 5:3`, `Salmos 23`, `1 Corintios 13:4-7`, `Mt. 5:3`), resaltándolas para consultarlas con un toque y rechazando capítulos o versículos inexistentes (ej. `Mateo 50:3`). |
| **Consulta bíblica (TNM 2019)** | Buscador directo por cita o selector por libro y capítulo enlazado a la fuente oficial **jw.org** (*Traducción del Nuevo Mundo, rev. 2019* y *Edición de estudio*), más historial local de consultas. |
| **Mi biblioteca avanzada** | Organiza notas con **carpetas por color**, **categorías personalizables**, **etiquetas**, **favoritas**, vista en tarjetas o filas, filtros combinables y búsqueda insensible a mayúsculas y tildes. |
| **Exportación PDF y Excel offline** | Genera documentos **PDF 1.4** y libros **Excel (`.xlsx`)** directamente en tu navegador sin subir tus notas a ningún servidor (una nota, selección múltiple, carpeta, categoría o favoritas). |
| **Migración segura v1 → v2** | Si usabas la versión anterior de `apuntes-reuniones`, tus apuntes guardados en `localStorage` se importan automáticamente a **IndexedDB** (`teonotas_v2_db`) al abrir la app, sin perder ni duplicar datos. |
| **3 temas y diseño adaptable** | Temas **Claro**, **Oscuro** y **Sepia**, tipografías *Inter*, *Merriweather* y *Roboto*, y barra inferior cómoda en teléfonos móviles. |

---

## Cómo usarla en cualquier dispositivo

### 1. En iPhone / iPad (iOS Safari) y Android (PWA)
Al abrir la URL HTTPS donde está desplegada (por ejemplo en **Vercel**):
- **En iPhone / iPad (Safari):** toca el botón **Compartir** → **«Agregar a pantalla de inicio»**.
- **En Android (Chrome / Edge):** toca el menú **⋮** → **«Instalar aplicación»**.

Quedará instalada con su icono en tu pantalla de inicio, abrirá en pantalla completa y guardará tus apuntes localmente para trabajar sin Internet (gracias a `manifest.json`, `sw.js` e `IndexedDB`).

> [!TIP]
> **Copias de seguridad:** desde *Configuración* puedes exportar e importar respaldos en `.json`, y desde *Mi biblioteca* puedes descargar tus apuntes en **PDF** o **Excel (`.xlsx`)**.

### 2. En tu computadora (servidor local sin `npm install`)
Requiere **Node.js** (v18 o superior recomendado), sin instalar paquetes externos:

```bash
cd apuntes-reuniones
npm start
```

Abre `http://127.0.0.1:3000` en tu navegador (en Windows también puedes ejecutar `iniciar.bat` con doble clic).

---

## Cómo comprobar el reconocimiento de citas bíblicas

1. Entra a **Nueva nota**.
2. En **Desarrollo**, escribe por ejemplo: `Mateo 5:3, 1 Corintios 13:4-7 y Mateo 50:3`.
3. Tras unos milisegundos:
   - **`Mateo 5:3`** y **`1 Corintios 13:4-7`** aparecerán resaltadas con fondo suave y subrayado dorado; al tocarlas se abre la consulta oficial **TNM (jw.org)**.
   - **`Mateo 50:3`** permanecerá como texto normal porque Mateo tiene 28 capítulos.
4. En **Texto bíblico principal**, verás el indicador pasar a **`1 cita(s) válida(s)`** y botones interactivos debajo de *Resumen* y *Aplicación personal*.

---

<details>
<summary><strong>Ver estructura técnica del proyecto</strong></summary>

```text
apuntes-reuniones/
├── index.html                  # Aplicación SPA / PWA principal
├── manifest.json               # Manifiesto PWA (iconos, nombre y colores)
├── sw.js                       # Service Worker offline (pre-caché de 48 activos)
├── server.js                   # Servidor HTTP local seguro (127.0.0.1:3000)
├── iniciar.bat                 # Lanzador rápido en Windows
├── package.json                # Módulo ES puro sin dependencias externas
├── assets/                     # Iconos PNG (192x192, 512x512, apple-touch-icon)
├── css/                        # Tokens de temas, base, layout responsive y componentes
└── js/
    ├── app.js                  # Inicialización, migración automática y coordinación
    ├── bible/                  # Catálogo (66 libros), normalizador, parser, validador y TNM
    ├── core/                   # EventBus, repositorios, PlatformBridge Web, sanitización y UIState
    │   └── storage/            # Esquema IndexedDB, IndexedDBDriver, StorageEngine y MigrationService
    ├── editor/                 # Editor enriquecido en 4 secciones y resaltado no destructivo
    ├── export/                 # Generadores offline de PDF 1.4, XLSX y ZIP
    └── ui/                     # Dashboard, biblioteca, lector TNM, tarjetas y modales
```

</details>

---

## Privacidad y seguridad

- **Cero servidores de datos:** tus apuntes, carpetas y favoritos nunca salen de tu dispositivo.
- **Protección de entrada:** sanitización segura de contenido en el editor y cabeceras de seguridad HTTP (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`) en `server.js`.
- **Enlaces externos explícitos:** únicamente se conecta a `jw.org` cuando decides abrir una cita bíblica para leerla.

---

## Autoría, propiedad y licencia

- **Autora y propietaria:** **Sara Cervantes** (`@cervantessaralucia4-dotcom`)
- **Derechos:** **Copyright © 2026 Sara Cervantes. Todos los derechos reservados.**
- El código fuente, diseño y recursos de **TeoNotas** son propiedad exclusiva de su autora y no cuentan con licencia de redistribución ni republicación por terceros sin autorización expresa. Consulta el archivo completo en [LICENSE](LICENSE).
