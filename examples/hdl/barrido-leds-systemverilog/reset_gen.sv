// Barrido de LEDs · Tang Nano 9K
// Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/

// Reinicio al encender: reset = 1 solo durante el primer ciclo de reloj.
module reset_gen (input wire clk, output reg reset);
    initial reset = 1'b1;
    always_ff @(posedge clk) reset <= 1'b0;
endmodule
