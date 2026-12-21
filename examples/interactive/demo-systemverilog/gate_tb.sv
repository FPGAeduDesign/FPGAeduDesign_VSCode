`timescale 1ns/1ps
module gate_tb;
    reg a=0,b=0,clk=0,reset=1;
    reg [3:0] bus_in=4'b0101;
    wire and_out,q;
    wire [3:0] bus_out;
    gate_demo dut(a,b,bus_in,clk,reset,and_out,bus_out,q);
    always #5 clk=~clk;
    initial begin
        $dumpfile("wave.vcd");
        $dumpvars(0,gate_tb);
        b=1; #12; reset=0; a=1; #10;
        if(and_out!==1 || bus_out!==4'b1010 || q!==1) $fatal(1,"fallo de salida");
        a=0; #10;
        if(and_out!==0 || q!==0) $fatal(1,"fallo de registro");
        $display("PASS: entradas, bus y registro"); $finish;
    end
endmodule
