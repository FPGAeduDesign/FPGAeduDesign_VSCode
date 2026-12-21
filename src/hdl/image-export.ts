export type ImageFormat = 'svg' | 'png';

/** Decode only the two image types produced by the local renderer. The save path is chosen natively. */
export function decodeDiagramImage(format: ImageFormat, data: unknown): Buffer {
    if (typeof data !== 'string' || data.length > 32 * 1024 * 1024) { throw new Error('Imagen no válida o demasiado grande.'); }
    if (format === 'svg') {
        const externalCss = (data.match(/url\([^)]*\)/gi) || []).some(reference => {
            const target = reference.slice(4, -1).trim().replace(/&quot;|&#34;|&#x22;/gi, '"').replace(/&apos;|&#39;|&#x27;/gi, "'").replace(/^(['"])([\s\S]*)\1$/, '$2');
            return !/^#[\w:.-]+$/.test(target);
        });
        if (!/^\s*<svg\b/i.test(data) || !/\bxmlns=["']http:\/\/www\.w3\.org\/2000\/svg["']/.test(data) || /<\s*(?:script|foreignObject|iframe|object|embed)\b|\son\w+\s*=|<!DOCTYPE|<!ENTITY/i.test(data) || (externalCss || /@import/i.test(data)) || /\b(?:href|src)\s*=\s*["'](?!#)/i.test(data)) { throw new Error('El SVG contiene elementos no admitidos.'); }
        if (data.length > 8 * 1024 * 1024) { throw new Error('El SVG supera el límite de exportación.'); }
        return Buffer.from(data, 'utf8');
    }
    if (format !== 'png' || !/^data:image\/png;base64,[A-Za-z\d+/=]+$/.test(data)) { throw new Error('Formato de imagen no admitido.'); }
    const bytes = Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
    if (bytes.length < 33 || !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) || bytes.toString('ascii', 12, 16) !== 'IHDR') { throw new Error('El contenido no es un PNG válido.'); }
    const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
    if (!width || !height || width > 8192 || height > 8192 || width * height > 16000000) { throw new Error('El PNG supera el tamaño de exportación. Utiliza SVG.'); }
    return bytes;
}
