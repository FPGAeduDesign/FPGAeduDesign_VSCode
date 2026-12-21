# FPGAeduDesign · Guía v0.14.1

Instala el VSIX de tu sistema desde **Extensiones → ⋯ → Instalar desde VSIX**. Esta entrega actualiza la v0.14.0 bajo la misma identidad `fpgaedudesign.fpgaedudesign`.

## Compartir una lectura clara del circuito

Las compuertas de varias entradas de **Vista → Compacta** adoptan el cuerpo un 50 % más ancho de la propuesta aprobada. Las conexiones se enrutan hacia los terminales del símbolo ampliado. La selección conserva el color de seguimiento del tema.

## Seguir una ruta e ir al HDL

| Acción | Resultado |
|---|---|
| Clic sobre un cable | Resalta la señal, sus ramas y los bloques conectados. |
| Pasar el puntero sobre el cable | Muestra su nombre, ancho y ayuda de navegación. |
| Ctrl+clic | Consulta la referencia HDL de la ruta, manteniendo el seguimiento visible. |
| Tab y Enter o Espacio | Selecciona una conexión con el teclado. |
| Ctrl+Enter sobre la conexión enfocada | Consulta su referencia HDL. |
| Esc o clic en el fondo | Limpia el seguimiento y la referencia de código resaltada. |

El seguimiento usa el diagrama como indicación principal. El nombre de la señal queda disponible bajo el puntero y para lectores de pantalla.

Una entrada lleva a su declaración. Para una señal generada en el diseño se buscan las asignaciones, registros o instancias que la conducen. Un bit de bus consulta sus propios controladores. Si el bus o la compuerta agrupada conserva varios orígenes, aparece un selector de archivo y línea. Las constantes generadas pueden consultar los usos HDL que conservan referencia.

La consulta comprueba el proyecto, la revisión guardada y los archivos declarados. Si las fuentes cambiaron, guarda y analiza para actualizar las referencias. Cuando el análisis eliminó un origen, la barra de estado lo indica y Output conserva el detalle.

## Elegir la representación

**Interfaz · caja**, **Arquitectura** y **Compacta** están disponibles según el estado del análisis. **Compuertas** aparece cuando aporta un circuito diferente para el módulo actual. Por ejemplo, Arquitectura puede conservar un bloque FSM y Compuertas mostrar su lógica implementada.

En un diseño combinacional donde ambas opciones representan el mismo circuito, el selector conserva Arquitectura. La disponibilidad se vuelve a calcular al analizar y al entrar en otro módulo.

## Avisos y errores actuales

Las consultas de HDL funcionan durante las operaciones que ejecutan herramientas. Los mensajes de una consulta de origen quedan en la barra de estado y en Output. Cambiar de diseño o recibir un nuevo resultado limpia los avisos del contexto anterior.

Un fallo actual de análisis conserva su indicador con **Ver Output** para consultar el diagnóstico. El nuevo intento actualiza ese estado. Las respuestas antiguas de otro proyecto se descartan.

Creación, dirección, desarrollo e integración por **Roly Sandro Gutierrez Benito · @rsgb24**, FPGAeduDesign, Cusco, Perú.
