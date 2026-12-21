# Prueba de los dos modos

Abre esta carpeta y FPGAedu: HDL Workbench.

1. En Ondas / Archivo testbench ejecuta gate_tb. Debe mostrar PASS.
2. En Estímulos interactivos prepara gate_demo. Marca a y b a 1 y observa and_out.
3. Selecciona bus_in, escribe 0x5 y haz clic en un intervalo: bus_out toma 0xA.
4. El reloj y el reset inicial son estímulos editables. q registra a al flanco ascendente.
5. Señales permite buscar, añadir, insertar, quitar y ordenar sin modificar estímulos.

Este ejemplo prueba simulación; para llevarlo a una placa hay que asignar sus puertos a pines apropiados.
