// Barrido de LEDs · Tang Nano 9K
// Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/

// Divisor de reloj: tick = 1 durante un ciclo cada CYCLES ciclos.
module tick_gen #(parameter integer CYCLES = 4050000) (input wire clk, input wire reset, output wire tick);
    reg [$clog2(CYCLES + 1) - 1:0] count = 0;
    always_ff @(posedge clk)
        if (reset || count == CYCLES - 1) count <= 0;
        else count <= count + 1'b1;
    assign tick = !reset && count == CYCLES - 1;
endmodule
