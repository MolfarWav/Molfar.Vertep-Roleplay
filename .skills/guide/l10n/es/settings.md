<!-- source: 959f0ae9c7f7 -->
# Dónde están los ajustes de Roleplay

Roleplay no tiene una sola página de ajustes para todo. Los ajustes viven cerca de lo que cambian, y dos de ellos están en los Settings principales de Molfar Vertep. Esta página es un buscador.

## Dos Settings, para no mezclar

- **Los Settings principales** de Molfar Vertep (el engranaje de toda la página): modelos y conexiones, respaldos de todo el perfil, actualizaciones. Elige y prueba modelos allí; véase [[vertep:settings]] y [[vertep:models]]. Los modelos marcados con estrella allí aparecen como cambios rápidos en un chat.
- **Roleplay settings**: el botón "Roleplay settings" en el encabezado de Home (en el teléfono, en el menú). Los Settings principales también listan esta app: bajo "Ajustes de las apps", arriba, pulsa la app (allí su nombre es "Vertep") y se abre en esta página. Tiene estas secciones: Appearance, Chat behaviour, Streaming, Themes, Text colours, Custom CSS, Import, My data y Guide. La caja de búsqueda de arriba encuentra ajustes y acciones, también por otras palabras, y salta a la fila. Los deslizadores tienen botones − y + y un restablecer.

Qué hacen las secciones, en breve: Appearance es idioma, fuentes, ancho del chat y avatares; Chat behaviour tiene interruptores en los grupos How I write, What stands under messages, Pictures and the map y More, como enviar con Enter, "Ask before deleting chats", "Character sprites", y "Spell check in the message box" y "Autocorrect in the message box" (ambos desactivados por defecto: el corrector ortográfico subraya las palabras mal escritas y ofrece correcciones, lo que con nombres inventados significa mucho rojo; la autocorrección deja que el teclado cambie palabras, lo que en un teléfono puede chocar con los asteriscos, las comillas y las macros; se aplican al cuadro de mensaje y al editor ampliado); Streaming elige mostrar las respuestas mientras se escriben o al terminar; el Custom CSS escrito se conserva si sales de la sección y muestra "Not applied yet" hasta que lo apliques. Los modelos para el chat y los ayudantes no están aquí: están en **Game setup → Models**, donde cada tarjeta dice qué modelo corre ahora y de dónde sale ("Character writing" sirve a "Structure it", "Fill empty" y la valoración de Soul). Import trae presets, personajes, scripts de regex, lorebooks y chats (un preset de SillyTavern llega con sus listas de opciones como Choices, las explicaciones del autor como notas y sus bloques de "no tocar" bloqueados, y sus variables funcionan como allí, incluso un valor que contiene otras macros; un preset exportado desde Roleplay vuelve con todos sus Choices). Un zip de respaldo se restaura en **My data** (Import tiene un botón que te lleva allí). **Restore** allí primero dice qué hay en el archivo y pregunta. También acepta una carpeta de datos de SillyTavern comprimida, o el zip de "Download Backup" de SillyTavern: entran personajes, lorebooks, presets, personas, grupos y chats (un grupo conserva a sus miembros por el nombre de archivo de sus tarjetas, cuáles están desactivados, cómo responde el grupo y sus propios chats; un miembro cuya tarjeta no está en el zip aparece en las notas de la importación), y la carpeta de sprites de un personaje (`characters/<Name>/joy.png` y similares) se convierte en las imágenes de expresión de ese personaje. Una biblioteca grande se envía en varias partes, una tras otra, y las imágenes que no son tarjetas (fondos, miniaturas) se dejan fuera, al igual que las copias de seguridad de chats, los índices vectoriales, las extensiones instaladas (sus scripts de regex guardados permanecen), los archivos de usuario y las claves. Un solo chat de más de unos 3 MB se indica como no importado: impórtalo por separado con "Chats"; My data guarda una copia de los datos propios de Roleplay como un zip y los restaura (el perfil completo lo guarda el Backup de los Settings principales), tiene **Reset look and settings** abajo, y tiene "Delete files of deleted chats": los chats borrados antes de la versión 4.214.0 dejaron sus registros del Dashboard, del mundo y de los agentes, y este botón dice cuántos hay y los borra para siempre cuando lo confirmas; Guide muestra u oculta los recorridos cortos y "What's new".

## Ajustes que viven en otras partes de Roleplay

- **Dashboard**: su botón "Settings", con pestañas Sensor, Event vocabulary, "What the model sees" y "Tune with Molfar". Véase [[dashboard]].
- **Litopys**: el engranaje "Litopys settings" en la Library. Véase [[litopys]].
- **World DM**: la hoja World en el encabezado del chat y la sección World; "World settings" guarda el DM model. Véase [[world-dm]].
- **Agents**: los tableros Agents y "Agent sets" del Canvas y la pestaña Agents del chat. Véase [[agents]].
- **Prompt y muestreo**: la sección **Presets** (secciones que puedes cambiar, variables, muestreadores y un vistazo a la solicitud final) y el tablero Prompt del Canvas para un chat. El panel Preset de un chat muestra, bajo el nombre del preset, una línea "Works with": las funciones de este chat para las que el preset tiene reglas (Dashboard, Litopys, World DM, dados...), y cuáles están apagadas en este chat.
- **Lo propio de una tarjeta**: sus pestañas del editor, incluidos colores, regex y opciones avanzadas. Véase [[characters]].
- **Lorebooks**: cada libro tiene sus propias reglas (profundidad de escaneo, tope de tamaño, interruptor Global). Véase [[memory]].
- **La Inbox** tiene interruptores por tipo para lo que cuenta como pendiente de ti: el bloque Notices de los ajustes de Litopys (hechos, bloques del retrato, hábitos, misiones, fallos); el de las almas está en los ajustes del Dashboard ("Tell me about proposed souls"). Cada tipo tiene su propio color en los avisos del chat (véase [[litopys]]).

## Tools

La sección **Tools** es una fila de pestañas, agrupadas como Tools for the model (paneles de plugins como Tool Calling), Text and voice y System.

- **Regex**: scripts de buscar y reemplazar que funcionan solo en los lugares que activas. Un script sin flags en la caja Flags reemplaza solo la primera coincidencia (añade `g` para todas las coincidencias; una importación de SillyTavern conserva lo que decía el patrón). Un script que tarda demasiado, o cuyo resultado crecería más allá de unos tres millones de caracteres en un mensaje (un patrón que coincide con una cadena vacía en todas partes, con un envoltorio como su reemplazo), se omite y el texto se muestra tal como estaba.
- **Translation**: proveedor, dos idiomas y un modo de traducción automática; también traduce el chat abierto.
- **Image Generation**: el modelo del chat describe la escena y un modelo de imagen la dibuja. Apagado por defecto. Con el modo interactivo activo, revisas cada prompt primero.
- **TTS**: lee las respuestas en voz alta. Apagado por defecto.
- **Data Bank**: documentos de texto usados para la recuperación ([[memory]]).
- **Backgrounds**: las imágenes detrás de tus chats.
- **MCP**: servidores de herramientas compartidos por el motor. Cada uno empieza apagado en esta app; activa lo que necesites.
- **Plugins**: muestra qué plugins corren detrás de la app y qué puede hacer cada uno. Instalar, habilitar y deshabilitar se hace con el botón Plugins de Molfar Vertep, no aquí.
- **Tool Calling** (en Tools for the model): permite al modelo usar herramientas mientras escribe. Dice Roller y Picture vienen incorporados y quedan apagados hasta que los actives.

También: **Shortcuts** guarda respuestas rápidas, que pueden ejecutarse solas ante eventos; Themes cambia la paleta al instante, Text colours recolorea el habla y la narración, y Custom CSS se aplica al final. Un chat puede tener además su propio CSS: en el chat, el menú **⋮** > **Chat CSS** (en un teléfono: **Menu** > **Looks**). Se muestra mientras escribes, se aplica solo a ese chat y prevalece sobre el Custom CSS global y el CSS de la tarjeta.

Vuelve al [[index]].
