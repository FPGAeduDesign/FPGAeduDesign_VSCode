# barrido-leds-systemverilog · Barrido de LEDs

Ejemplo por defecto de Tang Nano 9K para validar el flujo abierto completo: RTL, FSM, simulación, pines, bitstream y programación.

Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/

Lenguaje: systemverilog. Placa: Tang Nano 9K.

## Qué hace

Los 6 LEDs se llenan desde un extremo, se apagan y se llenan desde el otro, en pasos de 0,15 s:

`100000 110000 111000 111100 111110 111111 000000 000001 000011 000111 001111 011111 111111` y se repite (`111111` → `100000`).

Diseño estructural: `led_sweep_top` solo conecta cuatro bloques.

| Instancia | Módulo | Función |
|---|---|---|
| `u_reset` | `reset_gen` | Reinicio al encender. |
| `u_tick` | `tick_gen` | Divisor de reloj: un pulso cada 0,15 s. |
| `u_fsm` | `sweep_fsm` | FSM `FILL_LEFT` → `ALL_OFF` → `FILL_RIGHT` y la cuenta de LEDs encendidos. |
| `u_leds` | `led_pattern` | Convierte estado y cuenta en el patrón de LEDs; lo invierte porque en esta placa un LED enciende con 0 (`ACTIVE_LOW`). |

## Pruébalo

1. **Diseño → Analizar RTL**: verás `led_sweep_top` con sus cuatro instancias; entra en `u_fsm` y abre **FSM** para ver los tres estados.
2. **Simulación**: ejecuta `led_sweep_tb`. Verifica dos vueltas completas (26 pasos) y termina con `PASS`.
3. Conecta la placa y pulsa **Programar FPGA en SRAM**: el bitstream se genera solo.

Si los LEDs avanzan en sentido contrario al que esperas, el orden físico de `led[0]` … `led[5]` está en `pins.cst`. Para ir más rápido o más lento cambia `STEP_CYCLES` en el Top.
