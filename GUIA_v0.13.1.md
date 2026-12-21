# FPGAeduDesign · Guía v0.13.1

Instala el VSIX de tu sistema desde **Extensiones → ⋯ → Instalar desde VSIX**. Los pasos de simulación, edición de estímulos y RTL/FSM siguen en la [guía de la v0.13.0](GUIA_v0.13.0.md).

## Desglosar un bus

En **Waves**, pulsa la flecha junto al nombre del bus o haz doble clic en su nombre. El desglose funciona en Testbench e Interactivo, también en paneles estrechos. Un bus de más de 32 bits muestra un selector de grupos en la barra superior. Los bits del testbench se pueden inspeccionar y medir.

## Medir y exportar

Pulsa la etiqueta **A** o **B** sobre la regla para ocultar ese marcador. Pulsa su tiempo en la barra de medición para recuperarlo en la misma posición. Con ambos a la vista, **Δt** muestra la distancia temporal absoluta.

Usa **Exportar imagen** en la barra de Waves y elige **SVG** o **PNG**. La franja inferior recoge los tiempos de los cursores visibles y añade Δt cuando aparecen los dos. En el modo compacto, la imagen lleva el cursor que se está mostrando.
