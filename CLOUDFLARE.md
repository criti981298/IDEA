# Publicar Fiesta IDEA en Cloudflare Pages

El problema de `idea-ej2.pages.dev/admin/` era que Pages estaba sirviendo el HTML, pero `/api/session` y `/api/content` devolvían 404. Los archivos de un servidor Express no se ejecutan al copiarlos a Pages.

La compilación predeterminada ahora genera un backend nativo de Cloudflare en `dist/_worker.js`. La página y el panel siguen separados en sus interfaces; usan la misma API publicada.

## 1. Subir los cambios del proyecto

Sube a tu repositorio los cambios de esta versión, incluidas las carpetas `cloudflare/` y `shared/`, los scripts y `package-lock.json`. No subas `var/`, `node_modules/` ni `dist/`: la salida se genera en Cloudflare.

## 2. Configurar la compilación

En Cloudflare, abre **Workers & Pages → el proyecto de `idea-ej2.pages.dev` → Settings → Builds & deployments**. Según el idioma de tu panel, los nombres pueden aparecer traducidos.

| Campo | Valor |
| --- | --- |
| Framework preset | None / Ninguno |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Root directory | Raíz del repositorio |
| Variable de compilación `NODE_VERSION` | `24` |

En los ajustes de Functions / Runtime, usa fecha de compatibilidad **2026-11-01** o posterior. No utilices `npm start` como comando de compilación de Pages.

No hay un archivo Wrangler de producción con identificadores inventados. Los enlaces reales se configuran en tu panel. `cloudflare/wrangler.local.jsonc` se utiliza únicamente para probar en la computadora.

## 3. Crear y conectar D1 (necesario para el login)

1. En Cloudflare, entra en **Storage & Databases → D1** y crea una base, por ejemplo `idea-db`.
2. Regresa a tu proyecto de Pages.
3. Abre **Settings → Bindings → Add → D1 database**.
4. En **Variable name**, escribe exactamente `DB` (mayúsculas).
5. Selecciona la base `idea-db` y guarda.

`DB` es el nombre del enlace utilizado por el código; `idea-db` es solo el nombre sugerido de la base. No son intercambiables.

El esquema, la cuenta y el contenido inicial se crean automáticamente la primera vez que se usa la API. No necesitas pegar SQL ni crear las tablas a mano. El acceso inicial es **admin / 12345**, salvo que definas previamente el secreto `INITIAL_ADMIN_PASSWORD`. No se reinicia la contraseña en cada despliegue.

Con D1 ya funcionan el acceso y la edición de datos, publicaciones, eventos y paquetes con las imágenes existentes. R2 se necesita para subir nuevas imágenes.

## 4. Crear y conectar R2 (para fotografías)

1. En **R2 Object Storage**, crea un bucket, por ejemplo `idea-media`.
2. En tu proyecto Pages abre **Settings → Bindings → Add → R2 bucket**.
3. En **Variable name**, escribe exactamente `MEDIA`.
4. Selecciona el bucket `idea-media` y guarda.

No hace falta hacerlo público ni activar un dominio `r2.dev`. La función sirve los archivos mediante `/uploads/`. Si tu cuenta todavía no tiene R2 activado, Cloudflare puede pedir habilitar el servicio y sus condiciones de facturación; esta preparación del código no lo activa ni contrata por ti.

Las fotos se preparan como JPEG en el celular para reducir su tamaño y mantener la compatibilidad. El servidor acepta imágenes JPG/PNG/WebP, comprueba el tipo de archivo y aplica el límite de 12 MB. No se permite SVG ni HTML como fotografía.

## 5. Volver a desplegar

Los enlaces nuevos se aplican al realizar **un despliegue nuevo**. Después de guardar DB y MEDIA, usa **Deployments → Retry deployment** o envía un nuevo cambio a la rama de producción.

Comprueba:

- `https://idea-ej2.pages.dev/api/status` debe responder JSON con `runtime: "cloudflare-pages"`, `database: true` e `images: true`.
- `https://idea-ej2.pages.dev/api/session` debe devolver JSON con “Inicia sesión para continuar” y estado 401 cuando no has entrado. Eso es correcto; ya no debe responder un HTML con 404.
- `https://idea-ej2.pages.dev/admin/` debe permitir entrar con la cuenta inicial.
- Crea un borrador, publícalo y abre la página para verificar el contenido.

Configura los mismos enlaces en Preview si también quieres que funcionen las vistas previas de ramas. No conectes pruebas que vayan a borrar contenido a la base de producción.

Si el celular conserva una versión anterior del panel, cierra la aplicación y vuelve a abrirla conectado a internet; el service worker actualizará los archivos. Si aún muestra una interfaz antigua, elimina los datos del sitio de ese navegador y vuelve a entrar.

## 6. Videos en Cloudflare Stream

Pages no ejecuta el FFmpeg local. La versión de Cloudflare integra **Stream** para subir, procesar y reproducir videos. Este servicio tiene su propia activación y facturación; no se ha contratado automáticamente.

Cuando lo actives:

1. Crea un token de API con permisos **Account → Stream → Edit**, limitado a tu cuenta.
2. En **Pages → Settings → Variables and Secrets** agrega:
   - `CLOUDFLARE_ACCOUNT_ID`: identificador de tu cuenta (variable).
   - `CLOUDFLARE_STREAM_TOKEN`: token de API (**secreto**, nunca en Git).
3. Vuelve a desplegar.
4. `/api/status` debe mostrar `videos: true`.

El panel solicita una URL temporal de un solo uso y el archivo va directamente del celular a Stream. El token no se expone al navegador ni se envía junto con el video. Stream verifica la duración y prepara la portada/reproducción; al guardar el registro, D1 aplica además los límites de **10 videos y 50 minutos**, contando borradores. Los cambios concurrentes también respetan los límites mediante disparadores de la base.

La subida admite hasta 200 MB mediante POST directo. Si se cierra el panel durante el procesamiento, vuelve a **Archivos → Revisar video**. Después puedes seleccionarlo como un archivo ya subido al crear una publicación en Videos.

Las pruebas locales de Stream usan respuestas simuladas de su API para no consumir almacenamiento ni servicios de tu cuenta. La integración real requiere las credenciales anteriores y se debe verificar en el despliegue. Las imágenes D1/R2 y la autenticación sí se prueban en el runtime local de Cloudflare.

## Pruebas y alternativa Node

```sh
npm run build
npm run test:cloudflare
npm run dev:cloudflare
```

La prueba usa D1 y R2 locales temporales, sin modificar la cuenta ni la información real. Revisa login, sesiones, origen, CSRF, borradores, publicación, imágenes, límites de video, contraseñas y pantallas móviles en Chromium y WebKit.

Se conserva el servidor Node para desarrollo y alojamientos compatibles:

```sh
npm run dev
npm run test:admin
npm run build:node
```

Su salida es `dist-node/`. La base `var/fiesta.sqlite` y los archivos de `var/uploads/` pertenecen a ese servidor y no se suben automáticamente a D1/R2. El backend de Cloudflare tiene sus datos persistentes en los recursos que conectes en tu cuenta.

Referencias oficiales: [Pages en modo avanzado](https://developers.cloudflare.com/pages/functions/advanced-mode/), [enlaces D1 y R2](https://developers.cloudflare.com/pages/functions/bindings/) y [subidas directas a Stream](https://developers.cloudflare.com/stream/uploading-videos/direct-creator-uploads/).
