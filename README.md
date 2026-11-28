# Fiesta IDEA · Web y administración móvil

**Cloudflare Pages:** la compilación `npm run build` ahora prepara el backend nativo con D1, R2 y la integración de Stream. Sigue [CLOUDFLARE.md](./CLOUDFLARE.md) para conectar los recursos de tu cuenta; subir HTML a Pages por sí solo no habilita el login. La alternativa Node se genera con `npm run build:node` en `dist-node/`.

El proyecto contiene dos interfaces separadas: la página para las familias y un panel privado instalable para el equipo. Comparten únicamente el contenido publicado mediante una API. El panel ya guarda en el servidor; no utiliza localStorage para simular una base de datos.

## Iniciar

Requiere Node.js 24 o superior.

```sh
npm ci
npm run dev
```

- Página: http://localhost:4173
- Panel: http://localhost:4173/admin/
- Primer acceso: usuario **admin**, contraseña **12345**, según lo solicitado.

La contraseña inicial se guarda como hash en la base de datos: scrypt en Node y PBKDF2 mediante Web Crypto en Cloudflare. No está en el JavaScript del navegador. Puedes cambiarla en **Mi cuenta**; la nueva clave debe tener al menos 8 caracteres y cierra las otras sesiones. La clave inicial solo se aplica al crear una base nueva: reiniciar no restablece las contraseñas ni borra las publicaciones.

## Desde el celular

| Apartado | Funciones |
| --- | --- |
| Resumen | Contadores, accesos para publicar, duración de videos y movimientos recientes |
| Eventos | Crear, editar, publicar, ocultar, eliminar; fecha, horario, lugar, portada, descripción y estado (incluidos Cancelado y Pospuesto) |
| Fotos | Crear álbumes, subir varias imágenes, quitar fotografías del álbum, elegir portada, cambiar categoría y publicar |
| Videos | Subir desde el dispositivo, procesar a MP4, verificar duración real, generar portada, reemplazar portada y publicar |
| Paquetes | Nombre, descripción, fotografía, precio o texto de cotización, elementos incluidos y destacado |
| Noticias y promociones | Imagen, categoría, título, resumen y contenido |
| Mi empresa | Nombre, logo, teléfono, WhatsApp, correo, cobertura, horario, Instagram, fotografías y textos de inicio e historia |
| Archivos | Ver imágenes y videos subidos y eliminar archivos que ya no se usan |
| Mi cuenta | Cambiar contraseña y consultar la instalación de la app |

En celular, **Más** abre Paquetes, Noticias, Mi empresa, Archivos y Mi cuenta. En computadora aparecen en la barra lateral.

Cada publicación tiene un estado **Borrador / Publicado**. Guarda para aplicar los cambios; los borradores no se exponen en la API pública. Al abrir o actualizar la web, se carga el contenido vigente del servidor. El campo **Orden de aparición** permite colocar primero los números menores.

Videos: máximo **10 registros y 50 minutos acumulados**, contando borradores para que el límite no pueda eludirse ocultando publicaciones. El servidor calcula la duración desde el archivo, sin confiar en lo que envíe el navegador. Cada video admite hasta 200 MB; se convierte a MP4 H.264/AAC. Las imágenes admiten hasta 12 MB y se normalizan como JPEG. Si el dispositivo produce un HEIC que no es compatible con la instalación de Sharp, exporta la foto como JPG. Procesar un video puede tardar; el panel muestra el progreso y después la preparación. Los archivos subidos sin guardar una publicación permanecen en Archivos y se pueden limpiar desde ahí.

Eliminar una publicación no elimina automáticamente sus archivos, para evitar borrar imágenes reutilizadas. El servidor impide eliminar un archivo que aún se usa en otra publicación o en los datos de la empresa.

## Instalar sin APK

1. Publica el proyecto en un dominio con **HTTPS**.
2. Abre `https://tu-dominio.com/admin/` en el celular.
3. Android: menú de Chrome → **Instalar aplicación** / **Agregar a pantalla principal**. Cuando el navegador lo permite, el botón del panel abre la instalación.
4. iPhone: abre el panel en **Safari**, toca **Compartir** y después **Agregar a pantalla de inicio**.
5. Entra con tu usuario. El icono abre solo el panel, en modo independiente de la página pública.

`localhost` permite probar el service worker en esta computadora. La dirección `localhost` de un celular se refiere al propio teléfono: no sirve para entrar a la computadora. Para revisar en la misma red puedes iniciar con `HOST=0.0.0.0` y abrir la IP de la computadora; la instalación completa de la PWA requiere HTTPS (o un entorno seguro equivalente).

El service worker tiene alcance `/admin/`. Guarda únicamente la interfaz estática para poder abrir una pantalla explicativa sin conexión. **No almacena credenciales, sesiones, respuestas de la API ni contenido privado en caché.** Para entrar, subir archivos o guardar necesitas conexión. El panel no anuncia un cambio como guardado hasta recibir confirmación del servidor.

## Arquitectura y separación

- `admin/`: pantallas privadas, manifest, iconos y service worker de la PWA.
- `assets/js/admin/main.js` y `assets/css/admin.css`: interfaz de administración, separada de los estilos públicos.
- `server/`: autenticación, sesiones, API, validación y procesamiento de medios.
- `database/schema.sql`: esquema aplicado automáticamente al arrancar.
- `var/fiesta.sqlite`: base persistente de usuarios, sesiones, contenido, metadatos de archivos y actividad.
- `var/uploads/`: fotografías, MP4 y portadas. `var/tmp/` contiene las subidas mientras se procesan.
- `assets/js/api.js`: lectura pública de contenido publicado.
- `assets/js/data.js` y `config.js`: contenido inicial; se importan una sola vez al crear la base. Después los cambios se hacen en el panel.

`var/` está excluido de Git y de los paquetes de distribución. No lo elimines: contiene la información y los archivos reales. Puedes cambiar su ubicación con `DATA_DIR`. Para una copia de seguridad sencilla, detén el servidor y copia la carpeta completa `var/`, incluyendo la base y uploads. Para restaurar, coloca la copia en `DATA_DIR` con el servidor detenido.

La API exige sesión en las operaciones privadas, cookies HttpOnly/SameSite, token CSRF y origen coincidente para escribir. Los intentos fallidos de acceso se limitan por usuario e IP. Los hashes de sesión se guardan en la base y caducan a las 12 horas. Las modificaciones verifican la versión del registro para evitar sobreescribir cambios de otra sesión. La URL privada no sustituye estas comprobaciones: están en el servidor.

Referencias de implementación: [Multer](https://expressjs.com/en/resources/middleware/multer/), [scrypt de Node.js](https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback) y [caché de PWA en MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Caching).

## Pruebas

```sh
npx playwright install chromium webkit
npm run test:admin
npm test
```

`test:admin` usa un servidor, base de datos y archivos temporales separados: no cambia el acceso ni las publicaciones reales. Comprueba autenticación, CSRF, origen, persistencia, CRUD, borradores, cambios simultáneos, archivos, video real, límites, contraseña y controles táctiles en Chromium y WebKit. Revisa las nueve pantallas del panel en 320, 390, 768, 1024 y 1440 px, además del manifest, service worker y apertura sin conexión.

`npm test` revisa la web pública y sus interacciones. Usa el puerto 4173; si está ocupado puedes ejecutar en PowerShell `$env:PORT='4175'` antes de la prueba. `npm run test:responsive` comprueba la web pública en diez anchos con ambos motores y requiere el servidor en ejecución. Las capturas se guardan en `artifacts/`.

## Publicar

Para **Cloudflare Pages**, utiliza `npm run build`, salida `dist`, y conecta D1 como `DB` y R2 como `MEDIA`. Las instrucciones completas y los ajustes de videos están en [CLOUDFLARE.md](./CLOUDFLARE.md). Los recursos se crean y enlazan en tu propia cuenta; el código no los contrata ni los activa automáticamente.

Para un **servidor Node**, ejecuta `npm run build:node`. La salida `dist-node/` contiene la página, panel y servidor. En ese alojamiento ejecuta `npm ci --omit=dev` y `npm start`, usando Node.js 24 y un `DATA_DIR` persistente fuera del directorio que se reemplaza al desplegar. Detrás de un proxy HTTPS configura `PUBLIC_URL`, `TRUST_PROXY=1`, `COOKIE_SECURE=1`, `HOST=0.0.0.0` y `PORT`.

D1/R2 y SQLite/disco local son entornos de datos distintos. Un despliegue nuevo no reinicia la base existente ni las contraseñas, pero cambiar de backend no migra automáticamente tus publicaciones anteriores.

Antes de abrirlo a clientes, cambia la contraseña inicial en Mi cuenta y confirma los materiales y datos del negocio. Retira `noindex` de los HTML públicos cuando estés listo para su indexación.

## Identidad visual

El logo original proviene de `personalizacion/marca/icono.jpeg`; se conserva en `assets/img/logo-fiesta-idea.jpeg`. Los iconos de instalación son derivados del mismo logo. Las fuentes locales incluyen sus licencias. La web mantiene los controles funcionales en SVG y no usa emojis decorativos. El logo original contiene su propia marca visible “Dola AI”, que no se ha retocado.
