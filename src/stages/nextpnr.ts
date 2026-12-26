import { dualPurposeOptions, withUnusedPins } from "../boards";
import { ToolchainStage } from "./stage";
import * as path from 'path';
import { gowinDeviceInfo, ecp5DeviceInfo, ice40DeviceInfo } from "../utils/device-info";
import * as fs from 'fs';
import { spawnSync } from "child_process";
import { environmentFor, toolchainEnvironment } from '../utils/toolchain-environment';

enum NextPnREditions {
    GOWIN = 'Gowin',
    ICE40 = 'ICE40',
    ECP5 = 'ECP5'
}

function createNextPnRStage(edition: NextPnREditions) {
    class NextPnrStage extends ToolchainStage {
        private deviceUtilisation: string[] = [];
        private utilisationStarted = false;

        private getExectuable(): string {
            switch (edition) {
                case NextPnREditions.GOWIN:
                    const directories = ToolchainStage.ossCadSuiteBinPath ? [ToolchainStage.ossCadSuiteBinPath] : (toolchainEnvironment('').PATH || '').split(path.delimiter).filter(Boolean);
                    if (directories.some(directory => {
                        const executable = path.join(directory, 'nextpnr-himbaechel');
                        return fs.existsSync(executable) || fs.existsSync(executable + '.exe');
                    })) {
                        return 'nextpnr-himbaechel';
                    }
                    return 'nextpnr-gowin';
                case NextPnREditions.ICE40:
                    return 'nextpnr-ice40';
                case NextPnREditions.ECP5:
                    return 'nextpnr-ecp5';
            }
        }

        private getCommand(inputPath: string, outputPath: string): string[] {
            const command = this.getExectuable();
            const nextPnrPath = ToolchainStage.overrides['nextpnr'] ||
            path.join(ToolchainStage.ossCadSuiteBinPath, command);

            switch (edition) {
                case NextPnREditions.GOWIN:
                    const res = spawnSync(
                        nextPnrPath,
                        [
                            '--help'
                        ],
                        {
                        env: environmentFor(nextPnrPath, toolchainEnvironment(ToolchainStage.ossCadSuiteBinPath)),
                        cwd: this.projectFile.basePath,
                    });

                    if (res.error) { throw new Error(`No se pudo ejecutar ${nextPnrPath}: ${res.error.message}`); }
                    const isHimBaechel = ((res.stdout?.toString() || '') + (res.stderr?.toString() || '')).includes('vopt');
                    const {device, family, freq} = gowinDeviceInfo(this.projectFile.board);
                    const chibDbPath = path.join(ToolchainStage.ossCadSuiteBinPath, '..', 'share', 'nextpnr', 'himbaechel', 'gowin', 'chipdb-' + family + '.bin');
                    const useChipDb = isHimBaechel && !(ToolchainStage.overrides['nextpnr']) && Boolean(ToolchainStage.ossCadSuiteBinPath) && fs.existsSync(chibDbPath);
                    return [
                        nextPnrPath,
                        '--json',
                        inputPath,
                        '--write',
                        outputPath,
                        '--freq',
                        freq,
                        '--device',
                        device,
                        // nextpnr rejects a chip database together with the family it already names.
                        ...(useChipDb ? [] : isHimBaechel ?
                            ['--vopt', 'family=' + family] :
                            ['--family', family]
                        ),
                        ...(isHimBaechel ?
                            ['--vopt', 'cst=' + this.constraintsForRouting] :
                            ['--cst', this.constraintsForRouting]
                        ),
                        ...(useChipDb ? ['--chipdb', chibDbPath] : []),
                        ...(isHimBaechel ? dualPurposeOptions(this.projectFile.board, fs.readFileSync(path.resolve(this.projectFile.basePath, this.projectFile.constraintsFile), 'utf8'))
                            .filter(item => item.nextpnr).flatMap(item => ['--vopt', item.option]) : []),
                        ...this.projectFile.nextPnrGowinOptions
                    ];
                case NextPnREditions.ICE40:
                    const iceDeviceInfo = ice40DeviceInfo(this.projectFile.board);
                    return [
                        nextPnrPath,
                        '--json',
                        inputPath,
                        '--asc',
                        outputPath,
                        '--freq',
                        iceDeviceInfo.freq,
                        '--package',
                        iceDeviceInfo.package,
                        iceDeviceInfo.deviceFlag,
                        '--pcf',
                        this.projectFile.constraintsFile,
                        ...this.projectFile.nextPnrIce40Options
                    ];
                case NextPnREditions.ECP5:
                    const ecpDeviceInfo = ecp5DeviceInfo(this.projectFile.board);
                    return [
                        nextPnrPath,
                        '--json',
                        inputPath,
                        '--textcfg',
                        outputPath,
                        '--freq',
                        ecpDeviceInfo.freq,
                        ecpDeviceInfo.deviceFlag,
                        '--package',
                        ecpDeviceInfo.package,
                        '--lpf',
                        this.projectFile.constraintsFile,
                        ...this.projectFile.nextPnrEcp5Options
                    ];
            }
        }

        /** Boards that ask for it get a pull on their unused pins: the user's files are not touched. */
        private constraintsForRouting = '';
        private withUnused(inputPath: string): string {
            this.constraintsForRouting = this.projectFile.constraintsFile;
            if (edition !== NextPnREditions.GOWIN) { return inputPath; }
            const file = path.resolve(this.projectFile.basePath, this.projectFile.constraintsFile);
            const netlistFile = path.resolve(this.projectFile.basePath, inputPath);
            if (!fs.existsSync(file) || !fs.existsSync(netlistFile)) { return inputPath; }
            const added = withUnusedPins(JSON.parse(fs.readFileSync(netlistFile, 'utf8')), fs.readFileSync(file, 'utf8'), this.projectFile.board);
            if (!added) { return inputPath; }
            const folder = path.join(this.projectFile.basePath, '.fpgaedu_hdl');
            fs.mkdirSync(folder, { recursive: true });
            fs.writeFileSync(path.join(folder, 'routing.json'), JSON.stringify(added.netlist));
            fs.writeFileSync(path.join(folder, 'routing.cst'), added.constraints);
            this.constraintsForRouting = path.join(folder, 'routing.cst');
            return path.join(folder, 'routing.json');
        }

        public async runProg(previousStage: ToolchainStage | undefined): Promise<number | null> {
            const inputPath = previousStage?.getFilesCreated()[0];
            if (!inputPath) {
                ToolchainStage.logger.logToBoth('    Error: no synthesised netlist file');
                return null;
            }
            const outputFileExtension = edition === NextPnREditions.GOWIN ? '.json' : edition === NextPnREditions.ICE40 ? '.asc' : '.conf';
            const outputPath = path.join(this.projectFile.basePath, this.projectFile.name + '_pnr' + outputFileExtension);

            this.filesCreated.push(outputPath);
            const pnrCommand = this.getCommand(this.withUnused(inputPath), outputPath);

            return this.runCommand(pnrCommand);
        }

        protected onCommandStart(): void {
            ToolchainStage.logger.logToBoth("Starting PnR with NextPnR");
        }

        protected onCommandPrintLine(line: string): void {
            if (line.toLowerCase().startsWith('info: ') || line.toLowerCase().startsWith('error: ')) {
                const data = line.replace(/^(info): /i, '');
                if (
                    data.match(/^[A-Z]/)
                    && !data.trim().endsWith(":")
                    && !data.toLowerCase().includes('numpy')
                ) {
                    ToolchainStage.logger.logToSummary('    ' + data);
                }
                if (this.utilisationStarted && data) {
                    if (data.startsWith(' ') || data.startsWith('	')) {
                        this.deviceUtilisation.push(data.trim());
                    } else {
                        this.utilisationStarted = false;
                    }
                }
                if (data.includes('Device utilisation')) {
                    this.utilisationStarted = true;
                }
            } else if (line.includes('unrecognised option')) {
                ToolchainStage.logger.logToSummary('    Error: ' + line);
            }
        }

        protected onCommandPrintErrorLine(line: string): void {
            this.onCommandPrintLine(line);
        }

        protected onCommandEnd(): void {
            if (this.deviceUtilisation.length > 0) {
                ToolchainStage.logger.logToSummary('\n    Device Utilisation:');
                const rows = this.deviceUtilisation.map((row) => {
                    const parts = row.split(':');
                    return {
                        name: parts[0],
                        val: parts[1]
                    }
                });
                const maxLength = rows.reduce((max, val) => val.name.length > max ? val.name.length : max, 0);
                ToolchainStage.logger.logToSummary(rows.map((row) => '        ' + (row.name + ':').padEnd(maxLength + 5, ' ') + row.val).join('\n') + '\n');
            }
            ToolchainStage.logger.logToBoth('Finished PnR');
        }
    }
    return NextPnrStage;
}

export const NextPnrGowinStage = createNextPnRStage(NextPnREditions.GOWIN);
export const NextPnrIce40Stage = createNextPnRStage(NextPnREditions.ICE40);
export const NextPnrEcp5Stage = createNextPnRStage(NextPnREditions.ECP5);
