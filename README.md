# Fiesta IDEA · Página pública

Sitio de eventos infantiles basado en la propuesta entregada. HTML, CSS y JavaScript modular, sin framework ni compilación. Esta etapa incluye exclusivamente la web pública; la app y su administración no se implementaron.

## Abrir en tu computadora

Requiere Node.js 20 o superior:

```sh
npm install
npm run dev
```

Visita http://localhost:4173. Las páginas deben abrirse desde el servidor, no haciendo doble clic en los HTML, porque utilizan módulos JavaScript.

## Qué incluye

- Inicio con servicios, paquetes y próximos eventos.
- Nosotros, valores y proceso para organizar una celebración.
- Paquetes filtrables y preguntas frecuentes.
- Calendario mensual, filtros por fecha y categoría, detalles de eventos y estado vacío.
- Álbumes de fotos con visor, navegación y filtros.
- Videos con portada y reproducción nativa. Estado de espera cuando todavía no hay videos.
- Noticias, consejos y promociones con lectura en ventana modal.
- Contacto y cotización: validación, paquete preseleccionado, preparación y copia del mensaje, enlace a WhatsApp cuando esté configurado.
- Menú móvil, navegación por teclado, ventanas con Escape y devolución del foco, etiquetas accesibles, movimiento reducido y metadatos por página.

## Personalizar

1. En `assets/js/config.js`, cambia nombre, WhatsApp (código de país y solo dígitos), teléfono, correo, cobertura, dirección, horario e Instagram. `demo: true` muestra la franja de demostración.
2. En `assets/js/data.js`, reemplaza los paquetes, eventos, álbumes y noticias de ejemplo. Las fechas se escriben como `AAAA-MM-DD`; los eventos admiten estado, horario y ubicación.
3. Reemplaza las fotos locales en `assets/img/` por las de la empresa con permiso de publicación. Consulta `assets/img/CREDITOS.md` para las imágenes de referencia.
4. Para videos, agrega objetos en el arreglo `videos`: `{id, title, category, poster, src, minutes}`. `src` puede ser un archivo local o una URL HTTPS directa de video compatible con el navegador. El catálogo muestra un máximo de 10 videos y 50 minutos acumulados; la duración declarada debe coincidir con la real. La carga, el procesamiento y la verificación en servidor corresponden a la futura app.
5. Revisa textos de marca en `main.js` y títulos/descripciones de cada HTML con el nombre definitivo.

El sitio no almacena solicitudes ni envía correos. El visitante revisa el mensaje y lo envía por WhatsApp. Sin número configurado, puede copiarlo. No hay base de datos, autenticación ni sincronización con la futura app. Los datos están separados de la interfaz para facilitar esa integración posterior.

## Verificación

```sh
npx playwright install chromium
npm test
```

Comprueba las ocho páginas, imágenes y enlaces internos, vistas de 320, 390, 768 y 1440 píxeles, filtros, calendario, detalles, álbumes, noticias, formulario y menú móvil. Las capturas se guardan en `artifacts/`. Ejecuta las pruebas sin otro servidor usando el puerto 4173.

## Publicación

Ejecuta `npm run build` y publica el directorio `dist/`. El paquete contiene únicamente la página pública y sus recursos; excluye la estructura de la app, las pruebas y las dependencias. En Cloudflare Pages usa proyecto sin framework, comando de compilación `npm run build` y directorio de salida `dist`. No se requieren credenciales, D1, R2 o Stream para esta versión.

Antes del lanzamiento faltan los datos definitivos del negocio, fotografías, videos, eventos reales, revisión del aviso de privacidad, dominio y alojamiento. Quita la franja de demostración y la etiqueta `robots` con `noindex` de los HTML cuando el contenido esté confirmado.

`admin/`, `database/` y `functions/` son la estructura inicial de una etapa futura. No hay autenticación en el panel inicial: no lo uses para información privada y exclúyelo del despliegue público. `_headers` impide su indexación, pero no restringe su acceso.

## Logo de la empresa

Original: `personalizacion/marca/icono.jpeg`. Copia pública: `assets/img/logo-fiesta-idea.jpeg`, conservada completa y sin recortes. Se usa en encabezados, pies, Nosotros, página 404, favicon, icono de acceso directo y metadatos para compartir. La ruta del logo está centralizada en `assets/js/config.js`. Al publicar con dominio definitivo, completa `og:image` y `twitter:image` con la URL absoluta para compatibilidad con las redes sociales.

## Adaptación móvil e iconos

Los iconos se dibujan como SVG en `assets/js/icons.js`, sin emojis del sistema. Las fuentes DM Sans y Lora se sirven localmente desde `assets/fonts/`, con sus licencias. `assets/css/responsive.css` ajusta tamaños fluidos, tarjetas, controles táctiles, formularios de 16 px (para evitar el zoom automático al escribir en iPhone), menú, calendario y visores. Pruebas adicionales: `node scripts/check-responsive.mjs`, con el servidor local en ejecución. Requieren Chromium y WebKit: `npx playwright install chromium webkit`.
