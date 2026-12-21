import * as path from 'path';
import { extraToolDirectories } from './tool-search';

/** An explicit binary directory also supports MSYS2 and independently installed tools. */
export function resolveToolchainBinPath(externalBinPath?: string, suitePath?: string): string | undefined {
    if (externalBinPath?.trim()) {
        return path.resolve(externalBinPath.trim());
    }
    if (!suitePath?.trim()) {
        return undefined;
    }
    const root = path.resolve(suitePath.trim());
    return path.basename(root).toLowerCase() === 'bin' ? root : path.join(root, 'bin');
}

/** Keep SystemRoot, TEMP, GHDL_PREFIX and the rest of the host environment. */
export function toolchainEnvironment(
    binPath: string,
    inherited: NodeJS.ProcessEnv = process.env,
    platform: NodeJS.Platform = process.platform,
    extra: string[] = platform === process.platform ? extraToolDirectories() : []
): NodeJS.ProcessEnv {
    if (!binPath.trim()) {
        // No explicit bin folder: the system PATH wins, common install folders are appended as a fallback.
        const separator = platform === 'win32' ? ';' : ':';
        const key = Object.keys(inherited).find(name => platform === 'win32' ? name.toLowerCase() === 'path' : name === 'PATH') || 'PATH';
        const known = (inherited[key] || '').split(separator).filter(Boolean);
        return { ...inherited, [key]: [...known, ...extra.filter(directory => !known.includes(directory))].join(separator) };
    }
    const paths = platform === 'win32' ? path.win32 : path.posix;
    const separator = platform === 'win32' ? ';' : ':';
    const root = paths.resolve(binPath, '..');
    const environment = { ...inherited };
    const keys = Object.keys(environment).filter(key => platform === 'win32' ? key.toLowerCase() === 'path' : key === 'PATH');
    const inheritedPath = keys.map(key => environment[key]).filter(Boolean).join(separator);
    for (const key of keys) {
        delete environment[key];
    }
    environment.PATH = [binPath, paths.join(root, 'lib'), paths.join(root, 'py3bin'), inheritedPath].filter(Boolean).join(separator);
    return environment;
}

/**
 * Windows looks for a program's DLLs next to the .exe and then in PATH. OSS CAD Suite keeps them in ..\lib,
 * so a tool taken from another suite (its nextpnr next to MSYS2) gets its own bin and lib first, only for that process.
 */
export function environmentFor(executable: string, env: NodeJS.ProcessEnv, platform: NodeJS.Platform = process.platform): NodeJS.ProcessEnv {
    if (platform !== 'win32' || !path.win32.isAbsolute(executable)) { return env; }
    const directory = path.win32.dirname(executable);
    const key = Object.keys(env).find(name => name.toLowerCase() === 'path') || 'PATH';
    return { ...env, [key]: [directory, path.win32.join(directory, '..', 'lib'), env[key] || ''].filter(Boolean).join(';') };
}
