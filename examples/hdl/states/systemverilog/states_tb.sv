`timescale 1ns/1ps
module states_tb;
    reg clk = 0;
    reg reset = 1;
    wire led;
    wire [1:0] state_view;
    integer edge_number;
    integer expected = 0;
    states_demo dut (.clk(clk), .reset(reset), .led(led), .state_view(state_view));
    always #10 clk = ~clk;
    initial begin
        $dumpfile("wave.vcd");
        $dumpvars(0, states_tb);
        #35 reset = 0;
    end
    initial begin
        for (edge_number = 1; edge_number <= 10; edge_number = edge_number + 1) begin
            @(posedge clk); #1;
            if (reset) expected = 0;
            else expected = (expected + 1) % 3;
            if (state_view !== expected[1:0]) $fatal(1, "Estado incorrecto");
            if (led !== (expected == 1)) $fatal(1, "LED incorrecto");
        end
        $display("PASS: uno, dos, tres; 10 flancos verificados");
        $finish;
    end
endmodule
