import { dualPurposeOptions } from "../boards";
import * as fs from "fs";
import { ToolchainStage } from "./stage";
import * as path from 'path';
import { pythonModuleArgs } from "../utils/tool-search";
import { gowinDeviceInfo } from "../utils/device-info";

export class GowinPackStage extends ToolchainStage {
    public async runProg(previousStage: ToolchainStage | undefined): Promise<number | null> {
        const gowinPackPath = ToolchainStage.overrides['gowinPack'] || path.join(ToolchainStage.ossCadSuiteBinPath, 'gowin_pack');
        const inputPath = previousStage?.getFilesCreated()[0];
        if (!inputPath) {
            ToolchainStage.logger.logToBoth('    Error: no routed netlist file');
            return null;
        }
        const outputPath = path.join(this.projectFile.basePath, this.projectFile.name + '.fs');

        const {family} = gowinDeviceInfo(this.projectFile.board);
        const bitstreamCommand = [
            gowinPackPath,
            ...pythonModuleArgs(gowinPackPath),
            '-d',
            family,
            ...dualPurposeOptions(this.projectFile.board, fs.readFileSync(path.resolve(this.projectFile.basePath, this.projectFile.constraintsFile), 'utf8')).map(item => '--' + item.option),
            '-o',
            outputPath,
            inputPath
        ];

        this.filesCreated.push(outputPath);
        return this.runCommand(bitstreamCommand);
    }
    protected onCommandStart(): void {
        ToolchainStage.logger.logToBoth('Starting Bitstream Generation with Apicula');
    }
    private missingAccelerators = new Set<string>();

    /** Apicula warns once per optional accelerator (numpy, msgspec, fastcrc): replaced by a single note. */
    protected filterRaw(text: string): string {
        const kept = text.split(/(?<=\n)/).filter(line => {
            const missing = /UserWarning: (\w+) is not available, performance will be degraded/.exec(line);
            if (missing) { this.missingAccelerators.add(missing[1].toLowerCase()); return false; }
            return !/warnings\.warn\(".*performance will be degraded/.test(line);
        });
        return kept.join('');
    }
    protected onCommandPrintLine(line: string): void {
        if (isAcceleratorNoise(line)) {
            return;
        }
        ToolchainStage.logger.logToSummary(line);
    }
    protected onCommandPrintErrorLine(line: string): void {
        if (isAcceleratorNoise(line)) {
            return;
        }
        ToolchainStage.logger.logToSummary(line);
    }
    protected onCommandEnd(): void {
        if (this.missingAccelerators.size) {
            ToolchainStage.logger.logToBoth(`Nota: Apicula funciona sin sus aceleradores opcionales (${[...this.missingAccelerators].sort().join(', ')}), pero más lento. Instálalos con Herramientas → Instalar lo que falta.`);
        }
        ToolchainStage.logger.logToBoth('Finished Bitstream Generation');
    }
}

function isAcceleratorNoise(line: string): boolean {
    return /is not available, performance will be degraded/.test(line);
}
