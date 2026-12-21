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
