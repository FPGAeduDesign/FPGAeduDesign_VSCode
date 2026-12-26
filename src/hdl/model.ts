import * as fs from 'fs';
import { simulationTime } from './simulation-time';
import * as path from 'path';
import type { ProjectFile } from '../projecfile';
import { projectNameFromFile } from '../utils/project-files';
import { boardDefinitions, signalsOf } from '../boards';

export type Language = 'vhdl' | 'verilog' | 'systemverilog';
export interface Board {
    id: string; label: string; family: 'gowin' | 'ice40' | 'ecp5'; frequency: number;
    clock: string; led: string; clockStandard?: string; ledStandard?: string; externalClock?: boolean;
    /** All user LEDs, LSB first, for the board's default example (LED sweep). */
    leds?: string[]; ledsActiveLow?: boolean;
}

// Clock and LED pins come from each board's schematic; `leds` enables the LED sweep example.
export const boards: Board[] = [
    { id: 'tangnano9k', label: 'Tang Nano 9K', family: 'gowin', frequency: 27, clock: '52', led: '10', clockStandard: 'LVCMOS33', ledStandard: 'LVCMOS18', leds: ['10', '11', '13', '14', '15', '16'], ledsActiveLow: true },
    { id: 'tangnano20k', label: 'Tang Nano 20K', family: 'gowin', frequency: 27, clock: '4', led: '20', clockStandard: 'LVCMOS33', ledStandard: 'LVCMOS18' },
    { id: 'tangnano4k', label: 'Tang Nano 4K', family: 'gowin', frequency: 27, clock: '45', led: '10', clockStandard: 'LVCMOS33', ledStandard: 'LVCMOS33' },
    { id: 'tangnano1k', label: 'Tang Nano 1K', family: 'gowin', frequency: 27, clock: '47', led: '9', clockStandard: 'LVCMOS33', ledStandard: 'LVCMOS33' },
    { id: 'tangnano', label: 'Tang Nano', family: 'gowin', frequency: 24, clock: '35', led: '18' },
    { id: 'icebreaker', label: 'iCEBreaker', family: 'ice40', frequency: 12, clock: '35', led: '37' },
    { id: 'icestick', label: 'iCEStick', family: 'ice40', frequency: 12, clock: '21', led: '95' },
    { id: 'orangeCrab', label: 'Orange Crab', family: 'ecp5', frequency: 48, clock: 'A9', led: 'K4', clockStandard: 'LVCMOS33', ledStandard: 'LVCMOS33' },
    { id: 'upduino31', label: 'UPduino 3.1 (reloj externo)', family: 'ice40', frequency: 12, clock: '34', led: '39', externalClock: true },
    // Boards described by data (resources/boards): a new one needs no code here.
    ...boardDefinitions.map(board => {
        const clock = signalsOf(board, 'clock')[0], leds = signalsOf(board, 'leds');
        return { id: board.id, label: board.label, family: board.family, frequency: board.frequency, clock: clock.pin, led: leds[0].pin,
            clockStandard: clock.io, ledStandard: leds[0].io, leds: leds.map(led => led.pin) };
    })
];

export interface HdlProject extends ProjectFile {
    language: Language;
    top: string;
    projectPath: string;
    simulation: { top: string; stopTime: string };
    waveformStates?: Record<string, Record<string, string>>;
    toolchain?: { mode: 'path' | 'bin'; bin: string; overrides?: Record<string, string> };
}

export function languageOf(file: string): Language {
    if (/\.vhdl?$/i.test(file)) { return 'vhdl'; }
    if (/\.sv$/i.test(file)) { return 'systemverilog'; }
    if (/\.v$/i.test(file)) { return 'verilog'; }
    throw new Error(`Extension HDL no admitida: ${file}`);
}

export function validateIdentifier(value: string): void {
    if (typeof value !== 'string' || !/^[a-zA-Z_][a-zA-Z0-9_$]*$/.test(value)) { throw new Error(`Identificador HDL no admitido: ${value}`); }
}

export function loadProject(projectPath: string): HdlProject {
    const raw = JSON.parse(fs.readFileSync(projectPath, 'utf8'));
    const basePath = path.dirname(projectPath);
    const language: Language = raw.language || (Array.isArray(raw.includedFiles) && raw.includedFiles.some((file: string) => /\.vhdl?$/i.test(file)) ? 'vhdl' : Array.isArray(raw.includedFiles) && raw.includedFiles.some((file: string) => /\.sv$/i.test(file)) ? 'systemverilog' : 'verilog');
    if (!['vhdl', 'verilog', 'systemverilog'].includes(language)) { throw new Error('Selecciona vhdl, verilog o systemverilog en language.'); }
    const walk = (directory: string, tests = false): string[] => fs.readdirSync(directory, { withFileTypes: true }).flatMap(item => {
        if (['node_modules', 'out', 'dist', 'build', '.git', '.fpgaedu_hdl'].includes(item.name)) { return []; }
        const file = path.join(directory, item.name);
        return item.isDirectory() ? walk(file, tests) : /\.(v|sv|vhd|vhdl)$/i.test(file) && /_tb\.(v|sv|vhd|vhdl)$/i.test(file) === tests ? [file] : [];
    });
    const files = raw.includedFiles === 'all' ? walk(basePath).sort() : Array.isArray(raw.includedFiles) ? raw.includedFiles.map((file: string) => path.resolve(basePath, file)) : [];
    if (!Array.isArray(raw.includedFiles) && raw.includedFiles !== 'all') { throw new Error('Configura includedFiles como una lista explícita, que puede estar vacía.'); }
    for (const file of files) {
        if (languageOf(file) !== language) { throw new Error(`El proyecto ${language} contiene ${file}. Los proyectos mixtos quedan fuera de esta version.`); }
        if (!fs.statSync(file).isFile()) { throw new Error(`No existe la fuente: ${file}`); }
    }
    const top = raw.top || '';
    if (top) { validateIdentifier(top); }
    const configured = raw.simulation || { top: raw.testbenchTop || '', stopTime: '300ns' };
    const duration = simulationTime(configured.stopTime);
    if (!duration) { throw new Error('Indica un tiempo de simulación, por ejemplo 300 ns, 20 µs o 1.5 ms.'); }
    const simulation = { ...configured, stopTime: duration.argument };
    if (simulation.top) { validateIdentifier(simulation.top); }
    if (!boards.some(board => board.id === raw.board)) { throw new Error(`Placa no admitida: ${raw.board}`); }
    const tests = raw.testBenches === 'all' ? walk(basePath, true).sort() : Array.isArray(raw.testBenches) ? raw.testBenches.map((file: string) => path.resolve(basePath, file)) : [];
    for (const file of tests) { if (languageOf(file) !== language) { throw new Error('El testbench debe tener el lenguaje seleccionado.'); } }
    if (raw.toolchain && (!['path', 'bin'].includes(raw.toolchain.mode) || typeof raw.toolchain.bin !== 'string' || raw.toolchain.bin.length > 8192 || raw.toolchain.mode === 'bin' && !raw.toolchain.bin.trim() || raw.toolchain.overrides && (typeof raw.toolchain.overrides !== 'object' || Object.values(raw.toolchain.overrides).some(value => typeof value !== 'string' || value.length > 8192)))) { throw new Error('Revisa toolchain: modo path/bin y rutas de herramientas.'); }
    if (raw.waveformStates) {
        if (typeof raw.waveformStates !== 'object' || Array.isArray(raw.waveformStates) || Object.keys(raw.waveformStates).length > 200) { throw new Error('waveformStates debe ser un mapa de señales.'); }
        for (const [signal, values] of Object.entries<any>(raw.waveformStates)) {
            if (!signal || signal.length > 4096 || !values || typeof values !== 'object' || Array.isArray(values) || Object.keys(values).length > 256 || Object.entries(values).some(([code, label]) => !/^[01]{1,128}$/.test(code) || typeof label !== 'string' || !label || label.length > 128)) { throw new Error('waveformStates usa códigos binarios y etiquetas de hasta 128 caracteres.'); }
        }
    }
    return {
        name: raw.name || projectNameFromFile(projectPath), includedFiles: raw.includedFiles,
        top, constraintsFile: path.resolve(basePath, raw.constraintsFile || 'pins.cst'),
        programMode: raw.programMode || 'ram', testBenches: tests, baudRate: raw.baudRate || 115200,
        nextPnrGowinOptions: raw.nextPnrGowinOptions || [], nextPnrIce40Options: raw.nextPnrIce40Options || [], nextPnrEcp5Options: raw.nextPnrEcp5Options || [],
        synthGowinOptions: raw.synthGowinOptions || [], synthIce40Options: raw.synthIce40Options || [], synthEcp5Options: raw.synthEcp5Options || [],
        basePath, fileName: path.basename(projectPath), includedFilePaths: files,
        board: raw.board, externalFlashFiles: [], externalFlashFilePath: '', testBenchPath: tests[0] || '', skipCstChecking: Boolean(raw.skipCstChecking),
        ghdlOptions: raw.ghdlOptions || ['--std=08'], ghdlPlugin: raw.ghdlPlugin ?? 'ghdl',
        vhdlFrontend: raw.vhdlFrontend || 'auto', language, projectPath, simulation, waveformStates: raw.waveformStates, toolchain: raw.toolchain
    };
}

/** Yosys passes that declare the vendor primitives (PLL, serializers, differential outputs) as black boxes.
 *  Whitebox cells are blackboxed too: newer Yosys keeps their processes, which `write_json` rejects. */
export function primitiveLibraries(boardId: string | undefined, yosys = 'yosys', env: NodeJS.ProcessEnv = process.env): string[] {
    if (boards.find(board => board.id === boardId)?.family !== 'gowin') { return []; }
    return ['read_verilog -lib +/gowin/cells_sim.v', `read_verilog -lib +/gowin/${gowinExtraCells(boardId, yosys, env)}`, 'blackbox =A:whitebox'];
}

/** Newer Yosys releases split `cells_xtra.v` by Gowin family; ask the installed one which it ships. */
function gowinExtraCells(boardId: string | undefined, yosys: string, env: NodeJS.ProcessEnv): string {
    const names = process.platform === 'win32' && !path.extname(yosys) ? [`${yosys}.exe`, yosys] : [yosys];
    const folders = path.basename(yosys) === yosys ? (env.PATH || env.Path || '').split(path.delimiter).filter(Boolean) : [''];
    const binary = folders.flatMap(folder => names.map(name => path.join(folder, name))).find(file => fs.existsSync(file));
    if (!binary) { return 'cells_xtra.v'; }
    const share = path.join(path.dirname(fs.realpathSync(binary)), '..', 'share', 'yosys', 'gowin');
    const device = boardDefinitions.find(board => board.id === boardId)?.device ?? '';
    const family = /^GW5/.test(device) ? 'gw5a' : /^GW2/.test(device) || boardId === 'tangnano20k' ? 'gw2a' : 'gw1n';
    const split = `cells_xtra_${family}.v`;
    return !fs.existsSync(path.join(share, 'cells_xtra.v')) && fs.existsSync(path.join(share, split)) ? split : 'cells_xtra.v';
}

export function constraints(board: Board): { name: string; contents: string } {
    const notice = board.externalClock ? '# UPduino: requiere un reloj EXTERNO en el pin 34; no se instancia el oscilador interno.\n' : '';
    if (board.family === 'gowin') {
        return { name: 'pins.cst', contents: `${notice}// Pines de ${board.label}.\nIO_LOC "clk" ${board.clock};\nIO_LOC "led" ${board.led};\n${board.clockStandard ? `IO_PORT "clk" IO_TYPE=${board.clockStandard};\n` : ''}${board.ledStandard ? `IO_PORT "led" IO_TYPE=${board.ledStandard};\n` : ''}` };
    }
    if (board.family === 'ice40') { return { name: 'pins.pcf', contents: `${notice}set_io clk ${board.clock}\nset_io led ${board.led}\n` }; }
    return { name: 'pins.lpf', contents: `LOCATE COMP "clk" SITE "${board.clock}";\nLOCATE COMP "led" SITE "${board.led}";\nIOBUF PORT "clk" IO_TYPE=LVCMOS33;\nIOBUF PORT "led" IO_TYPE=LVCMOS33;\nFREQUENCY PORT "clk" ${board.frequency} MHZ;\n` };
}
