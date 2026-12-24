<!-- source: bc29defb4783 -->
# Lorebooks

Un lorebook guarda notas breves sobre un mundo: lugares, personas, reglas, cosas. Cada nota es una **entrada**, y se une a la petición al modelo solo cuando el chat la necesita. Lee esto para construir un mundo o para ver por qué un personaje sabía algo.

Úsalo para hechos estables que solo importan cuando salen a relucir; [[memory]] lo compara con la tarjeta, el Soul, Litopys y el Data Bank.

## Dónde están los libros

La sección **Lorebooks** lista todos los libros. El **+** sobre la lista crea un libro vacío, uno con Molfar o importa un archivo; el embudo conserva solo libros globales, propios, compartidos o sin enlazar. Un libro abierto tiene las pestañas **Entries**, **Rules** (sus ajustes) y **Used by** (sus tarjetas). Los libros de una tarjeta están en su pestaña **Lorebook** del editor de tarjetas; en un chat, **Backstage** los abre sobre el chat.

**Guardar.** Un libro se guarda igual que una tarjeta. Mientras algo no esté guardado, aparece abajo una barra con **Save changes**: una sola barra para todo el libro, sus entradas y sus reglas. **Show changes** muestra cada entrada modificada, nueva o eliminada, con lo que era antes y lo que es ahora, y **Put back** devuelve solo esa. **Discard** descarta todo, y **Bring them back** deshace eso. Si abres otro libro o sales, te pregunta primero. Export guarda el libro tal como está almacenado, así que también pregunta por los cambios sin guardar.

## Cómo llega un libro a un chat

Un chat lee juntos:

- todos los libros con el interruptor **Global** activado;
- el libro propio de la tarjeta y los libros que enlaza (pestaña **Lorebook**: "Add a book…", "New book", "Replace…", "Unlink");
- en un grupo, los libros propios del grupo (pestaña **Lore**) y los libros de los miembros, según diga **Members' books**: "All members' books" (por defecto), "Only the speaker's books" o "None of the members' books";
- los libros de tu persona (su pestaña **Lorebooks**);
- el libro del mundo del chat, escrito por el World DM ([[world-dm]]); no está en la lista de Lorebooks.

El tablero de prompts puede desactivar un libro para un chat ([[canvas]]). Varios libros comparten un mismo espacio en el prompt, y el **Scan depth** más grande entre ellos vale para todos. Una tarjeta exportada se lleva su propio libro, no los enlazados.

## Cómo entra una entrada

1. **Escaneo.** Antes de cada respuesta la app lee los mensajes más recientes (**Scan depth**, 4 por defecto; los ocultos se saltan) y el mensaje que envías. **Include names** añade los nombres de quienes hablan; la nota del autor se suma con su interruptor "Include in World Info scan".
2. **Claves.** Una entrada **When mentioned** se activa cuando una de sus claves está en ese texto, como palabra completa por defecto. Una clave en ucraniano o ruso coincide con todas las formas de su palabra (las palabras de tres letras o menos, solo tal como están escritas), y un nombre con mayúscula también coincide en el otro alfabeto: *Kael* encuentra «Каел». Una clave de varias palabras las necesita juntas, en orden.
3. **Condiciones.** Las claves secundarias, la probabilidad, quién habla, la escena y los temporizadores aún pueden retenerla ([[lorebook-entries]]).
4. Las entradas **Always on** van en cada respuesta; las entradas **By meaning** se activan cuando el chat está cerca en significado, con un modelo de embeddings ([[memory]]).
5. **Recursión.** Con **Recursive scan** activado (por defecto), también se escanea el texto de las entradas activadas, así que una entrada puede traer otra.
6. **Espacio.** Las entradas comparten un presupuesto, más o menos una cuarta parte del contexto del modelo. Un **Order** más alto reclama espacio primero; una entrada que no cabe se deja fuera, mientras que una más corta aún puede caber. **Ignore budget** entra siempre.
7. **Colocación.** Cada entrada va a su **Position**; dentro de un mismo lugar, el Order más bajo va primero.

## Ver qué se activó

**What fired** (el menú **Story** de la cabecera del chat) muestra qué entró en la última respuesta, qué se retuvo y por qué ([[memory]]). En un libro, **Test triggers** comprueba un mensaje pegado ("Use chat" toma prestados los temporizadores y la tarjeta de un chat); **Active in the open chat**, en el menú "More" de la lista de libros, comprueba el chat abierto. Ambos leen solo claves y nunca tiran la probabilidad.

## Importar, exportar, traducir

La importación acepta los archivos propios de la app y los archivos World Info de SillyTavern; las entradas sin texto se saltan. Export (el ⋮ sobre la lista, o en el libro) guarda un libro, o todos en un zip, en el formato de la app con Global desactivado. **Translate this lorebook** (el menú "More" del libro) conserva las claves antiguas junto a las nuevas.

## Molfar y tus libros

**+**, **Create with Molfar** sobre la lista de libros construye un libro contigo. Molfar también puede añadir, cambiar y borrar entradas, crear un libro y enlazarlo. Muestra ese cambio en su chat y solo escribe cuando pulsas **Apply**; para un libro compartido, la tarjeta del cambio indica cuántas otras tarjetas, grupos, personas y chats alcanza. Deshacer también pregunta. El libro del mundo de un chat se edita en la pestaña World. Un trabajo grande, como un mundo entero, puede escribirlo directamente en el archivo; su respuesta dice qué cambió. Consulta [[characters]], [[vertep:molfar]].
