import { ProjectFile } from './projecfile';
import { EcpPackStage } from './stages/ecp-pack';
import { GowinPackStage } from './stages/gowin-pack';
import { IcePackStage } from './stages/ice-pack';
import { NextPnrEcp5Stage, NextPnrGowinStage, NextPnrIce40Stage } from './stages/nextpnr';
import { ToolchainStage } from './stages/stage';
import { YosysCSTCheckStage } from './stages/yosys-cst-check';
import { YosysECP5Stage, YosysGowinStage, YosysICE40Stage } from './stages/yosys-synth';
import { boardToToolchain, ToolchainProject } from './utils/device-info';
import { isVhdlFile, usesVhdl } from './utils/yosys-command';

type StageClass = new (projectFile: ProjectFile) => ToolchainStage;

export function getBuildStagesForToolchain(toolchain: ToolchainProject): StageClass[] {
    if (toolchain === ToolchainProject.APICULA) {
        return [
            YosysGowinStage,
            NextPnrGowinStage,
            GowinPackStage
        ];
    }
    if (toolchain === ToolchainProject.ICESTORM) {
        return [
            YosysICE40Stage,
            NextPnrIce40Stage,
            IcePackStage
        ];
    }
    if (toolchain === ToolchainProject.TRELIS) {
        return [
            YosysECP5Stage,
            NextPnrEcp5Stage,
            EcpPackStage
        ];
    }
    throw new Error('Unknown toolchain');
}

/** Synthesis, place-and-route and packing for the project's board. Programming is done by the Workbench. */
export function getBuildStages(projectFile: ProjectFile): StageClass[] {
    if (usesVhdl(projectFile) && !projectFile.includedFilePaths.every(isVhdlFile)) {
        throw new Error('Mixed VHDL/Verilog synthesis is not supported yet. Select one source language in includedFiles.');
    }
    return [
        ...(projectFile.skipCstChecking ? [] : [YosysCSTCheckStage]),
        ...getBuildStagesForToolchain(boardToToolchain(projectFile.board))
    ];
}

export interface RequiredTool { key: string; executable: string; purpose: string }

/** Executables a bitstream build needs for this board, with the settings key that overrides each one. */
export function requiredBuildTools(board: string, vhdl: boolean, himbaechel = true): RequiredTool[] {
    const family = boardToToolchain(board);
    const nextpnr = family === ToolchainProject.ICESTORM ? 'nextpnr-ice40' : family === ToolchainProject.TRELIS ? 'nextpnr-ecp5' : himbaechel ? 'nextpnr-himbaechel' : 'nextpnr-gowin';
    const pack = family === ToolchainProject.ICESTORM ? 'icepack' : family === ToolchainProject.TRELIS ? 'ecppack' : 'gowin_pack';
    return [
        { key: 'yosys', executable: 'yosys', purpose: 'síntesis' },
        ...(vhdl ? [{ key: 'ghdl', executable: 'ghdl', purpose: 'VHDL' }] : []),
        { key: 'nextpnr', executable: nextpnr, purpose: 'colocar y enrutar' },
        { key: family === ToolchainProject.APICULA ? 'gowinPack' : '', executable: pack, purpose: 'bitstream' }
    ];
}
