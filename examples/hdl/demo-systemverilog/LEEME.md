# demo-systemverilog

Lenguaje: systemverilog. Placa: Tang Nano 9K.

Abre **FPGAedu: HDL Workbench**. Analiza el proyecto, abre Esquematico/FSM y pulsa Simular.

La jerarquia tiene demo_top y u_controller. La FSM recorre IDLE, ACTIVE y PAUSE. El testbench usa TICK_CYCLES=2 y verifica 24 flancos. En hardware el valor por defecto equivale a un tick de 0,25 s para el reloj del perfil.

Los pines corresponden al perfil original, no a placas personalizadas. La vista de ondas permite recorrer una traza terminada; no fuerza entradas ni crea breakpoints en el simulador.
