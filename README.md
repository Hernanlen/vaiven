# Vaivén

Reproductor de música que funciona en el navegador y se puede instalar como aplicación. HTML, CSS y JavaScript, sin cuentas y sin librerías.

Página publicada: https://vaiven-topaz.vercel.app

Aplicación para Android: https://github.com/Hernanlen/vaiven-android

## Abrirlo en este equipo
Hace falta un servidor local, porque los módulos, la instalación y el sonido de respaldo de YouTube no funcionan abriendo el archivo directamente. Usa `node servidor.mjs` y abre `http://localhost:8787` (o el puerto de `PORT`). El servidor sirve la página y las funciones de `api/` sin publicar nada.

Para publicar en Vercel no hace falta el servidor local: `api/` ya se despliega como funciones.

## Dónde está cada cosa
| Archivo | Qué hace |
|---|---|
| `js/youtube.js` | Busca videos, lee enlaces pegados y maneja el reproductor oficial de YouTube |
| `api/youtube.mjs` | Función de Vercel que busca en YouTube con la clave oculta |
| `api/audio.mjs` | Función de Vercel que pide a YouTube el sonido de los videos que no se dejan ver fuera de su página y lo entrega por partes |
| `servidor.mjs` | Servidor local para abrir la página y probar `api/` en este equipo; no se publica |
| `.well-known/assetlinks.json` | Une la página con la aplicación de Android; si cambia la firma de la app, hay que cambiarlo |
| `js/audius.js` | Busca y pide canciones a Audius |
| `js/motor.js` | Reproducción, cola, aleatorio, repetir, pantalla bloqueada |
| `js/invidious.js` | Puente Invidious: audio de videos restringidos y datos/recomendaciones del video |
| `js/recomendar.js` | Elige los siguientes videos según tipo de música, vibra, género y autor |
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

## Videos que no se dejan ver fuera de YouTube
YouTube no deja reproducir algunos videos fuera de su página, y su búsqueda no lo avisa. Casi siempre son copias subidas por otras personas (letras, audios) o videos con restricción de edad. Vaivén hace esto:

- Pone primero los videos oficiales (`licensedContent`) y deja los demás en "Subidas por otras personas".
- Intenta reproducirlos con el reproductor oficial. Si YouTube lo impide, Vaivén pide solo el sonido: primero consulta desde el navegador un puente Invidious público (`yt.chocolatemoo53.com`), que devuelve una dirección temporal de audio y la sirve por partes sin pasar por Vercel. Si el puente no responde, recurre a `api/audio.mjs`, que consulta el reproductor interno de YouTube. Se ve la portada y la tela se mueve con la música.
- Si la búsqueda ya sabe que un video no se deja insertar o tiene restricción de edad, va directo al sonido sin intentar el reproductor oficial.
- Si el audio falla, reintenta una vez con otra dirección del puente. Si aun así falla, lo cambia por la versión oficial de la misma canción y ofrece abrir el elegido en YouTube. Si no lo encuentra, pasa a la siguiente. Puede gastar una búsqueda, solo cuando la persona eligió esa canción o la tiene guardada.
- Recuerda una semana los que fallaron para no volver a intentarlos.

## Siguientes videos recomendados
Al pulsar un video en los resultados de búsqueda de YouTube, Vaivén empieza a reproducirlo y consulta al puente Invidious los datos y las recomendaciones de ese video. Con eso elige los siguientes según el tipo de música (slowed, reverb, sped, remix, acústico, en vivo…), la vibra (calmada, energética, romántica, retro…), el género y el autor o título. Si las recomendaciones propias del video son pocas, completa con una búsqueda derivada de esos rasgos.

Las elegidas se colocan justo después del video actual en la cola, moviendo las que ya estaban más adelante y sin duplicarlas. Si mientras tanto cambiaste de canción, no se toca la cola. Las que ya se conocen como bloqueadas o perdidas se descartan. Esto solo se activa al elegir un resultado de búsqueda; las listas, favoritas y archivos propios mantienen su orden.

## Normas que hay que mantener
- YouTube: el reproductor oficial queda a la vista, sin nada encima, con sus anuncios y con un mínimo de 200 por 200. Si un video no se deja ver fuera de YouTube, Vaivén pide su audio aparte a través de un puente Invidious o de `api/audio.mjs` para oírlo dentro de la página y no lo guarda; eso usa el reproductor interno de YouTube y se aparta de las normas de la API. Hay una sola clave por aplicación y no se comparte. [Normas](https://developers.google.com/youtube/terms/developer-policies).
- YouTube pide aceptar una política de privacidad antes de entrar. Está en `privacidad.html`. Si cambia lo que se hace con los datos, cambia también la fecha `POLITICA` de `js/app.js` para volver a pedir permiso.
- Audius: quien publica la página acepta las condiciones de su API. Con muchas visitas puede hacer falta una clave gratuita, que se pide en su página.

Los créditos y licencias están en [CREDITOS.md](CREDITOS.md).
