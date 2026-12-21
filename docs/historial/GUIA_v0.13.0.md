# FPGAeduDesign · Guía v0.13.0

Instala el VSIX de tu sistema desde **Extensiones → ⋯ → Instalar desde VSIX**. Para abrir proyectos, seleccionar Top y programar la placa, consulta la [guía de la v0.12.0](GUIA_v0.12.0.md).

## Simular en milisegundos

| Modo | Dónde se configura | Ejemplo |
|---|---|---|
| Testbench | **Simulación → Configuración → Tiempo máximo** | `1.5 ms`. El simulador termina al alcanzar ese límite o cuando el testbench finaliza. |
| Interactivo | **Simulación → Configuración → Paso** e **Intervalos** | `100 µs` × 32 = `3.2 ms`. El generador coloca los cambios de entrada en los límites de esos intervalos. |

El paso interactivo admite múltiplos de 1 ns hasta 1 ms por intervalo. Selecciona un paso más pequeño para generar pulsos cortos. Un testbench permite definir varios intervalos de reloj o de datos dentro de una ventana larga.

En **Waves** acerca con Ctrl+rueda o con el botón de zoom. Arrastra la barra de tiempo para desplazarte. También puedes usar el desplazamiento horizontal del trackpad o Mayús+rueda. Con toda la simulación encajada, la barra queda desactivada.

Cuando hay muchas transiciones por píxel, un tramo sombreado indica actividad. Acerca para inspeccionar las transiciones individuales. Si el visor alcanza su límite de datos, el icono de vista parcial permite guardar el GHW o VCD completo.

## Editar estímulos en Depuración

1. Selecciona una entrada y abre el menú del lápiz. **Reloj** y **Pulso** actúan sobre entradas de un bit. **Aleatoria** genera un valor por intervalo para una entrada escalar o un bus.
2. Para escribir un bus, haz doble clic en el intervalo. El editor abre en el formato de la señal y permite cambiarlo a binario, hexadecimal, decimal sin signo, decimal con signo u octal. El valor debe caber en el ancho del bus. También puedes arrastrar para aplicar el valor del pincel a varios intervalos.
3. Haz doble clic en el nombre de un bus o usa **Desglosar bits** para ver sus señales de un bit. Los buses amplios se presentan en grupos de hasta 32 bits.

El icono de la barra indica recálculo, error, vista parcial o fuentes actualizadas. Si guardas cambios de HDL mientras tienes una sesión interactiva, pulsa el icono de preparar para continuar. Se reutilizan los estímulos compatibles del mismo módulo.

## RTL y FSM

El número junto a la diagonal de un bus es su ancho. En la vista de interfaz, los rangos que dependen de genéricos se muestran en forma simbólica hasta elaborar el módulo. En **⋯** están el tamaño, la fuente y la exportación de imagen.

El análisis al guardar agrupa cambios en la fuente y pasa a ejecutar después de 180 ms. La duración de la elaboración depende del diseño. En VHDL, algunos registros de estado con valor inicial quedan fuera de la detección automática de Yosys. La vista verifica los registros enumerados con `case` y amplía la detección para ellos cuando corresponde. Con el Top estructural seleccionado, las máquinas de submódulos aparecen en **FSM · n**.
