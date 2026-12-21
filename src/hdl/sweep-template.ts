import { Board } from './model';

/**
 * Default example of a board with several LEDs: a smooth LED sweep driven by a three-state FSM.
 * With 4 LEDs the sequence is 1000 1100 1110 1111 0000 0001 0011 0111 1111 and it repeats.
 * It exercises the whole open-source flow: RTL, FSM, self-checking testbench, pins, bitstream and programming.
 */
export const SWEEP_AUTHOR = 'Roly S. Gutierrez Benito · FPGAeduDesign · https://rsgbmint.github.io/en/';

/** Leaf modules first: the VHDL compile order of includedFiles. */
export const SWEEP_MODULES = ['reset_gen', 'tick_gen', 'sweep_fsm', 'led_pattern', 'led_sweep_top'];

export function sweepSources(board: Board, language: 'vhdl' | 'verilog' | 'systemverilog'): Record<string, string> {
    const n = board.leds!.length, step = Math.max(1, Math.round(board.frequency * 1000000 * 0.15));
    const low = Boolean(board.ledsActiveLow);
    return language === 'vhdl' ? vhdl(n, step, low, board.label) : verilog(n, step, low, board.label, language === 'systemverilog');
}

export function sweepConstraints(board: Board): string {
    const lines = [`// ${board.label}: reloj de ${board.frequency} MHz y ${board.leds!.length} LEDs${board.ledsActiveLow ? ' (encienden con 0)' : ''}.`,
        `IO_LOC "clk" ${board.clock};`, ...(board.clockStandard ? [`IO_PORT "clk" IO_TYPE=${board.clockStandard};`] : [])];
    board.leds!.forEach((pin, index) => {
        lines.push(`IO_LOC "led[${index}]" ${pin};`);
        if (board.ledStandard) { lines.push(`IO_PORT "led[${index}]" IO_TYPE=${board.ledStandard};`); }
    });
    return lines.join('\n') + '\n';
}

export function sweepReadme(name: string, board: Board, language: string): string {
    const n = board.leds!.length, on = '1'.repeat(n), off = '0'.repeat(n);
    const left = Array.from({ length: n }, (_, k) => '1'.repeat(k + 1) + '0'.repeat(n - k - 1));
    const right = Array.from({ length: n }, (_, k) => '0'.repeat(n - k - 1) + '1'.repeat(k + 1));
    return `# ${name} · Barrido de LEDs

Ejemplo por defecto de ${board.label} para validar el flujo abierto completo: RTL, FSM, simulación, pines, bitstream y programación.

Autor: ${SWEEP_AUTHOR}

Lenguaje: ${language}. Placa: ${board.label}.

## Qué hace

Los ${n} LEDs se llenan desde un extremo, se apagan y se llenan desde el otro, en pasos de 0,15 s:

\`${left.join(' ')} ${off} ${right.join(' ')}\` y se repite (\`${on}\` → \`${left[0]}\`).

Diseño estructural: \`led_sweep_top\` solo conecta cuatro bloques.

| Instancia | Módulo | Función |
|---|---|---|
| \`u_reset\` | \`reset_gen\` | Reinicio al encender. |
| \`u_tick\` | \`tick_gen\` | Divisor de reloj: un pulso cada 0,15 s. |
| \`u_fsm\` | \`sweep_fsm\` | FSM \`FILL_LEFT\` → \`ALL_OFF\` → \`FILL_RIGHT\` y la cuenta de LEDs encendidos. |
| \`u_leds\` | \`led_pattern\` | Convierte estado y cuenta en el patrón de LEDs${board.ledsActiveLow ? '; lo invierte porque en esta placa un LED enciende con 0 (\`ACTIVE_LOW\`)' : ''}. |

## Pruébalo

1. **Diseño → Analizar RTL**: verás \`led_sweep_top\` con sus cuatro instancias; entra en \`u_fsm\` y abre **FSM** para ver los tres estados.
2. **Simulación**: ejecuta \`led_sweep_tb\`. Verifica dos vueltas completas (${2 * (2 * n + 1)} pasos) y termina con \`PASS\`.
3. Conecta la placa y pulsa **Programar FPGA en SRAM**: el bitstream se genera solo.

Si los LEDs avanzan en sentido contrario al que esperas, el orden físico de \`led[0]\` … \`led[${n - 1}]\` está en \`pins.cst\`. Para ir más rápido o más lento cambia \`STEP_CYCLES\` en el Top.
`;
}

function vhdl(n: number, step: number, low: boolean, label: string): Record<string, string> {
    const header = `-- Barrido de LEDs · ${label}\n-- Autor: ${SWEEP_AUTHOR}\n`;
    const lib = 'library ieee;\nuse ieee.std_logic_1164.all;\n';
    return {
        'reset_gen.vhd': `${header}${lib}
-- Reinicio al encender: reset = '1' solo durante el primer ciclo de reloj.
entity reset_gen is
    port (clk : in std_logic; reset : out std_logic);
end entity;

architecture rtl of reset_gen is
    signal held : std_logic := '1';
begin
    process(clk) begin
        if rising_edge(clk) then held <= '0'; end if;
    end process;
    reset <= held;
end architecture;
`,
        'tick_gen.vhd': `${header}${lib}
-- Divisor de reloj: tick = '1' durante un ciclo cada CYCLES ciclos.
entity tick_gen is
    generic (CYCLES : positive := ${step});
    port (clk : in std_logic; reset : in std_logic; tick : out std_logic);
end entity;

architecture rtl of tick_gen is
    signal count : natural range 0 to CYCLES - 1 := 0;
begin
    process(clk) begin
        if rising_edge(clk) then
            if reset = '1' or count = CYCLES - 1 then count <= 0; else count <= count + 1; end if;
        end if;
    end process;
    tick <= '1' when count = CYCLES - 1 and reset = '0' else '0';
end architecture;
`,
        'sweep_fsm.vhd': `${header}${lib}
-- FSM del barrido. Con 4 LEDs: 1000 1100 1110 1111 0000 0001 0011 0111 1111 y se repite.
-- phase: "01" llenado desde la izquierda, "00" todo apagado, "10" llenado desde la derecha.
entity sweep_fsm is
    generic (N : positive := ${n});
    port (
        clk, reset, tick : in std_logic;
        phase : out std_logic_vector(1 downto 0);
        lit : out natural range 0 to N   -- LEDs encendidos en el llenado actual
    );
end entity;

architecture rtl of sweep_fsm is
    type state_t is (FILL_LEFT, ALL_OFF, FILL_RIGHT);
    signal state : state_t := FILL_LEFT;
    signal next_state : state_t;
    signal count : natural range 1 to N := 1;
begin
    process(clk) begin
        if rising_edge(clk) then
            if reset = '1' then
                state <= FILL_LEFT;
                count <= 1;
            elsif tick = '1' then
                state <= next_state;
                -- La cuenta vuelve a 1 al terminar un llenado o al salir de ALL_OFF.
                if state = ALL_OFF or count = N then count <= 1; else count <= count + 1; end if;
            end if;
        end if;
    end process;

    process(all) begin
        next_state <= state;
        case state is
            when FILL_LEFT => if count = N then next_state <= ALL_OFF; end if;
            when ALL_OFF => next_state <= FILL_RIGHT;
            when FILL_RIGHT => if count = N then next_state <= FILL_LEFT; end if;
        end case;
    end process;

    phase <= "01" when state = FILL_LEFT else "10" when state = FILL_RIGHT else "00";
    lit <= count;
end architecture;
`,
        'led_pattern.vhd': `${header}${lib}
-- Patrón de LEDs: led(N - 1) es el primer dígito de la secuencia.
entity led_pattern is
    generic (N : positive := ${n}; ACTIVE_LOW : boolean := ${low ? 'true' : 'false'});
    port (
        phase : in std_logic_vector(1 downto 0);
        lit : in natural range 0 to N;
        led : out std_logic_vector(N - 1 downto 0)
    );
end entity;

architecture rtl of led_pattern is
    signal pattern : std_logic_vector(N - 1 downto 0);
begin
    process(all) begin
        pattern <= (others => '0');
        for i in 0 to N - 1 loop
            if (phase = "01" and i >= N - lit) or (phase = "10" and i < lit) then pattern(i) <= '1'; end if;
        end loop;
    end process;
    led <= not pattern when ACTIVE_LOW else pattern;
end architecture;
`,
        'led_sweep_top.vhd': `${header}${lib}
-- Top estructural: solo instancias y cables.
entity led_sweep_top is
    generic (STEP_CYCLES : positive := ${step});  -- 0,15 s por paso
    port (clk : in std_logic; led : out std_logic_vector(${n - 1} downto 0));
end entity;

architecture structural of led_sweep_top is
    signal reset, tick : std_logic;
    signal phase : std_logic_vector(1 downto 0);
    signal lit : natural range 0 to ${n};
begin
    u_reset : entity work.reset_gen
        port map (clk => clk, reset => reset);
    u_tick : entity work.tick_gen
        generic map (CYCLES => STEP_CYCLES)
        port map (clk => clk, reset => reset, tick => tick);
    u_fsm : entity work.sweep_fsm
        generic map (N => ${n})
        port map (clk => clk, reset => reset, tick => tick, phase => phase, lit => lit);
    u_leds : entity work.led_pattern
        generic map (N => ${n}, ACTIVE_LOW => ${low ? 'true' : 'false'})  -- ${low ? 'en esta placa el LED enciende con 0' : 'el LED enciende con 1'}
        port map (phase => phase, lit => lit, led => led);
end architecture;
`,
        'led_sweep_tb.vhd': `${header}${lib}
-- Verifica dos vueltas completas del barrido muestreando tras cada flanco.
entity led_sweep_tb is end entity;

architecture test of led_sweep_tb is
    constant N : positive := ${n};
    constant SEQ : positive := 2 * N + 1;
    constant ACTIVE_LOW : boolean := ${low ? 'true' : 'false'};
    signal clk : std_logic := '0';
    signal led : std_logic_vector(N - 1 downto 0);

    function expected(step : natural) return std_logic_vector is
        constant s : natural := step mod SEQ;
        variable p : std_logic_vector(N - 1 downto 0) := (others => '0');
    begin
        for i in 0 to N - 1 loop
            if (s < N and i >= N - s - 1) or (s > N and i < s - N) then p(i) := '1'; end if;
        end loop;
        return p;
    end function;

    function lit(value : std_logic_vector) return std_logic_vector is
    begin
        if ACTIVE_LOW then return not value; end if;
        return value;
    end function;
begin
    clk <= not clk after 5 ns;
    dut : entity work.led_sweep_top generic map (STEP_CYCLES => 2) port map (clk => clk, led => led);

    process
        variable last : std_logic_vector(N - 1 downto 0);
        variable k : natural := 1;
    begin
        wait until rising_edge(clk);
        wait for 1 ns;
        last := lit(led);
        assert last = expected(0) report "Patrón inicial incorrecto" severity failure;
        for edge in 1 to 400 loop
            exit when k = 2 * SEQ;
            wait until rising_edge(clk);
            wait for 1 ns;
            if lit(led) /= last then
                last := lit(led);
                assert last = expected(k) report "Paso " & integer'image(k) & ": patrón incorrecto" severity failure;
                k := k + 1;
            end if;
        end loop;
        assert k = 2 * SEQ report "El barrido se detuvo" severity failure;
        report "PASS: " & integer'image(k) & " pasos del barrido verificados";
        std.env.stop;
        wait;
    end process;
end architecture;
`
    };
}

function verilog(n: number, step: number, low: boolean, label: string, sv: boolean): Record<string, string> {
    const ext = sv ? 'sv' : 'v';
    const header = `// Barrido de LEDs · ${label}\n// Autor: ${SWEEP_AUTHOR}\n`;
    const ff = sv ? 'always_ff' : 'always', comb = sv ? 'always_comb' : 'always @*';
    const width = Math.max(1, Math.ceil(Math.log2(n + 1)));
    const states = sv
        ? 'typedef enum logic [1:0] {FILL_LEFT, ALL_OFF, FILL_RIGHT} state_t;\n    state_t state, next_state;  // sin valor inicial (lo fija reset): así Yosys la extrae como FSM'
        : "localparam [1:0] FILL_LEFT = 2'd0, ALL_OFF = 2'd1, FILL_RIGHT = 2'd2;\n    reg [1:0] state, next_state;  // sin valor inicial (lo fija reset): así Yosys la extrae como FSM";
    return {
        [`reset_gen.${ext}`]: `${header}
// Reinicio al encender: reset = 1 solo durante el primer ciclo de reloj.
module reset_gen (input wire clk, output reg reset);
    initial reset = 1'b1;
    ${ff} @(posedge clk) reset <= 1'b0;
endmodule
`,
        [`tick_gen.${ext}`]: `${header}
// Divisor de reloj: tick = 1 durante un ciclo cada CYCLES ciclos.
module tick_gen #(parameter integer CYCLES = ${step}) (input wire clk, input wire reset, output wire tick);
    reg [$clog2(CYCLES + 1) - 1:0] count = 0;
    ${ff} @(posedge clk)
        if (reset || count == CYCLES - 1) count <= 0;
        else count <= count + 1'b1;
    assign tick = !reset && count == CYCLES - 1;
endmodule
`,
        [`sweep_fsm.${ext}`]: `${header}
// FSM del barrido. Con 4 LEDs: 1000 1100 1110 1111 0000 0001 0011 0111 1111 y se repite.
// phase: 01 llenado desde la izquierda, 00 todo apagado, 10 llenado desde la derecha.
module sweep_fsm #(parameter integer N = ${n}) (
    input wire clk,
    input wire reset,
    input wire tick,
    output wire [1:0] phase,
    output wire [$clog2(N + 1) - 1:0] lit   // LEDs encendidos en el llenado actual
);
    ${states}
    reg [$clog2(N + 1) - 1:0] count = 1;

    ${ff} @(posedge clk) begin
        if (reset) begin
            state <= FILL_LEFT;
            count <= 1;
        end else if (tick) begin
            state <= next_state;
            // La cuenta vuelve a 1 al terminar un llenado o al salir de ALL_OFF.
            count <= (state == ALL_OFF || count == N) ? 1 : count + 1'b1;
        end
    end

    ${comb} begin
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
`,
        [`led_pattern.${ext}`]: `${header}
// Patrón de LEDs: led[N-1] es el primer dígito de la secuencia.
module led_pattern #(parameter integer N = ${n}, parameter ACTIVE_LOW = ${low ? 1 : 0}) (
    input wire [1:0] phase,
    input wire [$clog2(N + 1) - 1:0] lit,
    output wire [N-1:0] led
);
    reg [N-1:0] pattern;${sv ? '' : '\n    integer i;'}
    ${comb} begin
        pattern = {N{1'b0}};
        for (${sv ? 'int ' : ''}i = 0; i < N; i = i + 1)
            if ((phase == 2'b01 && i >= N - lit) || (phase == 2'b10 && i < lit)) pattern[i] = 1'b1;
    end
    assign led = ACTIVE_LOW ? ~pattern : pattern;
endmodule
`,
        [`led_sweep_top.${ext}`]: `${header}
// Top estructural: solo instancias y cables.
module led_sweep_top #(parameter integer STEP_CYCLES = ${step}) (  // 0,15 s por paso
    input wire clk,
    output wire [${n - 1}:0] led
);
    wire reset, tick;
    wire [1:0] phase;
    wire [${width - 1}:0] lit;
    reset_gen u_reset (.clk(clk), .reset(reset));
    tick_gen #(.CYCLES(STEP_CYCLES)) u_tick (.clk(clk), .reset(reset), .tick(tick));
    sweep_fsm #(.N(${n})) u_fsm (.clk(clk), .reset(reset), .tick(tick), .phase(phase), .lit(lit));
    led_pattern #(.N(${n}), .ACTIVE_LOW(${low ? 1 : 0})) u_leds (.phase(phase), .lit(lit), .led(led));  // ${low ? 'en esta placa el LED enciende con 0' : 'el LED enciende con 1'}
endmodule
`,
        [`led_sweep_tb.${ext}`]: `${header}
\`timescale 1ns/1ps
// Verifica dos vueltas completas del barrido muestreando tras cada flanco.
module led_sweep_tb;
    localparam integer N = ${n};
    localparam integer SEQ = 2 * N + 1;
    localparam ACTIVE_LOW = ${low ? 1 : 0};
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
`
    };
}
