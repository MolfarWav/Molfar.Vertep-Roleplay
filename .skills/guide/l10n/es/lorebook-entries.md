<!-- source: d4d3ff4bfd39 -->
# Ajustes de una entrada de lorebook

Cada ajuste de una entrada de lorebook y de su libro, en el orden del editor, con su valor por defecto. Úsalo cuando una entrada se activa demasiado, demasiado poco o en el lugar equivocado; [[lorebooks]] explica el conjunto.

Abre una entrada en la pestaña **Entries** de un libro ("Add entry" crea una); los cambios esperan en un borrador hasta que pulses **Save changes** abajo (consulta [[lorebooks]]); un punto ámbar en la lista marca una entrada modificada. En la lista, el icono indica qué hace que se active una entrada: un rayo (siempre activa), un mensaje (cuando se menciona), un cerebro (por significado), una marca roja (una entrada con claves sin claves, que nunca se activa; el chip **Needs attention** muestra solo estas). La línea bajo el título nombra sus claves. **Select several** cambia muchas entradas a la vez.

## La parte superior de la entrada

- **Title** (no se envía) y un interruptor de encendido/apagado.
- "More": "Copy to book", "Duplicate", "Delete entry".
- **Content**: el texto que se envía, con su recuento de tokens. Breve, concreto, un solo tema.
- **When it appears**: "Always on" (cada respuesta; que sean pocas y breves), "When mentioned" (por defecto: cuando una clave está en el chat) o "By meaning" (cuando el chat reciente está cerca en significado; consulta [[memory]]).
- **Keys**: escribe una palabra y luego Enter o una coma; basta una forma base de una palabra ucraniana o rusa. **regex keys** convierte cada clave en una expresión regular (una clave escrita como `/pattern/` ya lo es de todos modos). Una entrada "When mentioned" sin claves nunca se activa.
- **Folder**: solo ordena la lista, nunca cambia cuándo se activa la entrada ([[memory]]).

## Adónde va

- **Position** (por defecto "After character"): "Before character", "After character", "Before examples", "After examples", "Top of author's note", "Bottom of author's note", "In chat at depth". Sin nota del autor, las dos posiciones de la nota entran a profundidad 4. Cuando el preset no tiene sitio para el lore del personaje, esas entradas se suman al final del bloque de sistema.
- **Role** y **Depth**, solo para "In chat at depth": system (por defecto), user o assistant; profundidad 4 por defecto, contada en mensajes desde el final (0 = después del más reciente).
- **Order** (100): más alto va más tarde en su lugar y gana el presupuesto.
- **Ignore budget** (desactivado): siempre se inserta; aun así ocupa espacio.

## Only when…

- **Secondary keys** con una **Logic**: "and any of" (una debe estar, por defecto), "and all of", "but none of", "but not all of" (solo falla cuando están todas). Las claves principales deben coincidir primero. Una entrada que entró "By meaning" sigue necesitando sus claves secundarias.
- **Add condition**: hasta cuatro bloques más, cinco en total, cada uno con su propia regla. Todos deben cumplirse. Ejemplo: claves *castillo*, "but none of" *ruinas*.
- **Chance** (100): la probabilidad de que se active cuando lo haría; se tira una vez por respuesta.
- **Only these speakers**: se activa solo cuando un personaje elegido dice la respuesta; **Exclude them instead** significa "nunca para ellos".
- **Only speakers with these tags**: lo mismo por etiquetas de la tarjeta.
- **Only for these kinds of reply**: normal, continue, impersonate, swipe, regenerate, quiet (peticiones en segundo plano). Ninguna marcada significa todas. Una nueva versión de una respuesta cuenta a la vez como swipe y como regenerate.

## Only in this scene

**Place**, **Who is there**, **Time of day** y **Weather**, tal como los leyó el Dashboard por última vez ([[memory]]).

## Secret

**Not everyone knows this**, **Who knows from the start**, **What the others see**, **They learn it when they hear** y **Or they learn it when this happens**, o **Start from a hidden trait** ([[memory]]).

## Cuánto tiempo se queda

Contado en mensajes del chat.

- **Stays on once it has fired** (desactivado): después de que sus claves hayan coincidido una vez en este chat, la entrada sigue activándose el resto del chat. Necesita claves. Cortar ese mensaje o reemplazarlo con un swipe lo termina. Se salta la probabilidad y el cooldown, no el retraso.
- **Sticky** (0): se queda activa durante este número de mensajes después de activarse, sin nueva tirada de probabilidad.
- **Cooldown** (0): después de activarse, la entrada espera este número de mensajes antes de poder activarse de nuevo; con Sticky, la espera empieza cuando termina el tiempo de Sticky. Tu mensaje y la respuesta son dos mensajes, así que Cooldown 3 se salta la siguiente respuesta. Un swipe o un regenerate de la misma respuesta no cuenta como otra activación. Ejemplo: Sticky 3, Cooldown 5 mantiene el clima de una escena durante tres mensajes y luego descansa cinco.
- **Delay** (0): no se activa hasta que el chat tiene este número de mensajes.

## Grupos y cadenas

- **Group name**: de un grupo solo se activa una entrada por ronda. Las comas ponen una entrada en varios grupos.
- **Weight** (100): el ganador se sortea al azar, ponderado por este valor.
- **Group scoring** ("Book default", "On", "Off"): los miembros cuyas claves coinciden más se quedan en el sorteo.
- **Prioritize in group**: gana sobre el sorteo; entre varias, el Order más bajo. Un miembro que sigue sticky o activo de forma permanente vence a todos.
- **Not triggered by other entries**: la recursión no puede activarla.
- **Does not trigger others**: su texto no se escanea en busca de más claves.
- **Waits for recursion level** (0 = desactivado): se activa solo a partir de esa ronda de recursión.

## Cómo coinciden sus claves

Las tres primeras: "Book default", "On" u "Off".

- **Case sensitive**: la clave debe aparecer exactamente como está escrita: sin formas de la palabra, sin el otro alfabeto ni comprobación de palabra completa. Las claves regex lo ignoran: nunca distinguen mayúsculas.
- **Whole words**: una clave coincide con una palabra completa, no con parte de una más larga.
- **Word forms**: las claves en ucraniano y ruso coinciden con todas las formas; un nombre con mayúscula de cuatro letras o más también coincide en el otro alfabeto.
- **Scan depth** (0 = la del libro): cuántos mensajes recientes lee esta entrada.
- **Also scan**: descripción, personalidad, escenario (de la tarjeta que habla) y persona.
- **Automation id**: se conserva para los libros de SillyTavern; Roleplay no lo ejecuta.

## La pestaña Rules del libro

### Qué lee

- **Scan depth** (4): cuántos de los mensajes más recientes se buscan.
- **Include names** (activado): el escaneo lee "Nombre: texto", así que un nombre puede ser una clave.
- **Whole words** (activado), **Word forms** (activado), **Case sensitive** (desactivado): valores por defecto para sus entradas.
- "If too few entries fire": **Min activations** (0 = desactivado) lee más hacia atrás en el chat hasta que se activan tantas; **Min activations max depth** (0 = todo el chat) limita hasta dónde.

### Cuánto cabe

- **Context %** (25): el espacio empieza en una cuarta parte del contexto del modelo, menos la longitud de su respuesta. Un número más alto lo hace más grande; uno más bajo no lo hace más pequeño.
- **Budget cap** (0 = ninguno): un límite estricto, en caracteres (unos cuatro por token).
- **Overflow alert**: se conserva, pero aún no muestra ningún aviso; What fired lista lo que recortó el presupuesto.

### Orden y cadenas

- **Insertion strategy**: "Character first" (por defecto: los libros de las tarjetas del chat reclaman espacio primero y van primero), "Global first" o "Evenly" (solo cuenta el Order).
- **Group scoring** (desactivado): el valor por defecto para sus entradas.
- **Recursive scan** (activado): en el texto de las entradas activadas se buscan más claves.
- **Max recursion** (2): rondas de escaneo en total, incluida la primera, así que 2 permite que las entradas activen entradas una vez; 0 significa 3.

### Texto envolvente

- **Format template** (en blanco: las entradas entran tal cual): envuelve cada entrada del libro; `{{original}}` marca el texto de la entrada. "Use default" pone `[Relevant lore: {{original}}]`.

Los límites de "By meaning" (cuántas, qué tan cerca) no tienen control aquí; consulta [[memory]].
