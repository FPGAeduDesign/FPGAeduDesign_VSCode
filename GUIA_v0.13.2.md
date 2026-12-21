# FPGAeduDesign · Guía v0.13.2

Instala el VSIX de tu sistema desde **Extensiones → ⋯ → Instalar desde VSIX**. La [guía de Waves](GUIA_v0.13.1.md) explica el desglose de buses, los cursores y la exportación.

## Quitar y recuperar un proyecto

Pasa el puntero sobre una fila de **Proyectos** y pulsa **× · Quitar proyecto**. Podrás recuperar su entrada con **Añadir proyecto → Abrir proyecto existente**, seleccionando su archivo `.lushay.json`.

Al quitar el proyecto activo se activa otro disponible. Al quitar el último se cierra su sesión de resultados. Las preferencias de simulación del proyecto se recuperan cuando vuelves a abrirlo.

## Explorar la jerarquía

**Diseño** coloca el Top como primera raíz desplegada. Sus hijos muestran la entidad o módulo y, al lado, el nombre de la instancia. Si un módulo aparece varias veces, cada instancia tiene su propia rama. Dentro de cada una se encuentran sus submódulos y sus FSM.

Antes de **Analizar RTL**, el árbol muestra las dependencias declaradas en las fuentes. Tras el análisis, muestra las instancias elaboradas con sus genéricos y bloques generate resueltos. El grupo **Otros diseños** reúne las unidades disponibles para explorar o seleccionar como nuevo Top.

Para cambiar el Top, usa **Seleccionar Top** en la unidad que corresponda o en la fila **Top** del proyecto. Selecciona un módulo para abrir su RTL y una FSM para abrir su diagrama.
