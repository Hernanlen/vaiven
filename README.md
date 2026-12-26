# Vaivén

Reproductor de música que funciona en el navegador y se puede instalar como aplicación. HTML, CSS y JavaScript, sin cuentas y sin librerías.

Página publicada: https://vaiven-topaz.vercel.app

Aplicación para Android: https://github.com/Hernanlen/vaiven-android

## Abrirlo en este equipo
Hace falta un servidor local, porque los módulos y la instalación no funcionan abriendo el archivo directamente. Sirve cualquiera, por ejemplo `npx serve`. Ábrelo como `localhost`.

## Dónde está cada cosa
| Archivo | Qué hace |
|---|---|
| `js/youtube.js` | Busca videos, lee enlaces pegados y maneja el reproductor oficial de YouTube |
| `api/youtube.mjs` | Función de Vercel que busca en YouTube con la clave oculta |
| `.well-known/assetlinks.json` | Une la página con la aplicación de Android; si cambia la firma de la app, hay que cambiarlo |
| `js/audius.js` | Busca y pide canciones a Audius |
| `js/motor.js` | Reproducción, cola, aleatorio, repetir, pantalla bloqueada |
| `js/escena.js` | La tela que se mueve con el sonido (WebGL 2) |
| `js/color.js` | Saca los colores de cada portada |
| `js/almacen.js` | Lo que se recuerda: ajustes en `localStorage`, archivos en IndexedDB |
| `js/catalogo.js`, `js/etiquetas.js` | Archivos propios: título, artista y portada |
| `js/app.js`, `js/piezas.js` | Pantallas, menús y teclado |
| `sw.js` | Permite abrir la aplicación sin internet. Al añadir un archivo nuevo a la aplicación, ponlo en su lista |

## Buscar en todo YouTube
Hace falta una clave gratuita de Google (YouTube Data API v3), con 100 búsquedas al día. **Nunca se escribe en los archivos del proyecto.**

- **En la página publicada:** la clave va en Vercel, en *Settings, Environment Variables*, con el nombre `YOUTUBE_API_KEY`. Después hay que volver a publicar. La usa `api/youtube.mjs`, así que no llega al navegador. Las 100 búsquedas se reparten entre todas las personas; una búsqueda repetida el mismo día no gasta otra.
- **En este equipo:** se pega en Ayuda, Activar búsqueda completa, y se guarda solo en ese navegador.

Sin clave salen canciones y artistas conocidos, las listas Top 100 y cualquier enlace pegado.

Con la búsqueda completa aparece la opción **Solo portada**: pone primero los audios oficiales, que muestran la portada fija en lugar del videoclip. Se reconocen porque su descripción empieza por "Provided to YouTube by". Si ninguno coincide, salen los videos normales y se gasta una búsqueda más.

## Canciones que solo se ven en YouTube
YouTube no deja reproducir algunos videos fuera de su página, y su búsqueda no lo avisa. Casi siempre son copias subidas por otras personas (letras, audios) o videos con restricción de edad. Vaivén hace esto:

- Pone primero los videos oficiales (`licensedContent`) y deja los demás en "Subidas por otras personas".
- Muestra también los que no se pueden ver aquí (su dueño no lo permite, tienen restricción de edad o ya fallaron), marcados "Solo en YouTube". Al elegirlos se abren en YouTube.
- Si un video falla, lo cambia por el oficial de la misma canción y ofrece abrir el elegido en YouTube. Si no lo encuentra, pasa a la siguiente. Puede gastar una búsqueda, solo cuando la persona eligió esa canción o la tiene guardada.
- Recuerda una semana los que fallaron para marcarlos.

## Normas que hay que mantener
- YouTube: el reproductor queda a la vista, sin nada encima, con sus anuncios y con un mínimo de 200 por 200. No se separa ni se descarga el sonido. Hay una sola clave por aplicación y no se comparte. [Normas](https://developers.google.com/youtube/terms/developer-policies).
- YouTube pide aceptar una política de privacidad antes de entrar. Está en `privacidad.html`. Si cambia lo que se hace con los datos, cambia también la fecha `POLITICA` de `js/app.js` para volver a pedir permiso.
- Audius: quien publica la página acepta las condiciones de su API. Con muchas visitas puede hacer falta una clave gratuita, que se pide en su página.

Los créditos y licencias están en [CREDITOS.md](CREDITOS.md).
