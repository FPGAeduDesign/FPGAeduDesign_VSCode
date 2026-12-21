/**
 * openFPGALoader output: a short summary for students, the full text when something fails,
 * and a clear diagnosis when the USB programmer cannot be opened.
 */

/** libftdi/libusb could not open the adapter: often transient on Windows, or a driver/permission problem. */
export function usbOpenFailure(text: string): boolean {
    return /unable to open ftdi device|usb_open\(\) failed|LIBUSB_ERROR_(?:ACCESS|BUSY|NO_DEVICE|IO)|JTAG init failed/i.test(text);
}

/** The board was not found at all (cable unplugged or another board). */
export function noDeviceFound(text: string): boolean {
    return /found 0 devices|no device found|Can't find device|cable not found/i.test(text);
}

export class ProgrammerUsbError extends Error {
    constructor(public readonly platform: NodeJS.Platform, public readonly detail: string) {
        super(programmerUsbAdvice(platform));
        this.name = 'ProgrammerUsbError';
    }
}

export function programmerUsbAdvice(platform: NodeJS.Platform): string {
    const causes = platform === 'win32'
        ? 'Cierra otros programas que usen el cable (Gowin Programmer), desconecta y vuelve a conectar la placa y, si sigue igual, instala el driver WinUSB con Zadig en la interfaz 0 del adaptador.'
        : platform === 'linux'
            ? 'Desconecta y vuelve a conectar la placa. Si sigue igual, falta el permiso USB: ejecuta Herramientas → Instalar lo que falta (añade la regla udev) o revisa que ningún otro programa use el cable.'
            : 'Desconecta y vuelve a conectar la placa y revisa que ningún otro programa use el cable.';
    return 'No se pudo abrir el programador USB de la placa. ' + causes;
}

/** Lines worth showing from a verbose or normal openFPGALoader run. */
export function summarizeLoaderOutput(text: string): string[] {
    const lines = text.split(/\r?\n|\r/).map(line => line.trim()).filter(Boolean);
    const summary: string[] = [];
    const add = (line: string) => { if (!summary.includes(line)) { summary.push(line); } };
    const model = lines.find(line => /^model\s/i.test(line))?.replace(/^model\s+/i, '');
    const manufacturer = lines.find(line => /^manufacturer\s/i.test(line))?.replace(/^manufacturer\s+/i, '');
    const idcode = lines.find(line => /^idcode\s+0x/i.test(line))?.replace(/^idcode\s+/i, '');
    if (model || idcode) { add('FPGA encontrada: ' + [manufacturer, model].filter(Boolean).join(' ') + (idcode ? ' (idcode ' + idcode + ')' : '')); }
    if (lines.some(line => /^Erase SRAM/i.test(line))) { add('SRAM borrada'); }
    if (lines.some(line => /Load SRAM.*100/i.test(line))) { add('SRAM escrita: 100 %'); }
    if (lines.some(line => /(?:write|Writing|Flash).*100(?:\.0+)?%/i.test(line) && !/SRAM/i.test(line))) { add('Flash escrita: 100 %'); }
    const crc = lines.find(line => /CRC check/i.test(line));
    if (crc) { add(/success/i.test(crc) ? 'CRC correcto' : 'CRC: ' + crc.replace(/^.*CRC check:?\s*/i, '')); }
    for (const line of lines) { if (/\b(?:error|fail(?:ed)?|unable)\b/i.test(line)) { add(line); } }
    return summary;
}
