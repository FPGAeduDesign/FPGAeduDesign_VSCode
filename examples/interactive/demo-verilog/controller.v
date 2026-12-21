module controller #(parameter integer TICK_CYCLES = 6750000) (input wire clk, input wire reset, output wire led);
    localparam [1:0] IDLE=0, ACTIVE=1, PAUSE=2;
    reg [1:0] state, next_state;
    integer count = 0;
    wire [1:0] state_view = state;
    always @(posedge clk) begin
        if (reset) begin
            count <= 0;
            state <= IDLE;
        end else if (count == TICK_CYCLES-1) begin
            count <= 0;
            state <= next_state;
        end else count <= count + 1;
    end
    always @* begin
        next_state = state;
        case (state)
            IDLE: next_state = ACTIVE;
            ACTIVE: next_state = PAUSE;
            PAUSE: next_state = IDLE;
            default: next_state = IDLE;
        endcase
    end
    assign led = state == ACTIVE;
endmodule
