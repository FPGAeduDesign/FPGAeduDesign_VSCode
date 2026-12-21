module gate_demo (
    input a, b,
    input [3:0] bus_in,
    input clk, reset,
    output and_out,
    output [3:0] bus_out,
    output reg q
);
    assign and_out = a & b;
    assign bus_out = ~bus_in;
    always @(posedge clk) begin
        if (reset) q <= 0;
        else q <= a;
    end
endmodule
