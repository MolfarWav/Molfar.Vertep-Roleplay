<!-- source: 11dc6a183199 -->
# Sprites y ventanas de sprites

Los sprites son pequeñas imágenes de un personaje, una por emoción, que aparecen sobre el chat y cambian a medida que avanza la historia. Esta página es para quien quiera ver varios personajes a la vez, en un grupo o con una tarjeta de narrador, o montar un aspecto de novela visual.

## Qué es una ventana de sprites

Una ventana de sprites flota sobre el chat y muestra **un personaje**. Elige la imagen a partir de las últimas líneas de ese propio personaje (ver "Cómo se elige la emoción"; no se llama a ningún modelo), y la imagen se queda hasta que el personaje vuelve a hablar. Una tarjeta de narrador que escribe sus personajes como líneas ("Aria: ...") da a cada uno sus propias líneas; una que escribe prosa ("Aria laughs with joy") da a cada uno las frases que los nombran, y cuando estas no muestran emoción, decide el mensaje entero. Arrastra una ventana donde quieras, arrastra su esquina inferior para cambiar el tamaño (doble clic en la esquina para volver al tamaño por defecto) y pulsa **×** para plegarla en una pequeña ficha redonda; pulsa la ficha para recuperarla.

Los sprites se añaden a una tarjeta en el editor, pestaña **Look & voice**, **Sprites**. Roleplay settings > Chat behaviour tiene un interruptor, "Character sprites", que apaga todas las ventanas, y dos opciones de qué imagen va en cada lugar.

## Qué imagen va en cada lugar

Un personaje puede tener hasta tres conjuntos de imágenes: **Portrait** (cabeza y hombros), **Waist up** (de cintura para arriba) y **Full body** (cuerpo entero). Cada lugar del chat muestra su propio conjunto:

- **Beside the text** (el avatar a la izquierda de una respuesta, y las pequeñas imágenes redondas sobre la caja de mensaje en un teléfono): Portrait, a menos que elijas otro.
- **In the windows**: Waist up, a menos que elijas otro.

Elige para cada chat en Roleplay settings > Chat behaviour: "Sprite beside the text" y "Sprite in the windows". Elige para un chat en la rueda dentada de una ventana de sprite, bajo "Which picture goes where, in this chat"; "As in Settings" vuelve atrás. Un personaje que no tiene el conjunto elegido muestra el más cercano que tenga. Si la rueda dentada dice que los sprites aún no indican su vista, abre los Sprites de la tarjeta y establece la vista de sus imágenes.

## Cómo se elige la emoción

La app lee la parte propia del personaje en la respuesta en busca de sentimientos y gestos, en inglés, ucraniano y ruso ("she smirked", "he yawned", "her cheeks flushed"). El final de una respuesta pesa más que su comienzo, lo que se narra pesa más que lo que se dice en voz alta, y "not angry" no cuenta como enfadado.

Cuando el Dashboard está activo, el ánimo que leyó para ese personaje también cuenta. Decide cuando el propio texto no muestra ningún sentimiento; un sentimiento fuerte en el texto tiene prioridad. Esto no añade ninguna llamada al modelo.

Un conjunto pequeño basta. Con doce caras (calma, sonrisa, timidez, tristeza, enfado, sorpresa, risa, sueño, sonrisilla, amor, miedo, asco) cada sentimiento que la app conoce muestra la cara más cercana. Una respuesta sin sentimiento muestra la expresión por defecto de la tarjeta, luego la cara calmada o neutra, luego una alegre, luego la primera imagen. Los nombres de archivo pueden estar también en ucraniano o ruso.

## Añadir una carpeta entera

En los Sprites de la tarjeta, **Add a folder** (o suelta una carpeta en el panel) toma todas las imágenes de dentro. Los nombres de archivo dicen la emoción, y los nombres de carpeta también se leen: `portrait`, `avatars`, `bust`, `waist-up` o `full` dicen la vista, y otra carpeta es un atuendo. Una ventana muestra cómo se entendió cada archivo antes de guardar nada.

## Una ventana o varias

Un chat nuevo tiene una ventana que sigue a **quien habla**, como siempre. Pulsa el engranaje de una ventana para abrir **Sprite windows**:

- **Add window** (hasta 8). Una ventana nueva muestra "Next in the scene".
- **Shows**, por ventana: "Whoever speaks", "Next in the scene" o un personaje concreto (un miembro del grupo o una voz de una tarjeta de narrador).
- **Transparent background**, por ventana: sin marco y sin fondo, solo la imagen. Los clics la atraviesan hasta el texto del chat, así que una ventana así se mueve con el pequeño asa de su esquina superior izquierda.
- **Visible part**: un control deslizante del 35 % al 100 % (100 % por defecto). Con menos del 100 % solo se ve la parte superior de cada imagen, de modo que las piernas quedan cortadas (de cintura para arriba, o un busto al 40 %); la altura de la ventana es entonces la parte que se ve, y la imagen se dibuja más grande para ello. Junto con la franja bajo el texto, esto da el aspecto de novela visual y deja al chat casi toda su altura.
- **Windows are**: "In front of the text" (por defecto), "Behind the text" (el texto del chat se dibuja sobre las imágenes, que quedan debajo; cada mensaje recibe un fondo del color de la página para que siga siendo legible, y el control **Text backing** ajusta su intensidad de 0 % a 100 %, 55 % por defecto; los botones de una ventana se vuelven tenues y la ventana se mueve con su asa) o "In a strip under the text" (el chat reserva bajo su texto una franja para las ventanas, así que ningún texto queda debajo de una imagen; las ventanas se quedan entonces abajo y solo se mueven hacia los lados, y la franja tiene la altura de la ventana más alta). Un teléfono ofrece delante y detrás; la franja es para tabletas y ordenadores.
- **Arrange**: "Row at the bottom" (el aspecto de novela visual) o "Grid". Solo colocan las ventanas; a partir de ahí las arrastras tú.
- **Hide empty windows**.
- **Back to one window**.

La disposición se guarda **por chat, en este navegador**. No pasa a otro dispositivo.

## Quién está "en la escena"

Las ventanas "Next in the scene" muestran a las personas de la escena que no son quien habla, y un personaje **conserva su ventana** mientras se queda: nadie salta a otra ventana cuando habla otra persona. Cuando un personaje sale de la escena, su ventana queda en blanco ("Nobody here") o desaparece si "Hide empty windows" está activado, y el siguiente que llega ocupa una ventana libre.

La escena es la lista "Present" del Dashboard cuando el Dashboard ha leído la historia (véase [[dashboard]]). Sin él, la escena son quienes hablaron en los últimos seis mensajes.

## Atuendos

Un personaje con más de un atuendo recibe en la ventana un pequeño selector de atuendo. La elección se guarda para el chat y es independiente para cada miembro de un grupo.

## En un teléfono

Un teléfono muestra **una ventana**, y todo se queda por encima de la caja de mensaje, dondequiera que crezca:

- **La imagen deja pasar los toques.** Un deslizamiento sobre ella desplaza el chat. La ventana se mueve con el asa de su esquina superior izquierda, y el engranaje (ajustes), **×** (plegar) y la esquina (cambiar el tamaño) están siempre visibles. La ventana se queda entera en la pantalla y por encima de la caja de mensaje; si no cabe, baja.
- **La fila encima de la caja de mensaje** tiene **Auto** y a todos los de la escena como pequeñas imágenes redondas. El personaje que está en la ventana tiene un anillo. Toca otro para mostrarlo ahí: un alfiler en su imagen significa que la ventana se queda en él. Toca el que tiene el alfiler, o **Auto**, y la ventana vuelve a seguir a quien habla.
- **Mientras escribes**, la ventana y la fila se apartan, y vuelven cuando la caja de mensaje está vacía o la dejas.
- Una ventana plegada es una pequeña ficha redonda: tócala y la ventana se abre donde está la ficha, atraída de vuelta a la pantalla.
- **Una imagen grande sobre la que aún puedes leer.** En el menú de la rueda, pon **Windows are** en "Behind the text": el texto del chat se dibuja sobre la imagen con un fondo bajo cada mensaje (el control **Text backing**), así que puedes arrastrar la esquina de la ventana para hacerla tan alta como el chat y seguir leyendo. La franja bajo el texto no se ofrece en un teléfono.

Las ventanas transparentes, la disposición y las ventanas adicionales son para tabletas y ordenadores.

## Lo que no hace

No dibuja nada y no lee la historia con un modelo: un personaje sin sprites no tiene ventana, y un personaje que nunca ha hablado muestra su imagen por defecto. Un miembro del grupo sin sprites se omite.
