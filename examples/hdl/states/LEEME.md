# Estados con nombres en Waves

Abre el `.fpgaedudesign.json` de la carpeta VHDL, Verilog o SystemVerilog desde Proyectos → Abrir proyecto HDL. Ejecuta el testbench y añade `state_view` al visor. Con **Auto** o **Estados** verás **uno → dos → tres**. Cambia esa señal a Bin o Hex para comparar su codificación real. Los bancos de pruebas verifican estado y LED durante diez flancos.

VHDL usa un tipo enumerado; SystemVerilog usa `typedef enum`; Verilog usa parámetros y un registro de dos bits. Los tres exponen `state_view`, un espejo digital con codificación explícita 00/01/10. `waveformStates` traduce esos códigos únicamente para presentación. No se adivinan etiquetas a partir de la codificación de Yosys ni se modifican los datos simulados.

GHDL conserva el GHW con el enum nativo. El visor integrado utiliza la representación digital VCD y su espejo `state_view`; no decodifica arbitrariamente todos los tipos del GHW. En Verilog/SystemVerilog el resultado original es VCD. Las claves del mapa pueden ser la ruta completa sin rango (preferida para jerarquías con codificaciones diferentes) o el nombre final de la señal.

Son ejemplos de simulación. El archivo de restricciones empieza vacío: asigna los puertos a pines de tu placa antes de generar un bitstream.
