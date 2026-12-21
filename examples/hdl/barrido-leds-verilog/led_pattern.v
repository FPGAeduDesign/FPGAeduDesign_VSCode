// Barrido de LEDs · Tang Nano 9K
// Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/

// Patrón de LEDs: led[N-1] es el primer dígito de la secuencia.
module led_pattern #(parameter integer N = 6, parameter ACTIVE_LOW = 1) (
    input wire [1:0] phase,
    input wire [$clog2(N + 1) - 1:0] lit,
    output wire [N-1:0] led
);
    reg [N-1:0] pattern;
    integer i;
    always @* begin
        pattern = {N{1'b0}};
        for (i = 0; i < N; i = i + 1)
            if ((phase == 2'b01 && i >= N - lit) || (phase == 2'b10 && i < lit)) pattern[i] = 1'b1;
    end
    assign led = ACTIVE_LOW ? ~pattern : pattern;
endmodule
