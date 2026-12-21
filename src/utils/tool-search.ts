import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/**
 * Places where HDL tools usually live but that a VS Code started from the desktop does not have in PATH:
 * Python virtualenvs (Apicula's gowin_pack), ~/.local/bin (pip --user, pipx), OSS CAD Suite and MSYS2.
 */
export function commonToolDirectories(home = os.homedir(), platform: NodeJS.Platform = process.platform): string[] {
    const win = platform === 'win32', p = win ? path.win32 : path.posix, scripts = win ? 'Scripts' : 'bin';
    const list: string[] = [];
    const venvsIn = (parent: string) => {
        let entries: fs.Dirent[] = [];
        try { entries = fs.readdirSync(parent, { withFileTypes: true }); } catch { return; }
        for (const entry of entries) {
            if (entry.isDirectory() && fs.existsSync(p.join(parent, entry.name, 'pyvenv.cfg'))) { list.push(p.join(parent, entry.name, scripts)); }
        }
    };
    if (win) { list.push('C:\\msys64\\ucrt64\\bin', 'C:\\msys64\\mingw64\\bin'); }
    if (home) {
        list.push(p.join(home, '.local', 'bin'), p.join(home, 'oss-cad-suite', 'bin'));
        // OSS CAD Suite for Windows keeps its DLLs in lib, needed when its tools are found through PATH.
        if (win) { list.push(p.join(home, 'oss-cad-suite', 'lib')); }
        venvsIn(home);
        for (const folder of ['.venvs', '.virtualenvs', 'venvs']) { venvsIn(p.join(home, folder)); }
    }
    list.push(...(win
        ? ['C:\\oss-cad-suite\\bin', 'C:\\oss-cad-suite\\lib']
        : ['/opt/oss-cad-suite/bin', '/usr/local/bin']));
    return [...new Set(list)].filter(directory => { try { return fs.statSync(directory).isDirectory(); } catch { return false; } });
}

let cached: { at: number; list: string[] } | undefined;
/** Cached for a minute: tools are spawned many times per build. */
export function extraToolDirectories(): string[] {
    if (!cached || Date.now() - cached.at > 60000) { cached = { at: Date.now(), list: commonToolDirectories() }; }
    return cached.list;
}
export function forgetToolDirectories(): void { cached = undefined; }

/** Absolute path of an executable in a PATH string, or undefined. */
export function findExecutable(name: string, searchPath: string, platform: NodeJS.Platform = process.platform): string | undefined {
    const win = platform === 'win32', p = win ? path.win32 : path.posix;
    if (p.isAbsolute(name)) { return fs.existsSync(name) || (win && fs.existsSync(name + '.exe')) ? name : undefined; }
    for (const directory of searchPath.split(win ? ';' : ':').filter(Boolean)) {
        for (const candidate of win ? [name + '.exe', name] : [name]) {
            const file = p.join(directory, candidate);
            try { if (fs.statSync(file).isFile()) { return file; } } catch { /* keep looking */ }
        }
    }
    return undefined;
}
