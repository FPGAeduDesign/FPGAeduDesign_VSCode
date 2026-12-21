import * as fs from 'fs';
import * as path from 'path';
import { HdlProject, languageOf, validateIdentifier } from './model';
import { declaredUnits, findProjectTop } from './source-index';
import { simulationTime } from './simulation-time';

/** Virtual project membership only; source and testbench files are never deleted. */
export function editProjectFiles(project: HdlProject, kind: 'sources' | 'tests', operation: 'add' | 'remove' | 'up' | 'down', files: string[]): void {
    const raw = JSON.parse(fs.readFileSync(project.projectPath, 'utf8'));
    const current = kind === 'sources' ? [...project.includedFilePaths] : Array.isArray(project.testBenches) ? [...project.testBenches] : [];
    const chosen = files.map(file => path.resolve(file));
    if (operation === 'add') {
        for (const file of chosen) {
            if (!fs.statSync(file).isFile() || languageOf(file) !== project.language) { throw new Error('El archivo debe usar el lenguaje del proyecto: ' + project.language); }
            if (!current.includes(file)) { current.push(file); }
        }
    } else if (operation === 'remove') {
        for (const file of chosen) { const index = current.indexOf(file); if (index >= 0) { current.splice(index, 1); } }
    } else {
        const index = current.indexOf(chosen[0]), next = index + (operation === 'up' ? -1 : 1);
        if (index < 0 || next < 0 || next >= current.length) { return; }
        [current[index], current[next]] = [current[next], current[index]];
    }
    raw[kind === 'sources' ? 'includedFiles' : 'testBenches'] = current.map(file => path.relative(project.basePath, file));
    if (kind === 'sources') {
        const units=declaredUnits({ ...project, includedFilePaths: current });
        if (!findProjectTop(units, raw.top || '')) { raw.top=units.length===1 ? units[0].name : ''; }
    }
    fs.writeFileSync(project.projectPath, JSON.stringify(raw, null, 4) + '\n');
}

export function setProjectTop(project: HdlProject, top: string): void {
    validateIdentifier(top);
    if (!findProjectTop(declaredUnits(project), top)) { throw new Error('El Top debe ser una entidad o módulo de Sources.'); }
    const raw = JSON.parse(fs.readFileSync(project.projectPath, 'utf8')); raw.top = top;
    fs.writeFileSync(project.projectPath, JSON.stringify(raw, null, 4) + '\n');
}

export function setSimulationLimit(project: HdlProject, limit: string): void {
    const time = simulationTime(limit);
    if (!time) { throw new Error('Indica una duración positiva con su unidad de tiempo.'); }
    const raw = JSON.parse(fs.readFileSync(project.projectPath, 'utf8'));
    raw.simulation = { ...project.simulation, stopTime: time.argument };
    fs.writeFileSync(project.projectPath, JSON.stringify(raw, null, 4) + '\n');
}

/** Create one new owned file, then add only that file to the virtual project. */
export function createHdlFile(project: HdlProject, kind: 'sources' | 'tests', fileName: string): string {
    const ext=project.language==='vhdl'?'.vhd':project.language==='systemverilog'?'.sv':'.v';
    if (!fileName || fileName!==path.basename(fileName) || /[/\\]/.test(fileName) || /^\./.test(fileName)) { throw new Error('Indica solo el nombre del archivo, sin rutas.'); }
    const file=path.join(project.basePath, fileName.includes('.')?fileName:fileName+ext),name=path.basename(file,path.extname(file));
    if (languageOf(file)!==project.language || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) { throw new Error('Usa un nombre y extensión compatibles con el lenguaje del proyecto.'); }
    validateIdentifier(name);
    if (project.language==='vhdl' && (!/^[a-z][a-z0-9_]*$/i.test(name) || /__|_$/.test(name))) { throw new Error('Nombre VHDL: empieza por una letra y evita guiones bajos dobles o al final.'); }
    const text=project.language==='vhdl'
        ? `library ieee;\nuse ieee.std_logic_1164.all;\n\nentity ${name} is\nend entity;\n\narchitecture ${kind==='tests'?'sim':'rtl'} of ${name} is\nbegin\n${kind==='tests'?'    -- Declara las señales e instancia aquí tu DUT.\n    process\n    begin\n        wait for 100 ns;\n        std.env.stop;\n        wait;\n    end process;':'    -- Describe aquí tu circuito y añade sus puertos a la entidad.'}\nend architecture;\n`
        : `\`timescale 1ns/1ps\nmodule ${name};\n${kind==='tests'?`    // Declara las señales e instancia aquí tu DUT.\n    initial begin\n        $dumpfile("wave.vcd");\n        $dumpvars(0, ${name});\n        #100;\n        $finish;\n    end`:'    // Declara aquí los puertos y describe tu circuito.'}\nendmodule\n`;
    fs.writeFileSync(file,text,{flag:'wx'});
    try { editProjectFiles(project,kind,'add',[file]); }
    catch(error) { fs.unlinkSync(file); throw error; }
    return file;
}
