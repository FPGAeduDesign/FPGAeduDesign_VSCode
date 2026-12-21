# FPGAeduDesign · Guía v0.14.0

Esta versión incorpora **Vista → Compacta** en RTL y la selección de conexiones en los esquemas de arquitectura. Conserva la identidad `fpgaedudesign.fpgaedudesign`, con Roly Sandro Gutierrez Benito como autor y **@rsgb24** en la presentación.

## Instalar

Instala el VSIX de tu sistema desde **Extensiones → ⋯ → Instalar desde VSIX**. La v0.14.0 actualiza la v0.13.3 directamente. Si vienes de una entrega de prueba con otra identidad, sigue la [guía de instalación anterior](GUIA_v0.13.3.md).

## Leer compuertas de varias entradas

Abre un diseño, pulsa **Analizar RTL** y elige **Compacta** en el selector Vista.

Una expresión escalar como `f <= a and b and c;` se representa con una AND de tres entradas cuando los resultados intermedios pertenecen únicamente a esa cadena. La misma agrupación se aplica a OR y XOR. Si la salida del grupo está invertida, el símbolo puede incorporar la burbuja de NAND, NOR o XNOR.

Las señales intermedias declaradas y las conexiones con varios consumidores mantienen sus puntos de inspección. Las operaciones bit a bit entre buses del mismo ancho también se agrupan conservando sus bits. Los cambios de ancho, las reducciones lógicas, los registros, las instancias y las FSM delimitan la agrupación. Cada compuerta reúne hasta 32 entradas.

La opción **Arquitectura** permite consultar la representación por celdas. La vista **Compacta** es una proyección del dibujo y utiliza el resultado del mismo análisis.

## Leer multiplexores anidados

La vista Compacta reúne hasta ocho alternativas de datos de un árbol privado de multiplexores. Cada entrada muestra la condición que la selecciona. Los controles S0, S1 y sucesivos aparecen en la parte inferior del símbolo y se conectan a sus señales.

Por ejemplo, en `q <= c when s1='1' else b when s0='1' else a;`, S0 corresponde al selector exterior `s1` y S1 al selector interior `s0`.

| Entrada | Condición mostrada |
|---|---|
| a | S0=0 S1=0 |
| b | S0=0 S1=1 |
| c | S0=1 |

Las condiciones conservan el orden de decisión de los multiplexores originales. Si el análisis genera un multiplexor paralelo, su símbolo indica **one-hot** y muestra el caso por defecto y las alternativas habilitadas por cada control.

## Seguir una conexión

Pulsa sobre un cable para resaltar esa señal, sus ramificaciones y los elementos conectados. Una etiqueta pequeña dentro del visor muestra el nombre y el ancho. El trazado puede seguir un bit a través de uniones y separaciones de bus, y distingue cables que se cruzan.

También puedes enfocar una conexión con Tab y seleccionarla con Enter o Espacio. **Esc** o un clic en el fondo limpia el seguimiento. Seleccionar un componente recupera su resaltado y el acceso al HDL asociado. Las compuertas agrupadas conservan los orígenes de sus elementos.

La exportación PNG o SVG conserva el resaltado visible del trazado y omite las zonas transparentes usadas para facilitar la selección.

## Alcance

La agrupación trabaja dentro del módulo que estás inspeccionando y conserva los límites de las señales compartidas. En diseños grandes, abre la instancia correspondiente para explorar una sección menor. Los límites de cada grupo evitan símbolos con demasiadas entradas y el motor procesa las solicitudes de esquema en orden.
