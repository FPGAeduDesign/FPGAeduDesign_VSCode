const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const load = Module._load;
Module._load = function (request, ...rest) { return request === 'vscode' ? {} : load.call(this, request, ...rest); };
const { toEnglish } = require('../out/i18n');

test('messages that reach Output are turned into English; tool output is left as it is', () => {
    const spanish = /[áéíóúñ¿¡]|\b(la|el|no|falló|termino|Operacion|etapa|herramientas?|Revisa|Selecciona)\b/i;
    for (const message of ['Error: La etapa NextPnrStage falló (1). Revisa Output · FPGAeduDesign.', 'Error: Operacion cancelada.', 'Error: La implementación no produjo un bitstream válido. Consulta Registro.', 'Error: yosys termino con 1.',
        'Error: No se encontró la FPGA. Revisa que la placa esté conectada por USB y que el perfil sea Tang Nano 9K.']) {
        assert.doesNotMatch(toEnglish(message), spanish, message + ' → ' + toEnglish(message));
    }
    assert.equal(toEnglish('Error: yosys termino con 1.\nla salida de la herramienta').split('\n')[1], 'la salida de la herramienta');
});
