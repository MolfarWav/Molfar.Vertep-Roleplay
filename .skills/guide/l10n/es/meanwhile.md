<!-- source: c09bca66bc64 -->
# Mientras tanto: la vida fuera de pantalla

Mientras tanto permite que las personas que no están en la escena hagan cosas mientras la historia continúa: Bram vende un caballo en el puerto, Ada esconde el libro de cuentas, un frente se acerca un paso más a su objetivo. Es una versión de prueba, desactivada por defecto.

## Dónde está

En el chat: **Tools** en el encabezado y luego **Meanwhile** (la estrella a su lado lo fija al encabezado). En un teléfono: **Menu** y luego la casilla **Meanwhile**. Un punto rosa significa que una noticia entra en la siguiente respuesta o espera tu sí.

También está en el Dashboard: un bloque **Meanwhile** en el Dashboard abierto y la última caja de la pestaña **Quests**. En el Dashboard abierto, el **Side panel** tiene una píldora **Meanwhile**: púlsala y el bloque se fija junto al chat, púlsala otra vez y desaparece (al principio no está fijado). En un teléfono, la barra del Dashboard sobre el chat muestra un pequeño reloj de arena mientras una noticia está en camino. La hoja del World DM y la página World del chat tienen una casilla que abre la misma ventana.

## Cómo activarlo

Abre la ventana y activa "Let people off screen act". El interruptor es para todos los chats. Necesita que el **Dashboard** esté activado, porque Mientras tanto lee las escenas de él, y necesita a alguien que actúe: una tarjeta de personaje que no esté en la escena, o una persona en el libro del DM del World.

## Cuándo se ejecuta

Una pasada se ejecuta después de una respuesta cuando han llegado al menos dos respuestas nuevas y o bien comenzó una escena nueva o el reloj de la historia avanzó seis horas. Una escena nueva solo minutos después espera hasta que haya pasado alrededor de una hora de historia desde la última pasada: nadie fuera de pantalla ha tenido tiempo de hacer nada. Cuando el reloj no marca tiempo, o apenas avanza durante 24 respuestas, la escena cuenta de todos modos. Una pasada es una llamada al modelo. Usa su propio modelo si le configuras uno (**Settings** en la ventana, **Meanwhile model**); si no, el del DM del World, el del sensor del Dashboard, el de la Library, el del chat, el de la app. La ventana dice cuál. "Run a pass now" ejecuta una de inmediato.

Una pasada pide hasta tres eventos pequeños. Lee el día y la hora de la historia, las últimas líneas de la escena, el capítulo más reciente, los hilos abiertos del Dashboard, los frentes y, de cada persona, dónde la dejó el World DM por última vez, qué quiere, sus vínculos más cercanos y adónde la llevó un evento anterior, para que un evento la haga avanzar en lugar de repetir el momento en que se quedó. La app comprueba cada uno: las personas deben ser personas que el chat conoce, nunca tu personaje y nunca alguien que esté en la escena, y los efectos deben venir de una lista corta. Una persona cuyo nombre parece otra grafía de tu personaje (tu nombre de pila con apellido, una forma corta de él) tampoco actúa, y el registro la nombra. Un evento además debe estar escrito en el alfabeto de la historia y no puede decir lo que hace tu personaje o alguien de la escena. Un evento que falla una comprobación se descarta por completo, y el registro dice por qué. Un evento que vuelve a decir lo que un evento anterior sobre la misma persona ya dijo también se descarta («repeats an earlier event»). Si un modelo no responde nada, o se detiene a mitad de su respuesta, la pasada lo intenta una vez más con más margen; una pasada que falla espera diez minutos.

## Qué muestra la ventana

- **What this window shows**: Nothing (solo que algo pasó), Hints (quién y dónde) o Everything. Por defecto es Hints, para que no se te arruine la historia.
- **Now**: la noticia en camino, luego **Off screen so far**, los eventos según lo que permita ese ajuste. Pulsa uno para ver cómo puede llegar hasta ti y qué puedes hacer con él. "2 of 3" significa que el evento arrastra uno anterior.
- **Rumours**, **Settings** y **Log**. El registro tiene cada pasada (por qué se ejecutó, cuántos eventos ofreció el modelo, cuántos se conservaron y por qué se descartaron los demás) y cada noticia: quién la trajo, por qué, los dados y si la respuesta la contó.

## Cómo te llega la noticia

Antes de cada respuesta la app busca una noticia que pueda llegar ahora a la escena, y toma como máximo una. Elige el modo ella misma:

- alguien de la escena participó en ella o la vio, y la saca a colación;
- alguien de la escena oyó el rumor y lo pasa;
- un rumor corre por este mismo lugar, o por un grupo de aquí, y lo oyes por casualidad;
- ocurrió en este mismo lugar, y se encuentra una huella de ello;
- alguien que te conoce está lejos y te avisa: una llamada, un mensaje, una carta;
- un evento público se comenta cerca.

La respuesta recibe una nota breve con la noticia y el modo, en la parte del prompt "News from off screen". Después de la respuesta, el sensor del Dashboard dice si tu personaje se enteró (es una línea más en la lectura que hace de todos modos, sin llamada extra). Si la respuesta no la contó, la noticia tiene un intento más, y después se queda fuera de pantalla. Una noticia que nadie pudo traer durante 40 respuestas se suelta.

**News in the scene** (Settings) fija la frecuencia: **Usual** deja al menos 3 respuestas entre dos noticias, y entonces cada respuesta tiene 60 de 100 de probabilidad; **Rare** son 8 respuestas y 40 de 100; **Never** lo deja a los personajes, que aún pueden recordar lo que saben. Si nombras o preguntas por alguien de quien trata la noticia, llega sin dados. Durante una pelea o una escena íntima la noticia espera. Un evento secreto nunca llega por sí solo.

Lo que puedes hacer con una noticia, en la ventana o en el bloque del Dashboard:

- **Pull into the scene**: entra en la siguiente respuesta, con dados o sin ellos. Esta es la única forma en que llega un evento secreto.
- **Leave off screen**: no se vuelve a traer. **Undo my choice** revierte cualquiera de las dos.
- **Remove**: sale de la historia con sus rumores; el aviso tiene Undo. Lo que el World DM y el Dashboard ya contaron se queda.
- Con **Ask me first** activado, la noticia espera hasta que pulses **Yes, into the scene**.

Una respuesta que contó una noticia tiene un pequeño botón de **reloj de arena** al final de sus botones. Púlsalo para ver la noticia, abrir la ventana o **Write it without the news**: la respuesta se regenera y la noticia vuelve a esperar.

Para dejar la nota fuera solo en un chat, desactiva "News from off screen" en el Prompt board ([[canvas]]).

## Qué les hacen los eventos a la historia

Cada evento conservado se convierte en un recuerdo de las personas a las que les ocurrió y de quienes lo vieron: nunca tu personaje. Un evento que nadie oculta también llega a otros por sí solo. Alguien que entra en la escena después de que ocurrió se ha enterado: un evento público en cualquier parte, uno local cuando la escena está en el mismo lugar del evento. Alguien que ha estado contigo todo el tiempo, no.

Llega a una respuesta por las reglas habituales del registro de la historia ([[litopys]]): cuando habla una de esas personas, o una de ellas está en la escena. En una respuesta de la tarjeta de un solo personaje, lo que saben las demás personas de la escena (las que no tienen tarjeta propia) llega como nota aparte que dice que es de ellos y no del personaje; lo que guardan en secreto se queda fuera. Alguien que lo sabe puede entonces sacarlo a colación, insinuarlo o actuar en consecuencia; los demás no. Un evento secreto también se marca como "kept secret", así que a una respuesta de grupo se le dice quién lo guarda. Los eventos no se copian en los Facts de la Library: se leen del archivo de Meanwhile para cada respuesta, así que no cuesta nada conservarlos y se van con el swipe. El panel "What fired" del prompt los lista como cualquier hecho.

Si desactivas Mientras tanto, los eventos dejan de llegar a las respuestas de inmediato.

## Qué cambian los eventos

Un evento puede tener efectos, y con **Events change the world** activado (lo está mientras Mientras tanto está activo) cuentan. El reloj de un front avanza un paso. Dos personas se acercan, se enfrían o se distancian, y las relaciones entre personajes del Dashboard lo reflejan; un lado que fijas a mano sigue siendo tuyo. Alguien que se mudó aparece en el nuevo lugar en la siguiente pasada, hasta que la historia lo muestre de nuevo. Una persona a la que un evento tocó conserva el ánimo que le dejó: cuando vas a ella, o la nombras en tu mensaje, la respuesta sabe cómo está y qué lo causó (en un evento secreto, solo que se guarda algo). El World DM lee lo que ocurrió fuera de escena en su siguiente turno: actualiza los registros de las personas a las que tocó y puede dejar que la noticia llegue a la escena por una llamada, un mensaje o una conversación. Nunca se le cuenta un evento secreto.

El World DM y el Dashboard cuentan cada evento una vez, en la lectura que hacen de todos modos, así que no hay una llamada extra al modelo. Bajo Everything la ventana lista los efectos debajo de cada evento y dice "counted at the next reading" mientras uno espera. Los eventos de antes de que activaras esto no se cuentan.

## Planes propios fuera de escena

Con **Own plans** activado en los ajustes del Dashboard ([[dashboard]]), una pasada puede mover el plan de alguien que está lejos. La app elige a una persona con un plan propio abierto y tira de 1 a 100: hasta 50 el siguiente paso sale bien, hasta 75 encuentra problemas, por encima de eso no sale nada esta vez. El modelo escribe el paso como uno de los eventos y dice qué pretende hacer la persona a continuación; el plan en el Dashboard toma eso como su nuevo siguiente paso, y el reloj de un plan a largo plazo avanza cuando el paso salió bien. Un plan sobre tu personaje nunca se mueve de esta manera. El registro muestra de quién era el plan, la tirada y el resultado. El interruptor **People follow their own plans** lo desactiva.

## Encuentros fuera de escena

Cuando los eventos han dejado a dos personas ausentes en el mismo lugar, la app elige una pareja así por pasada y tira de 1 a 100: hasta 60 se encuentran. El modelo escribe el encuentro como uno de los eventos, y las noticias pueden pasar entre ellos a partir de entonces. El registro muestra quiénes, dónde, la tirada y si se encontraron. El interruptor **People meet off screen** lo desactiva.

## Acuerdos

«Vendré mañana a las ocho» se guarda. Con **People keep agreements** activado (lo está mientras Meanwhile está activo), el sensor del Dashboard anota quién acordó con quién, sobre qué, dónde y cuándo. Necesita un día o una hora que ambas partes aceptaran; «algún día» y un deseo no son acuerdos. Cuando el reloj de la historia llega a ese momento, a la respuesta se le dice qué ocurre. La app tiró cuando se hizo el acuerdo: hasta 70 la persona lo cumple a tiempo, hasta 85 llega tarde entre 15 y 57 minutos, hasta 94 llega aviso de que se cancela, por encima de eso lo olvida. Si la historia salta muy por delante de la hora, a la respuesta se le dice cómo fue. No hay llamada extra al modelo, y funciona con el World DM apagado. En el modo rápido del sensor (**Fast: inside the story reply**) los acuerdos no se registran.

La lista está en el Dashboard, bajo **Quests**, en la caja **Agreements**. **Call off** quita uno, con Undo; **Show past** lista los anteriores con cómo fue cada uno y su tirada. La tirada de uno que aún espera no se muestra, para que no arruine la historia. Un deslizamiento de la respuesta donde acordaron retira el acuerdo.

## En el diario del Dashboard

En el Dashboard ancho, el **Journal** de un personaje tiene una sección **Off screen (Meanwhile)** con los eventos que le ocurrieron a ese personaje, del más reciente al más antiguo, hasta donde lo permita el ajuste de la ventana: solo dónde y cuándo con Hints, el texto con Everything, y nada con Nothing. Solo lee el archivo de Meanwhile; no escribe nada en el Dashboard, así que se va con un swipe y no necesita ningún ajuste extra.

## Rumores

Mientras Meanwhile está activado, la gente también transmite lo que ha oído. Un rumor parte de un evento fuera de pantalla o de un hecho que algunas personas guardan (un secreto en el registro de la historia), contado por un testigo u otra persona que estuvo allí, no por la persona de quien trata, y solo mientras no está en la escena. Puede ser verdadero, distorsionado (un detalle cambiado) o falso. En cada pasada, una persona que lleva un rumor puede contárselo a alguien con quien está ligada (estuvieron juntos en un evento, están en el mismo lugar, tienen una relación en el Dashboard o conocen el mismo hecho), y en el camino puede cambiar. Cada oyente conserva la versión que oyó. A las personas que estuvieron allí no se les cuenta. Un rumor que nadie transmite durante un tiempo se desvanece. El interruptor **Rumours spread** en Settings desactiva esto; está activado mientras Meanwhile está activado.

Un rumor también puede circular por todo un grupo o por un lugar. Una vez por pasada, alguien que lo lleva puede contárselo a todos los de allí: la probabilidad es de 55 de 100 para algo público y de 35 de 100 para algo local. A partir de entonces, la gente de ese grupo o lugar lo sabe. Quienes llegan después también lo oyen, y uno de ellos puede seguir transmitiéndolo, también a otro grupo al que pertenezca. Cuando vas a ese lugar, puedes oírlo por casualidad, aunque no haya nadie que conozcas. Un secreto nunca circula de esta manera, y la persona de quien trata el rumor no lo oye.

Los grupos y los lugares salen de los registros del World DM. Alguien pertenece a uno cuando su registro lo nombra, cuando el registro de ese grupo o lugar lo nombra a él, o cuando un evento lo dejó en ese lugar. La etiqueta de una tarjeta "group: Name" también sirve. El interruptor **Rumours go round groups and places** de Settings lo desactiva; la línea que hay debajo dice cuántos tiene este chat.

No cuesta ninguna llamada extra: la app tira los dados en cada paso (los números están en el log) y la misma llamada al modelo del pase escribe las palabras. Si el modelo omite las palabras que pidió una tirada, ese paso se deja fuera y el log lo dice.

La pestaña **Rumours** sigue el mismo ajuste que los eventos: Hints muestra sobre quién es un rumor, cuántos lo oyeron y qué grupos y lugares hablan de él; Everything muestra las palabras, si es verdadero, distorsionado o falso, quién se lo contó a quién y qué oyó cada uno. Un rumor llega a una respuesta como rumor para las personas que lo llevan ("oído como un rumor, no seguro de que sea cierto"); la respuesta de un narrador también se cuenta cuando es distorsionado o falso. Alguien que oyó un rumor verdadero sobre un secreto ahora lo sospecha (ver [[litopys]] "Suspicions and secrets").

## Cartas con noticias

Con **Letters from cards** activado (Characters > More), un personaje que está ausente y participó en un evento local o público, o lleva un rumor, puede escribirte una carta breve sobre ello, con su propia voz (un rumor como chisme). Se aplican los límites habituales de las cartas. Nunca se escribe sobre un evento secreto. Una vez escrita la carta, tu personaje cuenta como que lo sabe en ese chat. Abrir la carta la muestra entera; su **Reply in the chat** abre el chat con la carta citada en la caja de mensaje.

## Noticias en Social

La app Social puede dejar que un personaje creado a partir de una de tus tarjetas de Roleplay cuente a su foro algo que le ocurrió fuera de pantalla, o un rumor que oyó: Social, la pestaña **Life** del perfil, **Hears news from Roleplay**. Roleplay guarda una lista breve de noticias locales y públicas para él (nunca un secreto); Social la lee cuando le permites leer Roleplay.

## Swipes y borrados

Un evento, un nuevo rumor y cada paso de un rumor pertenecen a la respuesta después de la cual ocurrieron. Si regeneras esa respuesta, la nueva versión se escribe sin el evento; si haces swipe o borras esa respuesta, los eventos de esa pasada también se van, de la historia también, y la siguiente pasada vuelve a leer la historia desde la última respuesta que sigue ahí.

Relacionado: [[world-dm]], [[dashboard]], [[litopys]]. Consulta [[litopys]] "Who knows" para ver cómo se muestran los secretos.
