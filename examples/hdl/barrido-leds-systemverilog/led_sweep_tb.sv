// Barrido de LEDs · Tang Nano 9K
// Autor: Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/

`timescale 1ns/1ps
// Verifica dos vueltas completas del barrido muestreando tras cada flanco.
module led_sweep_tb;
    localparam integer N = 6;
    localparam integer SEQ = 2 * N + 1;
    localparam ACTIVE_LOW = 1;
    reg clk = 1'b0;
    wire [N-1:0] led;
    reg [N-1:0] last, now, want;
    integer edge_number, k, i, s;

    led_sweep_top #(.STEP_CYCLES(2)) dut (.clk(clk), .led(led));
    always #5 clk = ~clk;

    task expect_step(input integer step);
        begin
            s = step % SEQ;
            want = {N{1'b0}};
            for (i = 0; i < N; i = i + 1)
                if ((s < N && i >= N - s - 1) || (s > N && i < s - N)) want[i] = 1'b1;
        end
    endtask

    initial begin
        $dumpfile("wave.vcd");
        $dumpvars(0, led_sweep_tb);
        @(posedge clk); #1;
        last = ACTIVE_LOW ? ~led : led;
        expect_step(0);
        if (last !== want) $fatal(1, "Patrón inicial incorrecto: %b", last);
        k = 1;
        for (edge_number = 0; edge_number < 400 && k < 2 * SEQ; edge_number = edge_number + 1) begin
            @(posedge clk); #1;
            now = ACTIVE_LOW ? ~led : led;
            if (now !== last) begin
                last = now;
                expect_step(k);
                if (last !== want) $fatal(1, "Paso %0d: se esperaba %b y llegó %b", k, want, last);
                k = k + 1;
            end
        end
        if (k < 2 * SEQ) $fatal(1, "El barrido se detuvo");
        $display("PASS: %0d pasos del barrido verificados", k);
        $finish;
    end
endmodule
