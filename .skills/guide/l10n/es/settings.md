<!-- source: 14d1852848aa -->
# Dónde están los ajustes de Roleplay

Roleplay no tiene una sola página de ajustes para todo. Los ajustes viven cerca de lo que cambian, y dos de ellos están en los Settings principales de Molfar Vertep. Esta página es un buscador.

## Dos Settings, para no mezclar

- **Los Settings principales** de Molfar Vertep (el engranaje de toda la página): modelos y conexiones, respaldos de todo el perfil, actualizaciones. Elige y prueba modelos allí; véase [[vertep:settings]] y [[vertep:models]]. Los modelos marcados con estrella allí aparecen como cambios rápidos en un chat.
- **Roleplay settings**: el botón "Roleplay settings" en el encabezado de Home (en el teléfono, en el menú). Los Settings principales también listan esta app: bajo "Ajustes de las apps", arriba, pulsa la app (allí su nombre es "Vertep") y se abre en esta página. Tiene once secciones: Appearance, Chat Behavior, Streaming, Themes, Prose Colors, Custom CSS, Card tasks, Helper models, Import, Data y Guide. Una caja de búsqueda arriba las filtra.

Qué hacen las secciones, en breve: Appearance es idioma, fuentes, ancho del chat y avatares; Chat Behavior tiene interruptores como enviar al presionar Enter, confirmar eliminaciones y "Spell check in the message box" y "Autocorrect in the message box" (ambos desactivados por defecto: el corrector ortográfico subraya las palabras mal escritas y ofrece correcciones, lo que con nombres inventados significa mucho rojo; la autocorrección deja que el teclado cambie palabras, lo que en un teléfono puede chocar con los asteriscos, las comillas y las macros; se aplican al cuadro de mensaje y al editor ampliado); Streaming elige mostrar las respuestas mientras se escriben o al terminar; Card tasks elige el modelo que usan los ayudantes de tarjetas ("Structure it", "Fill empty") cuando una tarjeta no tiene uno propio; *Helper models* es una lista de solo lectura de cada ayudante de segundo plano (el sensor del Dashboard, la valoración de Soul, "Structure it" y "Fill empty", el DM del World tras las respuestas, la construcción del World, Mientras tanto, Direction, la Library, Letters from cards y los agentes) con el modelo que corre ahora y de dónde sale: su propio ajuste, el sensor del Dashboard, el DM del World, la Library, el modelo del chat o el predeterminado de la app. Un ayudante cuyo campo propio está vacío toma el del siguiente, así que un solo campo puede decidir en qué corren varios ayudantes: el modelo sensor del Dashboard también corre la valoración de Soul, "Structure it", "Fill empty" y los agentes cuando los suyos están vacíos, y el DM del World y Mientras tanto cuando el World no tiene modelo para ellos. Cada fila dice dónde cambiar su modelo. La misma línea, "Model in force: X (from)", aparece bajo el modelo sensor del Dashboard y el modelo de Card tasks; Import trae presets, personajes, lorebooks, chats y un zip de respaldo (un preset de SillyTavern llega con sus listas de opciones como Choices, las explicaciones del autor como notas y sus bloques de "no tocar" bloqueados, y sus variables funcionan como allí, incluso un valor que contiene otras macros; un preset exportado desde Roleplay vuelve con todos sus Choices). "Zip de respaldo" también acepta una carpeta de datos de SillyTavern comprimida, o el zip de "Download Backup" de SillyTavern: entran personajes, lorebooks, presets, personas, grupos y chats (un grupo conserva a sus miembros por el nombre de archivo de sus tarjetas, cuáles están desactivados, cómo responde el grupo y sus propios chats; un miembro cuya tarjeta no está en el zip aparece en las notas de la importación), y la carpeta de sprites de un personaje (`characters/<Name>/joy.png` y similares) se convierte en las imágenes de expresión de ese personaje. Una biblioteca grande se envía en varias partes, una tras otra, y las imágenes que no son tarjetas (fondos, miniaturas) se dejan fuera, al igual que las copias de seguridad de chats, los índices vectoriales, las extensiones instaladas (sus scripts de regex guardados permanecen), los archivos de usuario y las claves. Un solo chat de más de unos 3 MB se indica como no importado: impórtalo por separado con "Chats"; Data exporta y restaura los datos propios de Roleplay como un zip (el perfil completo lo guarda el Backup de los Settings principales); Guide muestra u oculta los recorridos cortos y "What's new".

## Ajustes que viven en otras partes de Roleplay

- **Dashboard**: su botón "Settings", con pestañas Sensor, Event vocabulary, "What the model sees" y "Tune with Molfar". Véase [[dashboard]].
- **Litopys**: el engranaje "Litopys settings" en la Library. Véase [[litopys]].
- **World DM**: la hoja World en el encabezado del chat y la sección World; "World settings" guarda el DM model. Véase [[world-dm]].
- **Agents**: los tableros Agents y "Agent sets" del Canvas y la pestaña Agents del chat. Véase [[agents]].
- **Prompt y muestreo**: la sección **Presets** (secciones que puedes cambiar, variables, muestreadores y un vistazo a la solicitud final) y el tablero Prompt del Canvas para un chat. El panel Preset de un chat muestra, bajo el nombre del preset, una línea "Works with": las funciones de este chat para las que el preset tiene reglas (Dashboard, Litopys, World DM, dados...), y cuáles están apagadas en este chat.
- **Lo propio de una tarjeta**: sus pestañas del editor, incluidos colores, regex y opciones avanzadas. Véase [[characters]].
- **Lorebooks**: cada libro tiene sus propias reglas (profundidad de escaneo, tope de tamaño, interruptor Global). Véase [[memory]].
- **La Inbox** tiene interruptores por tipo para lo que cuenta como pendiente de ti: el bloque Notices de los ajustes de Litopys (hechos, bloques del retrato, hábitos, misiones, fallos); el de las almas está en la pestaña Soul. Cada tipo tiene su propio color en los avisos del chat (véase [[litopys]]).

## Tools

La sección **Tools** es una fila de pestañas, agrupadas como Panels (paneles de plugins como Tool Calling), Text & voice y System.

- **Regex**: scripts de buscar y reemplazar que funcionan solo en los lugares que activas. Un script sin flags en la caja Flags reemplaza solo la primera coincidencia (añade `g` para todas las coincidencias; una importación de SillyTavern conserva lo que decía el patrón). Un script que tarda demasiado, o cuyo resultado crecería más allá de unos tres millones de caracteres en un mensaje (un patrón que coincide con una cadena vacía en todas partes, con un envoltorio como su reemplazo), se omite y el texto se muestra tal como estaba.
- **Translation**: proveedor, dos idiomas y un modo de traducción automática; también traduce el chat abierto.
- **Image Generation**: el modelo del chat describe la escena y un modelo de imagen la dibuja. Apagado por defecto. Con el modo interactivo activo, revisas cada prompt primero.
- **TTS**: lee las respuestas en voz alta. Apagado por defecto.
- **Data Bank**: documentos de texto usados para la recuperación ([[memory]]).
- **Backgrounds**: las imágenes detrás de tus chats.
- **MCP**: servidores de herramientas compartidos por el motor. Cada uno empieza apagado en esta app; activa lo que necesites.
- **Plugins**: muestra qué plugins corren detrás de la app y qué puede hacer cada uno. Instalar, habilitar y deshabilitar se hace con el botón Plugins de Molfar Vertep, no aquí.
- **Tool Calling** (en Panels): permite al modelo usar herramientas mientras escribe. Dice Roller y Picture vienen incorporados y quedan apagados hasta que los actives.

También: **Shortcuts** guarda respuestas rápidas, que pueden ejecutarse solas ante eventos; Themes cambia la paleta al instante, Prose Colors recolorea el habla y la narración, y Custom CSS se aplica al final. Un chat puede tener además su propio CSS: en el chat, **More** > **Chat CSS**. Se muestra mientras escribes, se aplica solo a ese chat y prevalece sobre el Custom CSS global y el CSS de la tarjeta.

Vuelve al [[index]].
