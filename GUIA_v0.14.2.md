# FPGAeduDesign · Guía v0.14.2

Instala el VSIX de tu sistema desde **Extensiones → ⋯ → Instalar desde VSIX**. La entrega actualiza v0.14.1 bajo la identidad `fpgaedudesign.fpgaedudesign`.

## Compuertas con más entradas

En **Vista → Compacta**, las cadenas privadas de una misma función se reúnen en una compuerta de varias entradas. Su cuerpo se adapta al número de terminales y las conexiones conservan una separación regular. Las primitivas que no se reúnen mantienen su plantilla original.

Una expresión como `f <= (((a and b) and c) or d) and e;` conserva tres etapas: AND de tres entradas, OR de dos y AND de dos. El ajuste se concentra en la AND agrupada. La OR y la AND finales mantienen su ancho, altura y geometría originales.

La disposición del circuito se recalcula para enrutar las conexiones. Para comparar dimensiones entre versiones, utiliza **1:1** en el visor.

## Leer el MUX compacto

El operador muestra sus entradas en filas y los controles en la parte inferior. Se utilizan los nombres reales del proyecto cuando están disponibles. Los controles que pertenecen a un bus conservan sus índices y el sentido de su declaración.

Las condiciones breves se leen dentro del símbolo. Cuando una condición o un nombre es largo, aparece abreviado y el texto completo se consulta al pasar el puntero por su fila o terminal. El ancho de los buses se indica con una marca diagonal y su número de bits junto al terminal; se omite la marca externa duplicada del mismo canal.

| Indicación | Qué representa |
|---|---|
| Binario | El árbol conserva una alternativa para cada combinación completa de sus controles. |
| Prioridad | La agrupación forma una cadena de decisiones en la que las condiciones exteriores tienen precedencia. |
| One-hot | El análisis contiene un multiplexor paralelo con selección one-hot. |
| Condicional | El árbol tiene decisiones que no corresponden a los casos anteriores. |

Las indicaciones describen la estructura del análisis. Las condiciones completas conservan el orden de selección de los elementos agrupados.

## Seguir entradas y controles

Un clic sobre el cable o el terminal resalta la ruta y el punto concreto donde llega al MUX. El color indica la selección realizada en el visor. Los nombres de los otros terminales del bloque siguen siendo legibles.

**Ctrl+clic** o **Ctrl+Enter** consulta el origen HDL de la ruta, con las comprobaciones de proyecto y revisión de v0.14.1. **Esc** o un clic en el fondo limpia el seguimiento y la referencia resaltada. La exportación PNG/SVG conserva la apariencia del dibujo y omite las zonas transparentes de interacción.

## Alcance de la agrupación

Los grupos se limitan a 32 entradas lógicas o a 8 alternativas de datos por MUX. Las conexiones compartidas, los cambios de función y los límites de módulo conservan sus puntos de inspección. Las agrupaciones se aplican a la representación visual del resultado analizado.

Creación, dirección, desarrollo e integración por **Roly Sandro Gutierrez Benito · @rsgb24**, FPGAeduDesign, Cusco, Perú.
