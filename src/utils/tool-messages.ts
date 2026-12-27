/**
 * Yosys and its GHDL plugin write notes and warnings to stderr next to the real errors.
 * Only what says it is a note or a warning loses the "Error:" label; anything else keeps it.
 */
export function stderrLabeller(): (line: string) => string {
    // A GHDL diagnostic is followed by the source line and a caret: both belong to it.
    let label = 'Error';
    let excerpt = 0;
    return line => {
        const text = line.trimEnd();
        const located = /:\d+:\d+:(note|warning):/.exec(text);
        if (located) {
            label = located[1] === 'note' ? 'Note' : 'Warning';
            excerpt = 2;
            return `    ${label}: ${text}`;
        }
        if (/^Warning: /.test(text)) {
            excerpt = 0;
            return '    ' + text;
        }
        if (excerpt > 0 && !/\berror\b|:\d+:\d+:/i.test(text)) {
            excerpt = /^\s*\^\s*$/.test(text) ? 0 : excerpt - 1;
            return `    ${label}: ${text}`;
        }
        excerpt = 0;
        return '    Error: ' + text;
    };
}
