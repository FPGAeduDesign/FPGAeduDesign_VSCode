module demo_top #(parameter integer TICK_CYCLES = 6750000) (input wire clk, output wire led);
    reg reset = 1;
    always @(posedge clk) reset <= 0;
    controller #(.TICK_CYCLES(TICK_CYCLES)) u_controller (.clk(clk), .reset(reset), .led(led));
endmodule
