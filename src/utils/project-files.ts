import * as fs from 'fs';
import * as path from 'path';

/** Project file format: <name>.fpgaedudesign.json */
export const PROJECT_SUFFIX = '.fpgaedudesign.json';
export const PROJECT_GLOB = '**/*' + PROJECT_SUFFIX;

/** Project name implied by the file name, without the suffix. */
export function projectNameFromFile(file: string): string {
    const base = path.basename(file);
    return base.endsWith(PROJECT_SUFFIX) ? base.slice(0, -PROJECT_SUFFIX.length) : base.replace(/\.json$/, '');
}

/** Appends the suffix unless the name already has it. */
export function withProjectSuffix(name: string): string {
    return name.endsWith(PROJECT_SUFFIX) ? name : name + PROJECT_SUFFIX;
}

/**
 * The project a constraints file belongs to: the nearest project file, in its folder or above, that names it.
 * It does not depend on the folder opened in VS Code, so the editor shows that project's board.
 */
export function projectFileOfConstraints(constraints: string): string | undefined {
    let folder = path.dirname(path.resolve(constraints));
    for (let level = 0; level < 4; level++) {
        let entries: string[] = [];
        try { entries = fs.readdirSync(folder); } catch { return; }
        for (const entry of entries.filter(name => /\.(fpgaedudesign|lushay)\.json$/i.test(name)).sort()) {
            const file = path.join(folder, entry);
            try {
                const named = JSON.parse(fs.readFileSync(file, 'utf8')).constraintsFile || 'pins.cst';
                if (path.resolve(folder, named) === path.resolve(constraints)) { return file; }
            } catch { /* a broken project file must not hide the others */ }
        }
        folder = path.dirname(folder);
    }
    return undefined;
}
