`timescale 1ns/1ps
module demo_tb;
    reg clk = 0;
    wire led;
    integer edge_number;
    integer expected;
    demo_top #(.TICK_CYCLES(2)) dut (.clk(clk), .led(led));
    always #5 clk = ~clk;
    initial begin
        $dumpfile("wave.vcd");
        $dumpvars(0, demo_tb);
        for (edge_number = 1; edge_number <= 24; edge_number = edge_number + 1) begin
            @(posedge clk); #1;
            expected = (((edge_number - 1) / 2) % 3) == 1;
            if (led !== expected[0]) $fatal(1, "LED incorrecto");
        end
        $display("PASS: 24 flancos verificados");
        $finish;
    end
endmodule
