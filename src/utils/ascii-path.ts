import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

/**
 * Yosys, GHDL and Icarus for Windows are built with MinGW: a path with letters outside ASCII ("Diseño de José")
 * reaches them garbled. They get an ASCII alias of the folder instead: a directory junction (no administrator
 * rights needed) in the Public folder. The user's files are never moved or renamed.
 * FPGAEDU_ASCII_ALIAS=1 turns it on elsewhere (symbolic links), for tests.
 */
const active = () => process.platform === 'win32' || process.env.FPGAEDU_ASCII_ALIAS === '1';
const foreign = /[^\x00-\x7f]/;
const links = new Map<string, string>();

const aliasRoot = () => path.join(process.env.PUBLIC || (process.platform === 'win32' ? 'C:\\Users\\Public' : os.tmpdir()), 'FPGAeduDesign', 'rutas');

/** The shortest prefix of a folder that holds every non-ASCII segment, or undefined. */
function foreignPrefix(directory: string): string | undefined {
    const parts = path.resolve(directory).split(path.sep);
    for (let last = parts.length - 1; last >= 0; last--) {
        if (foreign.test(parts[last])) { return parts.slice(0, last + 1).join(path.sep); }
    }
    return undefined;
}

function alias(target: string): string | undefined {
    const known = links.get(target);
    if (known && fs.existsSync(known)) { return known; }
    try {
        if (!fs.statSync(target).isDirectory()) { return undefined; }
        const root = aliasRoot(), link = path.join(root, crypto.createHash('sha1').update(target).digest('hex').slice(0, 12));
        if (foreign.test(link)) { return undefined; }
        fs.mkdirSync(root, { recursive: true });
        if (!fs.existsSync(link)) { fs.symlinkSync(target, link, 'junction'); }
        links.set(target, link);
        return link;
    } catch { return undefined; }
}

/**
 * Rewrite every mention of a non-ASCII folder in a tool argument or script.
 * `directories` are the folders the text may mention (project, temporary, home).
 */
export function asciiText(text: string, directories: (string | undefined)[] = []): string {
    if (!active() || !foreign.test(text)) { return text; }
    let result = text;
    const prefixes = [...directories, os.tmpdir(), os.homedir()].flatMap(directory => directory ? [foreignPrefix(directory)] : []).filter((value): value is string => Boolean(value));
    // Longest first: a project inside a home folder with accents gets its own, more precise alias.
    for (const prefix of [...new Set(prefixes)].sort((a, b) => b.length - a.length)) {
        const link = alias(prefix);
        if (!link) { continue; }
        // As written, with forward slashes (Yosys commands) and escaped for a Tcl string (doubled backslashes).
        const forms = [(value: string) => value, (value: string) => value.replace(/\\/g, '/'), (value: string) => value.replace(/[\\"$\[\]]/g, '\\$&')];
        for (const [from, to] of forms.map(form => [form(prefix), form(link)])) {
            const pattern = new RegExp(from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?=$|[\\\\/"\';])', process.platform === 'win32' ? 'gi' : 'g');
            result = result.replace(pattern, () => to);
        }
    }
    return result;
}

/** Arguments, working folder and environment as a MinGW tool can read them. */
export function asciiLaunch(executable: string, args: string[], cwd: string, env: NodeJS.ProcessEnv): { executable: string; args: string[]; cwd: string; env: NodeJS.ProcessEnv } {
    if (!active()) { return { executable, args, cwd, env }; }
    // A tool may be started elsewhere (GHDL synthesizes from a temporary folder): the folders named by the arguments count too.
    const directories = [cwd, ...args.filter(arg => path.isAbsolute(arg)).map(arg => path.dirname(arg))];
    const convert = (text: string) => asciiText(text, directories);
    const result = { ...env };
    // Icarus and GHDL write intermediate files to TEMP, which contains the user name.
    for (const name of ['TEMP', 'TMP', 'TMPDIR']) { if (result[name]) { result[name] = convert(result[name]!); } }
    return { executable: convert(executable), args: args.map(convert), cwd: convert(cwd), env: result };
}
