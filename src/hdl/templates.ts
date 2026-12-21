import * as fs from 'fs';
import * as path from 'path';
import { Board, boards, constraints, HdlProject, Language } from './model';
import { PROJECT_SUFFIX } from '../utils/project-files';
import { SWEEP_MODULES, sweepConstraints, sweepReadme, sweepSources } from './sweep-template';

export function projectNameError(parent: string, name: string): string | undefined {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name)) { return 'Empieza el nombre con una letra o un número. Usa hasta 64 letras, números, guiones o guiones bajos.'; }
    if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) { return 'Elige un nombre compatible con Windows.'; }
    if (fs.existsSync(path.join(parent, name))) { return 'Ya existe un archivo o una carpeta con ese nombre.'; }
    return undefined;
}

export function createProject(
    parent: string, name: string, language: Language, boardId: string,
    template: 'empty' | 'example' | 'demo' | 'sweep' = 'demo', toolchain?: HdlProject['toolchain']
): string {
    const nameError = projectNameError(parent, name);
    if (nameError) { throw new Error(nameError); }
    if (!['vhdl', 'verilog', 'systemverilog'].includes(language)) { throw new Error('Lenguaje no admitido.'); }
    const board = boards.find(item => item.id === boardId);
    if (!board) { throw new Error('Placa no admitida.'); }
    if (!['empty', 'example', 'demo', 'sweep'].includes(template)) { throw new Error('Plantilla de proyecto no admitida.'); }
    // 'example' is the board's default example: the LED sweep when the board lists its LEDs, the FSM demo otherwise.
    const kind = template === 'example' ? (board.leds?.length ? 'sweep' : 'demo') : template;
    if (kind === 'sweep' && !board.leds?.length) { throw new Error('Esta placa aún no tiene el ejemplo de barrido de LEDs.'); }
    if (kind === 'sweep') { return writeProject(parent, name, board, language, sweepProject(board, language, name, toolchain)); }
    const directory = path.join(parent, name);
    const example = kind === 'demo';
    const tick = Math.max(1, Math.floor(board.frequency * 1000000 / 4));
    const ext = language === 'vhdl' ? 'vhd' : language === 'systemverilog' ? 'sv' : 'v';
    const sources = example ? (language === 'vhdl' ? vhdl(tick) : verilog(tick, language === 'systemverilog')) : {};
    const pinFile = constraints(board);
    const project = {
        name, language, board: boardId, top: example ? 'demo_top' : '',
        includedFiles: example ? [`controller.${ext}`, `demo_top.${ext}`] : [], constraintsFile: pinFile.name,
        programMode: 'ram', testBenches: example ? [`demo_tb.${ext}`] : [],
        ghdlOptions: ['--std=08'], vhdlFrontend: 'auto',
        simulation: { top: example ? 'demo_tb' : '', stopTime: '300ns' }, toolchain
    };
    const files: [string, string][] = [
        ...Object.entries(sources),
        [pinFile.name, example ? pinFile.contents : `${board.family === 'gowin' ? '//' : '#'} Asigna los puertos de tu Top desde el editor de pines.\n`],
        ['.gitignore', '.fpgaedu_hdl/\n*.fs\n*_pnr.json\n']
    ];
    if (example) {
        files.push(['LEEME.md', `# ${name}\n\nLenguaje: ${language}. Placa: ${board.label}.\n\nEn **Diseño** pulsa **Analizar RTL**. En **Simulación** ejecuta \`demo_tb\` y revisa Waves.\n\nEl Top \`demo_top\` instancia \`u_controller\`. La FSM recorre IDLE, ACTIVE y PAUSE. El banco de pruebas usa TICK_CYCLES=2 y verifica 24 flancos. En hardware el tick equivale a 0,25 s con el reloj del perfil.\n\n${board.externalClock ? '**Este perfil UPduino necesita un reloj externo en el pin 34.**\n\n' : ''}Las restricciones siguen el perfil de la placa seleccionada.\n`]);
    }
    return writeProject(parent, name, board, language, { project, files });
}

function writeProject(parent: string, name: string, _board: Board, _language: Language, content: { project: Record<string, unknown>; files: [string, string][] }): string {
    const directory = path.join(parent, name), projectFile = `${name}${PROJECT_SUFFIX}`;
    const files = [...content.files, [projectFile, JSON.stringify(content.project, null, 4) + '\n'] as [string, string]];
    fs.mkdirSync(directory);
    const created: string[] = [];
    try {
        for (const [file, contents] of files) {
            const destination = path.join(directory, file);
            const descriptor = fs.openSync(destination, 'wx');
            created.push(destination);
            try { fs.writeFileSync(descriptor, contents); }
            finally { fs.closeSync(descriptor); }
        }
    } catch (error) {
        for (const file of created) {
            try { fs.unlinkSync(file); } catch { /* Preserve the original write error. */ }
        }
        try { fs.rmdirSync(directory); } catch { /* Leave any files created by another process. */ }
        throw error;
    }
    return path.join(directory, projectFile);
}

function vhdl(tick: number): Record<string, string> {
    return {
        ['controller.vhd']: `library ieee;
use ieee.std_logic_1164.all;
use ieee.numeric_std.all;

-- FSM de demostracion. El estado es interno para permitir su extraccion.
entity controller is
    generic (TICK_CYCLES : positive := ${tick});
    port (clk : in std_logic; reset : in std_logic; led : out std_logic);
end entity;

architecture rtl of controller is
    type state_t is (IDLE, ACTIVE, PAUSE);
    signal state : state_t;
    signal next_state : state_t;
    signal count : natural range 0 to TICK_CYCLES - 1 := 0;
    signal state_view : std_logic_vector(1 downto 0);
begin
    process(clk)
    begin
        if rising_edge(clk) then
            if reset = '1' then
                count <= 0;
                state <= IDLE;
            elsif count = TICK_CYCLES - 1 then
                count <= 0;
                state <= next_state;
            else
                count <= count + 1;
            end if;
        end if;
    end process;

    process(all)
    begin
        next_state <= state;
        case state is
            when IDLE => next_state <= ACTIVE;
            when ACTIVE => next_state <= PAUSE;
            when PAUSE => next_state <= IDLE;
        end case;
    end process;
    led <= '1' when state = ACTIVE else '0';
    state_view <= "00" when state = IDLE else "01" when state = ACTIVE else "10";
end architecture;
`,
        ['demo_top.vhd']: `library ieee;
use ieee.std_logic_1164.all;

-- Capa estructural: una instancia de controller.
entity demo_top is
    generic (TICK_CYCLES : positive := ${tick});
    port (clk : in std_logic; led : out std_logic);
end entity;

architecture structural of demo_top is
    signal reset : std_logic := '1';
begin
    process(clk) begin
        if rising_edge(clk) then reset <= '0'; end if;
    end process;
    u_controller : entity work.controller
        generic map (TICK_CYCLES => TICK_CYCLES)
        port map (clk => clk, reset => reset, led => led);
end architecture;
`,
        ['demo_tb.vhd']: `library ieee;
use ieee.std_logic_1164.all;

entity demo_tb is end entity;
architecture test of demo_tb is
    signal clk : std_logic := '0';
    signal led : std_logic;
begin
    clk <= not clk after 5 ns;
    dut : entity work.demo_top generic map (TICK_CYCLES => 2) port map (clk => clk, led => led);
    process
    begin
        for edge in 1 to 24 loop
            wait until rising_edge(clk);
            wait for 1 ns;
            if (((edge - 1) / 2) mod 3) = 1 then
                assert led = '1' report "LED incorrecto" severity failure;
            else
                assert led = '0' report "LED incorrecto" severity failure;
            end if;
        end loop;
        report "PASS: 24 flancos verificados";
        std.env.stop;
        wait;
    end process;
end architecture;
`
    };
}

function verilog(tick: number, sv: boolean): Record<string, string> {
    const ext = sv ? 'sv' : 'v';
    const declaration = sv ? 'typedef enum logic [1:0] {IDLE, ACTIVE, PAUSE} state_t;\n    state_t state, next_state;' : "localparam [1:0] IDLE=0, ACTIVE=1, PAUSE=2;\n    reg [1:0] state, next_state;";
    return {
        [`controller.${ext}`]: `module controller #(parameter integer TICK_CYCLES = ${tick}) (input wire clk, input wire reset, output wire led);
    ${declaration}
    integer count = 0;
    wire [1:0] state_view = state;
    ${sv ? 'always_ff' : 'always'} @(posedge clk) begin
        if (reset) begin
            count <= 0;
            state <= IDLE;
        end else if (count == TICK_CYCLES-1) begin
            count <= 0;
            state <= next_state;
        end else count <= count + 1;
    end
    ${sv ? 'always_comb' : 'always @*'} begin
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
`,
        [`demo_top.${ext}`]: `module demo_top #(parameter integer TICK_CYCLES = ${tick}) (input wire clk, output wire led);
    reg reset = 1;
    always @(posedge clk) reset <= 0;
    controller #(.TICK_CYCLES(TICK_CYCLES)) u_controller (.clk(clk), .reset(reset), .led(led));
endmodule
`,
        [`demo_tb.${ext}`]: `\`timescale 1ns/1ps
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
`
    };
}

/** The board's default example: a structural LED sweep with an FSM (see sweep-template.ts). */
function sweepProject(board: Board, language: Language, name: string, toolchain?: HdlProject['toolchain']): { project: Record<string, unknown>; files: [string, string][] } {
    const ext = language === 'vhdl' ? 'vhd' : language === 'systemverilog' ? 'sv' : 'v';
    const project = {
        name, language, board: board.id, top: 'led_sweep_top',
        includedFiles: SWEEP_MODULES.map(module => `${module}.${ext}`), constraintsFile: 'pins.cst',
        programMode: 'ram', testBenches: [`led_sweep_tb.${ext}`],
        ghdlOptions: ['--std=08'], vhdlFrontend: 'auto',
        simulation: { top: 'led_sweep_tb', stopTime: '2us' }, toolchain
    };
    return { project, files: [
        ...Object.entries(sweepSources(board, language)),
        ['pins.cst', sweepConstraints(board)],
        ['LEEME.md', sweepReadme(name, board, language)],
        ['.gitignore', '.fpgaedu_hdl/\n*.fs\n*_pnr.json\n']
    ] };
}
