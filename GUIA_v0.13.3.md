# FPGAeduDesign · Guía v0.13.3

La extensión se presenta como **FPGAeduDesign HDL Workbench**, con el identificador `fpgaedudesign.fpgaedudesign`. El editor declarado es `fpgaedudesign` y el autor es Roly Sandro Gutierrez Benito. La ficha de presentación incluye el usuario **@rsgb24**.

## Instalar desde una versión de prueba

Las entregas anteriores usaban `fpgaedudesign.lushay-code-vhdl`. El cambio de nombre técnico crea una identidad de extensión diferente en VS Code.

1. Desactiva o desinstala la entrega anterior desde Extensiones para evitar que ambas registren las mismas vistas y comandos.
2. Instala el VSIX de tu sistema desde **Extensiones → ⋯ → Instalar desde VSIX** y recarga el editor si VS Code lo solicita.
3. En FPGAeduDesign, abre tu archivo `.lushay.json` con **Añadir proyecto → Abrir proyecto existente**. Revisa el Top y la configuración de las herramientas.
4. Analiza de nuevo y prepara tus sesiones de simulación. La selección de proyectos, las ramas desplegadas y los cursores guardados pertenecían al almacenamiento de la identidad anterior.

Los prefijos técnicos de comandos y ajustes permiten que los archivos de proyecto y la configuración existente se interpreten con sus claves actuales.

## Información para Marketplace

El README presenta las capacidades, los primeros pasos, los ejecutables necesarios, la autoría, el soporte y los créditos. Las capturas y los GIF se incorporarán con el material que se prepare para la ficha.

El empaquetado de GitHub Actions comprueba la identidad declarada antes de generar el VSIX. El nombre del propietario de un fork sirve para enlazar su repositorio de origen.

La creación y el control de la cuenta de editor se confirman en el portal de Marketplace. Esta entrega contiene los paquetes para Windows x64 y Linux x64.
