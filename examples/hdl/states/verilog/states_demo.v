`timescale 1ns/1ps
module states_demo (
    input wire clk,
    input wire reset,
    output wire led,
    output wire [1:0] state_view
);
    localparam [1:0] uno = 2'b00, dos = 2'b01, tres = 2'b10;
    reg [1:0] state = uno;
    always @(posedge clk) begin
        if (reset) begin
            state <= uno;
        end else begin
            case (state)
                uno:     state <= dos;
                dos:     state <= tres;
                tres:    state <= uno;
                default: state <= uno;
            endcase
        end
    end
    assign state_view = state;
    assign led = (state == dos);
endmodule
