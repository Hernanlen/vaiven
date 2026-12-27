# Diseño de Vaivén

**Idea.** La portada es una tela. Sus bordes se estiran hasta los límites de la pantalla y el sonido viaja por ella: cada fila es una banda de frecuencia (graves abajo, agudos arriba) y la distancia a la portada es tiempo. Lo que se ve lejos es lo que sonó hace un instante. En el móvil la tela corre hacia arriba y hacia abajo.

**Videos.** Con el reproductor oficial, YouTube no deja leer su sonido, así que la tela no finge: queda en calma y toma sus franjas de los colores de la miniatura. Si el reproductor oficial no deja ver el video, Vaivén pide solo su audio y se ve la portada con la tela moviéndose como en cualquier canción. El video oficial va entero, sin nada encima y con un mínimo de 200 por 200. En el móvil se acopla debajo de la lista mientras suena. Si la ventana es baja (menos de 660 de alto), comparte fila con la barra pequeña, y desde 640 de ancho pasa a un lado de la lista. Sus filas son más altas, con miniatura de 124 por 70. El título ocupa dos líneas a todo el ancho y la duración va junto al artista.

**Color.** Sale de cada portada, en OKLCH y con topes de saturación para que sea rico sin chillar. `--panel`, `--alto`, `--linea` y `--fondo` llevan el tono principal; `--viva` lleva el segundo tono y se reserva para lo que se puede pulsar o está activo. Peor contraste medido en 216 combinaciones: 5,9 a 1 en texto y 4 a 1 en barras.

**Letra.** Familjen Grotesk en todo. Título de la canción entre 1,75 y 3,5 rem; textos de 0,94 a 1,19 rem.

**Movimiento.** El único movimiento grande es la tela. Lo demás dura menos de 250 ms. Las teclas no animan nada. Con movimiento reducido la tela queda quieta y solo cambia su luz.

**Reglas.** Sin símbolos decorativos ni dibujos temáticos. Los iconos solo están en botones. Las canciones sin portada reciben franjas de color tejidas a partir de su título.

**Rendimiento.** Las ondas se calculan en una malla de 112 por 72. Si la tarjeta gráfica no termina un cuadro, no se le pide otro, y si se retrasa a menudo baja la resolución de la tela. La portada es una imagen aparte y siempre queda nítida.
