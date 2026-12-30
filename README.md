# TeoNotas 2.0 (Web / PWA)

**TeoNotas 2.0** es una aplicación web progresiva (**PWA**) diseñada para tomar apuntes organizados durante reuniones, discursos, asambleas y estudio bíblico personal, con funcionamiento **100 % offline**, compatible con navegadores de escritorio, Android y **iPhone / iPad (Safari)**, sin depender de instalación nativa ni servidores externos.

---

## Funcionalidades principales

- **Dashboard de inicio dinámico:** saludo contextual según la hora del dispositivo, fecha en español, estado real del motor local (`IndexedDB`), accesos rápidos, buscador instantáneo, estadísticas reales y notas recientes.
- **Editor estructurado en 4 secciones:**
  1. *Encabezado de la nota* (título, tipo de reunión o estudio, predicador/expositor, fecha, ubicación y texto bíblico principal libre).
  2. *Desarrollo* con barra de formato (negrita, cursiva, subrayado, listas con viñetas, listas numeradas, deshacer/rehacer), preservación de cursor y sanitización segura.
  3. *Resumen*.
  4. *Aplicación personal*.
  Incluye guardado automático continuo con indicador visual (`Guardando...`, `Guardado`, `Cambios pendientes`, `Error al guardar`), duplicación, favoritos y confirmación antes de eliminar o salir.
- **Reconocimiento automático de referencias bíblicas (offline):** detecta y valida citas en español de los **66 libros** (nombres completos, variantes con o sin tilde, ordinales y abreviaturas como `Mateo 5:3`, `Salmos 23`, `1 Corintios 13:4-7`, `Mt. 5:3`, `mateo:5:3`) mediante resaltado visual interactivo sin modificar el texto guardado.
- **Consulta bíblica oficial (TNM rev. 2019):** buscador por cita o selector por libro y capítulo, compatible con *Traducción del Nuevo Mundo (revisión de 2019)* y *Edición de estudio* mediante enlaces oficiales a `jw.org` cuando existe conexión, más historial local de consultas. No almacena ni redistribuye textos bíblicos protegidos.
- **Mi biblioteca y organización avanzada:** carpetas con color, categorías personalizables, etiquetas múltiples, favoritos, tarjetas o filas, búsqueda instantánea insensible a mayúsculas/acentos y filtros combinables.
- **Exportación local a PDF y Excel (`.xlsx`):** genera documentos **PDF 1.4** y libros **Excel `.xlsx`** 100 % offline en el navegador a partir de una nota, selección múltiple, carpeta, categoría o favoritas.
- **Persistencia local e importación automática desde TeoNotas 1.0:** almacena los datos localmente en **IndexedDB** (`teonotas_v2_db`) con esquema relacional y migra de forma automática e idempotente cualquier nota previa guardada en `localStorage` (`teonotas_app_data_v3`, etc.), conservando respaldo intacto. Incluye exportación e importación JSON desde Ajustes.
- **Diseño adaptable y temas:** temas **Claro**, **Oscuro** y **Sepia**, tipografías *Inter*, *Merriweather* y *Roboto*, navegación inferior optimizada para celulares y tabletas.

---

## Stack tecnológico

- **Frontend / PWA:** HTML5, CSS3 modular (`css/tokens.css`, `base.css`, `components.css`, `layout.css`, `views.css`, `print.css`) y JavaScript ES Modules nativo (cero dependencias ni frameworks externos).
- **Service Worker:** `sw.js` pre-cachea toda la interfaz para abrir y trabajar sin Internet.
- **Servidor local:** `server.js` (Node.js nativo, con protección contra *directory traversal* y cabeceras de seguridad).

---

## Estructura del proyecto

```text
apuntes-reuniones/
├── index.html                  # Aplicación SPA / PWA principal
├── manifest.json               # Manifiesto PWA (iconos, nombre y colores)
├── sw.js                       # Service Worker offline
├── server.js                   # Servidor HTTP local (127.0.0.1:3000)
├── iniciar.bat                 # Arranque rápido en Windows
├── package.json                # Configuración ES Module y script start
├── assets/                     # Iconos PNG (192x192, 512x512, apple-touch-icon)
├── css/                        # Tokens de temas, layout responsive y componentes
└── js/
    ├── app.js                  # Arranque, migración y coordinación principal
    ├── bible/                  # Catálogo (66 libros), normalizador, parser, validador y TNM
    ├── core/                   # EventBus, repositorios, plataforma Web, sanitización y UIState
    │   └── storage/            # Esquema IndexedDB, driver, StorageEngine y migración v1->v2
    ├── editor/                 # Editor enriquecido y resaltado no destructivo de citas
    ├── export/                 # Generación local offline de PDF 1.4, XLSX y ZIP
    └── ui/                     # Vistas, biblioteca, consulta bíblica, tarjetas y modales
```

---

## Cómo iniciar en computadora

Requisitos: **Node.js** (v18 o superior recomendado). No requiere `npm install`.

```bash
cd apuntes-reuniones
npm start
```

Luego abre `http://127.0.0.1:3000` en tu navegador (en Windows también puedes hacer doble clic en `iniciar.bat`).

---

## Instalar como PWA en iPhone / iPad (iOS Safari) y Android Web

El repositorio incluye [deploy-pages.yml](.github/workflows/deploy-pages.yml) para publicar automáticamente la versión web estática por HTTPS mediante **GitHub Pages**:

1. En GitHub (`Settings → Pages`), selecciona **Source: GitHub Actions**.
2. Al ejecutarse el flujo, la aplicación quedará publicada en:  
   `https://cervantessaralucia4-dotcom.github.io/TeoNotas/`
3. Ábrela en **Safari** (iPhone / iPad) y toca **Compartir → «Agregar a pantalla de inicio»** (o en Chrome Android **«Instalar aplicación»**).
4. Funcionará como aplicación web independiente y guardará tus notas localmente en tu dispositivo sin necesidad de conexión.
