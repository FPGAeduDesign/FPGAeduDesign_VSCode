// Barrido de LEDs · Tang Nano 9K
// Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/

// Top estructural: solo instancias y cables.
module led_sweep_top #(parameter integer STEP_CYCLES = 4050000) (  // 0,15 s por paso
    input wire clk,
    output wire [5:0] led
);
    wire reset, tick;
    wire [1:0] phase;
    wire [2:0] lit;
    reset_gen u_reset (.clk(clk), .reset(reset));
    tick_gen #(.CYCLES(STEP_CYCLES)) u_tick (.clk(clk), .reset(reset), .tick(tick));
    sweep_fsm #(.N(6)) u_fsm (.clk(clk), .reset(reset), .tick(tick), .phase(phase), .lit(lit));
    led_pattern #(.N(6), .ACTIVE_LOW(1)) u_leds (.phase(phase), .lit(lit), .led(led));  // en esta placa el LED enciende con 0
endmodule
