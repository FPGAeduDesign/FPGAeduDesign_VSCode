import * as path from 'path';

/** Current project file format. */
export const PROJECT_SUFFIX = '.fpgaedudesign.json';
/** Format inherited from Lushay Code; still opened, and offered for migration. */
export const LEGACY_PROJECT_SUFFIX = '.lushay.json';
/** Workspace glob that finds both formats. */
export const PROJECT_GLOB = '**/*.{fpgaedudesign,lushay}.json';

export function isLegacyProjectFile(file: string): boolean {
    return file.endsWith(LEGACY_PROJECT_SUFFIX);
}

export function isProjectFile(file: string): boolean {
    return file.endsWith(PROJECT_SUFFIX) || isLegacyProjectFile(file);
}

/** Project name implied by the file name, without either suffix. */
export function projectNameFromFile(file: string): string {
    const base = path.basename(file);
    for (const suffix of [PROJECT_SUFFIX, LEGACY_PROJECT_SUFFIX]) {
        if (base.endsWith(suffix)) { return base.slice(0, -suffix.length); }
    }
    return base.replace(/\.json$/, '');
}

/** Path a legacy project file takes after migration; current files are returned unchanged. */
export function migratedProjectPath(file: string): string {
    return isLegacyProjectFile(file) ? file.slice(0, -LEGACY_PROJECT_SUFFIX.length) + PROJECT_SUFFIX : file;
}

/** Appends the current suffix unless the name already carries one of the two. */
export function withProjectSuffix(name: string): string {
    return isProjectFile(name) ? name : name + PROJECT_SUFFIX;
}

/** Drops a legacy file when its migrated twin sits next to it, so one project is not listed twice. */
export function preferCurrentFormat(files: string[]): string[] {
    const present = new Set(files);
    return files.filter(file => !(isLegacyProjectFile(file) && present.has(migratedProjectPath(file))));
}
