# GitHub Actions y herramientas locales · versión 0.2.0

La guía actual está en [README.md](README.md). El asistente ya admite un lenguaje por proyecto: VHDL, Verilog o SystemVerilog.

1. Copia el contenido de `extension/` del ZIP en la raíz del fork, incluyendo `.github/`.
2. Haz commit y push. En Actions, **Build VSIX** genera `vsix-win32-x64` y `vsix-linux-x64`.
3. Descarga el artefacto de tu sistema e instala su `.vsix` desde VS Code. Para una prueba inmediata también se incluyen instaladores en `instaladores/` del ZIP.
4. Configura `fpgaedudesign.Toolchain.binPath` (antes `lushay.Toolchain.binPath`, que sigue funcionando): por ejemplo `C:/msys64/ucrt64/bin` si ahí están tus ejecutables de MSYS2, o el bin de OSS CAD Suite.
5. Comprueba las herramientas desde **FPGAedu: HDL Workbench**. MSYS2 puede contener paquetes/versiones distintos; esta entrega no instala paquetes del sistema automáticamente.
6. Crea un proyecto VHDL y sigue Analizar → Esquemático/FSM → Simular → Generar bitstream.

`vhdlFrontend: "auto"` puede trabajar con un frontend GHDL integrado en Yosys, con el plugin externo, o con `ghdl --synth --out=verilog`. Tener GHDL para simular no implica que el plugin esté instalado. El fallback de síntesis permite usar GHDL por separado si su compilación ofrece esa opción.

El workflow **Verify HDL examples** valida los ejemplos con herramientas reales en Linux y conserva sus resultados. La generación de VSIX Windows no prueba el hardware ni la instalación HDL del usuario. Más detalles, límites y variables de prueba: README y `VERIFICACION/RESULTADOS.md`.
