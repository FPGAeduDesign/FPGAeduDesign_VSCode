// CI on Windows: synthesis, place and route and bitstream inside a folder with a dot, a space and accents,
// launched the way the extension launches its build stages.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
const { asciiLaunch } = require('../out/utils/ascii-path');
const { environmentFor, toolchainEnvironment } = require('../out/utils/toolchain-environment');

const oss = path.join(os.homedir(), 'oss-cad-suite', 'bin'), msys = 'C:\\msys64\\ucrt64\\bin';
const directory = path.join(process.env.RUNNER_TEMP || os.tmpdir(), 'Wilder. H', 'Diseño de José');
fs.cpSync(path.join(__dirname, '..', 'examples', 'hdl', 'demo-verilog'), directory, { recursive: true });
const at = name => path.join(directory, name);
const run = (executable, args) => {
    const launch = asciiLaunch(executable, args, directory, environmentFor(executable, toolchainEnvironment(msys)));
    const result = spawnSync(launch.executable, launch.args, { cwd: launch.cwd, env: launch.env, encoding: 'utf8' });
    assert.equal(result.status, 0, `${path.basename(executable)}: ${result.error || ''}${result.stdout}${result.stderr}`.slice(-1500));
};
run(path.join(msys, 'yosys.exe'), ['-q', '-p', `read_verilog "${at('controller.v').replace(/\\/g, '/')}" "${at('demo_top.v').replace(/\\/g, '/')}"; synth_gowin -top demo_top -json "${at('synth.json').replace(/\\/g, '/')}"`]);
run(path.join(oss, 'nextpnr-himbaechel.exe'), ['--json', at('synth.json'), '--write', at('pnr.json'), '--freq', '27', '--device', 'GW1NR-LV9QN88PC6/I5', '--vopt', 'family=GW1N-9C', '--vopt', 'cst=' + at('pins.cst')]);
run(path.join(msys, 'gowin_pack.exe'), ['-d', 'GW1N-9C', '-o', at('demo.fs'), at('pnr.json')]);
console.log(`::notice title=Windows · acentos::bitstream ${fs.statSync(at('demo.fs')).size} bytes en ${directory}`);
