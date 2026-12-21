// Barrido de LEDs · Tang Nano 9K
// Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/

// FSM del barrido. Con 4 LEDs: 1000 1100 1110 1111 0000 0001 0011 0111 1111 y se repite.
// phase: 01 llenado desde la izquierda, 00 todo apagado, 10 llenado desde la derecha.
module sweep_fsm #(parameter integer N = 6) (
    input wire clk,
    input wire reset,
    input wire tick,
    output wire [1:0] phase,
    output wire [$clog2(N + 1) - 1:0] lit   // LEDs encendidos en el llenado actual
);
    typedef enum logic [1:0] {FILL_LEFT, ALL_OFF, FILL_RIGHT} state_t;
    state_t state, next_state;  // sin valor inicial (lo fija reset): así Yosys la extrae como FSM
    reg [$clog2(N + 1) - 1:0] count = 1;

    always_ff @(posedge clk) begin
        if (reset) begin
            state <= FILL_LEFT;
            count <= 1;
        end else if (tick) begin
            state <= next_state;
            // La cuenta vuelve a 1 al terminar un llenado o al salir de ALL_OFF.
            count <= (state == ALL_OFF || count == N) ? 1 : count + 1'b1;
        end
    end

    always_comb begin
        next_state = state;
        case (state)
            FILL_LEFT: if (count == N) next_state = ALL_OFF;
            ALL_OFF: next_state = FILL_RIGHT;
            FILL_RIGHT: if (count == N) next_state = FILL_LEFT;
            default: next_state = FILL_LEFT;
        endcase
    end

    assign phase = state == FILL_LEFT ? 2'b01 : state == FILL_RIGHT ? 2'b10 : 2'b00;
    assign lit = count;
endmodule
