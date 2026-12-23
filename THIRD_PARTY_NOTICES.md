# Créditos y dependencias

FPGAeduDesign HDL Workbench tiene como responsable de su creación, dirección, desarrollo e integración a Roly Sandro Gutierrez Benito, **@rsgb24**, CEO y director general de FPGAeduDesign, Cusco, Perú. Sus aportaciones se distribuyen bajo la licencia MIT de esta entrega.

- Base: Lushay Code, Lushay Labs, MIT. Se conserva `LICENSE` y el README original en `docs/lushay-original/README.md`.
- netlistsvg 1.0.2, Neil Turley, MIT: https://github.com/nturley/netlistsvg. Se incluye su paquete y licencia junto a sus dependencias de producción. ELK/elkjs aporta el cálculo del trazado; conserva su licencia dentro de node_modules.
- Las demás dependencias originales de Lushay (VS Code Webview UI Toolkit, Codicons) conservan sus archivos de licencia en el paquete.
- GHDL, Yosys, Icarus, nextpnr, Apicula, IceStorm, Trellis y openFPGALoader son herramientas externas. No se distribuyen dentro del VSIX ni del ZIP; cada proyecto mantiene sus licencias.
- No se ha copiado código ni recursos de TerosHDL. La similitud está en las funciones educativas solicitadas.

- `resources/hdl/classic.svg` deriva de `netlistsvg/lib/default.svg` (MIT, Neil Turley). Se conservan sus formas y puertos; se adapta el estilo, el espaciado y se omiten dos alias de entrada complementada que no equivalen a NAND/NOR.

## Simple Icons

The social network icons in `resources/welcome/*.svg` come from Simple Icons (https://simpleicons.org), released under CC0 1.0. The names and logos are trademarks of their owners.
