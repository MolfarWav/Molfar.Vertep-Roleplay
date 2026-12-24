<!-- source: 40ede62ee9ca -->
# Mientras tanto: la vida fuera de pantalla

Mientras tanto permite que las personas que no están en la escena hagan cosas mientras la historia continúa: Bram vende un caballo en el puerto, Ada esconde el libro de cuentas, un frente se acerca un paso más a su objetivo. Es una versión de prueba, desactivada por defecto.

## Cómo activarlo

Abre la hoja **World** del chat y busca la tarjeta **Meanwhile**. Activa "Let people off screen act". El interruptor es para todos los chats. Necesita que el **Dashboard** esté activado, porque Mientras tanto lee las escenas de él, y necesita a alguien que actúe: una tarjeta de personaje que no esté en la escena, o una persona en el libro del DM del World.

## Cuándo se ejecuta

Una pasada se ejecuta después de una respuesta cuando han llegado al menos dos respuestas nuevas y o bien comenzó una escena nueva o el reloj de la historia avanzó seis horas. Una pasada es una llamada al modelo. Usa su propio modelo si le configuras uno (la fila **Meanwhile model** de la tarjeta); si no, el del DM del World, el del sensor del Dashboard, el de la Library, el del chat, el de la app. La tarjeta dice cuál. "Run a pass now" ejecuta una de inmediato.

Una pasada pide hasta tres eventos pequeños. Lee la escena que acaba de cerrarse, los hilos abiertos del Dashboard, los frentes y, de cada persona, dónde la dejó el World DM por última vez, qué quiere, sus vínculos más cercanos y adónde la llevó un evento anterior, para que un evento la haga avanzar en lugar de repetir el momento en que se quedó. La app comprueba cada uno: las personas deben ser personas que el chat conoce, nunca tu personaje y nunca alguien que esté en la escena, y los efectos deben venir de una lista corta. Un evento que falla una comprobación se descarta por completo, y el registro dice por qué. Un evento que vuelve a decir lo que un evento anterior sobre la misma persona ya dijo también se descarta («repeats an earlier event»). Si un modelo no responde nada, o se detiene a mitad de su respuesta, la pasada lo intenta una vez más con más margen; una pasada que falla espera diez minutos.

## Qué muestra la tarjeta

- **What this card shows**: Nothing (solo que algo pasó), Hints (quién y dónde) o Everything. Por defecto es Hints, para que no se te arruine la historia.
- **Off screen so far**: los eventos, según lo que permita ese ajuste.
- **Log**: cada pasada: por qué se ejecutó (escena cerrada, pasó el tiempo, a mano), cuántos eventos ofreció el modelo y cuántos se conservaron, por qué se descartaron los demás, y el error cuando falló.

## Qué les hacen los eventos a la historia

Cada evento conservado se convierte en un recuerdo de las personas a las que les ocurrió y de quienes lo vieron, y de nadie más: nunca tu personaje. Llega a una respuesta por las reglas habituales del registro de la historia ([[litopys]]): cuando habla una de esas personas, o una de ellas está en la escena para una respuesta del narrador o de un grupo. Alguien que lo sabe puede entonces sacarlo a colación, insinuarlo o actuar en consecuencia; los demás no. Un evento secreto también se marca como "kept secret", así que a una respuesta de grupo se le dice quién lo guarda. Los eventos no se copian en los Facts de la Library: se leen del archivo de Meanwhile para cada respuesta, así que no cuesta nada conservarlos y se van con el swipe. El panel "What fired" del prompt los lista como cualquier hecho.

Si desactivas Mientras tanto, los eventos dejan de llegar a las respuestas de inmediato.

## Qué cambian los eventos

Un evento puede tener efectos, y con **Events change the world** activado (lo está mientras Mientras tanto está activo) cuentan. El reloj de un front avanza un paso. Dos personas se acercan, se enfrían o se distancian, y las relaciones entre personajes del Dashboard lo reflejan; un lado que fijas a mano sigue siendo tuyo. Alguien que se mudó aparece en el nuevo lugar en la siguiente pasada, hasta que la historia lo muestre de nuevo. Una persona a la que un evento tocó conserva el ánimo que le dejó: cuando vas a ella, o la nombras en tu mensaje, la respuesta sabe cómo está y qué lo causó (en un evento secreto, solo que se guarda algo). El World DM lee lo que ocurrió fuera de escena en su siguiente turno: actualiza los registros de las personas a las que tocó y puede dejar que la noticia llegue a la escena por una llamada, un mensaje o una conversación. Nunca se le cuenta un evento secreto.

El World DM y el Dashboard cuentan cada evento una vez, en la lectura que hacen de todos modos, así que no hay una llamada extra al modelo. Bajo Everything la tarjeta lista los efectos debajo de cada evento y dice "counted at the next reading" mientras uno espera. Los eventos de antes de que activaras esto no se cuentan.

## Planes propios fuera de escena

Con **Own plans** activado en los ajustes del Dashboard ([[dashboard]]), una pasada puede mover el plan de alguien que está lejos. La app elige a una persona con un plan propio abierto y tira de 1 a 100: hasta 50 el siguiente paso sale bien, hasta 75 encuentra problemas, por encima de eso no sale nada esta vez. El modelo escribe el paso como uno de los eventos y dice qué pretende hacer la persona a continuación; el plan en el Dashboard toma eso como su nuevo siguiente paso, y el reloj de un plan a largo plazo avanza cuando el paso salió bien. Un plan sobre tu personaje nunca se mueve de esta manera. El registro muestra de quién era el plan, la tirada y el resultado. El interruptor **People follow their own plans** lo desactiva.

## Encuentros fuera de escena

Cuando los eventos han dejado a dos personas ausentes en el mismo lugar, la app elige una pareja así por pasada y tira de 1 a 100: hasta 60 se encuentran. El modelo escribe el encuentro como uno de los eventos, y las noticias pueden pasar entre ellos a partir de entonces. El registro muestra quiénes, dónde, la tirada y si se encontraron. El interruptor **People meet off screen** lo desactiva.

## Acuerdos

«Vendré mañana a las ocho» se guarda. Con **People keep agreements** activado (lo está mientras Meanwhile está activo), el sensor del Dashboard anota quién acordó con quién, sobre qué, dónde y cuándo. Necesita un día o una hora que ambas partes aceptaran; «algún día» y un deseo no son acuerdos. Cuando el reloj de la historia llega a ese momento, a la respuesta se le dice qué ocurre. La app tiró cuando se hizo el acuerdo: hasta 70 la persona lo cumple a tiempo, hasta 85 llega tarde entre 15 y 57 minutos, hasta 94 llega aviso de que se cancela, por encima de eso lo olvida. Si la historia salta muy por delante de la hora, a la respuesta se le dice cómo fue. No hay llamada extra al modelo, y funciona con el World DM apagado. En el modo rápido del sensor (**Fast: inside the story reply**) los acuerdos no se registran.

La lista está en el Dashboard, bajo **Quests**, en la caja **Agreements**. **Call off** quita uno, con Undo; **Show past** lista los anteriores con cómo fue cada uno y su tirada. La tirada de uno que aún espera no se muestra, para que no arruine la historia. Un deslizamiento de la respuesta donde acordaron retira el acuerdo.

## En el diario del Dashboard

En el Dashboard ancho, el **Journal** de un personaje tiene una sección **Off screen (Meanwhile)** con los eventos que le ocurrieron a ese personaje, del más reciente al más antiguo, hasta donde lo permita el ajuste de la tarjeta: solo dónde y cuándo con Hints, el texto con Everything, y nada con Nothing. Solo lee el archivo de Meanwhile; no escribe nada en el Dashboard, así que se va con un swipe y no necesita ningún ajuste extra. En un teléfono el Journal no se muestra.

## Rumores

Mientras Meanwhile está activado, la gente también transmite lo que ha oído. Un rumor parte de un evento fuera de pantalla o de un hecho que algunas personas guardan (un secreto en el registro de la historia), contado por alguien que lo sabe y no está en la escena. Puede ser verdadero, distorsionado (un detalle cambiado) o falso. En cada pase, una persona que lleva un rumor puede contárselo a alguien con quien está ligada (estuvieron juntos en un evento, o conocen el mismo hecho), y en el camino puede cambiar. Un rumor que nadie transmite durante un tiempo se desvanece. El interruptor **Rumours spread** bajo el interruptor Meanwhile desactiva esto; está activado mientras Meanwhile está activado.

No cuesta ninguna llamada extra: la app tira los dados en cada paso (los números están en el log) y la misma llamada al modelo del pase escribe las palabras. Si el modelo omite las palabras que pidió una tirada, ese paso se deja fuera y el log lo dice.

La lista **Rumours** de la tarjeta sigue el mismo ajuste que los eventos: Hints muestra sobre quién es un rumor y cuántos lo oyeron; Everything muestra las palabras, si es verdadero, distorsionado o falso, quién se lo contó a quién y qué oyó cada uno. Un rumor llega a una respuesta como rumor para las personas que lo llevan ("oído como un rumor, no seguro de que sea cierto"); la respuesta de un narrador también se cuenta cuando es distorsionado o falso. Alguien que oyó un rumor verdadero sobre un secreto ahora lo sospecha (ver [[litopys]] "Suspicions and secrets").

## Cartas con noticias

Con **Letters from cards** activado (Characters > More), un personaje que está ausente y participó en un evento local o público, o lleva un rumor, puede escribirte una carta breve sobre ello, con su propia voz (un rumor como chisme). Se aplican los límites habituales de las cartas. Nunca se escribe sobre un evento secreto. Una vez escrita la carta, tu personaje cuenta como que lo sabe en ese chat. Abrir la carta la muestra entera; su **Reply in the chat** abre el chat con la carta citada en la caja de mensaje.

## Noticias en Social

La app Social puede dejar que un personaje creado a partir de una de tus tarjetas de Roleplay cuente a su foro algo que le ocurrió fuera de pantalla, o un rumor que oyó: Social, la pestaña **Life** del perfil, **Hears news from Roleplay**. Roleplay guarda una lista breve de noticias locales y públicas para él (nunca un secreto); Social la lee cuando le permites leer Roleplay.

## Swipes y borrados

Un evento, un nuevo rumor y cada paso de un rumor pertenecen a la respuesta después de la cual ocurrieron. Si regeneras esa respuesta, la nueva versión se escribe sin el evento; si haces swipe o borras esa respuesta, los eventos de esa pasada también se van, de la historia también, y la siguiente pasada vuelve a leer la historia desde la última respuesta que sigue ahí.

Relacionado: [[world-dm]], [[dashboard]], [[litopys]]. Consulta [[litopys]] "Who knows" para ver cómo se muestran los secretos.
