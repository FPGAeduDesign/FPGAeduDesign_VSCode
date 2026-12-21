#!/usr/bin/env bash
# FPGAeduDesign HDL Workbench · herramientas en MSYS2 (entorno UCRT64)
# Lo ejecuta install-tools.ps1; también puede lanzarse a mano desde la terminal «MSYS2 UCRT64».
# Cada herramienta tiene nombres de paquete alternativos: se instala el primero que exista en el repositorio.
set -uo pipefail
P=mingw-w64-ucrt-x86_64-
say()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m[!] %s\033[0m\n' "$*"; }

say "Actualizando la base de paquetes"
pacman -Sy --noconfirm

pick() {   # pick <herramienta> <paquete> [alternativas...] → nombre del primero disponible
    local tool="$1"; shift
    for name in "$@"; do pacman -Si "$P$name" >/dev/null 2>&1 && { echo "$P$name"; return 0; }; done
    warn "No hay paquete MSYS2 para $tool (probados: $*)" >&2; return 1
}
wanted=()
add() { local pkg; pkg=$(pick "$@") && wanted+=("$pkg"); }
add python python
add pip python-pip
add yosys yosys
add ghdl ghdl ghdl-llvm ghdl-mcode
add plugin-ghdl ghdl-yosys-plugin yosys-ghdl-plugin
add iverilog iverilog
add nextpnr nextpnr
add openFPGALoader openFPGALoader openfpgaloader
APICULA=0; pkg=$(pick apicula python-apycula) && { wanted+=("$pkg"); APICULA=1; }
# Opcionales que aceleran Apicula; se completan con pip más abajo si MSYS2 no los empaqueta.
pkg=$(pick numpy python-numpy 2>/dev/null) && wanted+=("$pkg")
pkg=$(pick msgspec python-msgspec 2>/dev/null) && wanted+=("$pkg")

say "Instalando: ${wanted[*]#$P}"
pacman -S --needed --noconfirm "${wanted[@]}" || warn "Algún paquete no se pudo instalar; revisa el mensaje de pacman."

if [ "$APICULA" = 0 ]; then
    say "Instalando Apicula (gowin_pack) con pip"
    python -m pip install --upgrade --break-system-packages apycula || python -m pip install --upgrade apycula
fi

accel=$(python -c 'import importlib.util as u;print(" ".join(m for m in ("numpy","msgspec","fastcrc") if not u.find_spec(m)))' 2>/dev/null)
if [ -n "$accel" ]; then
    say "Aceleradores de Apicula que faltan: $accel"
    python -m pip install --disable-pip-version-check --only-binary=:all: --break-system-packages $accel \
        || warn "No se pudieron instalar ($accel): Apicula funciona igual, pero más lento."
fi

say "Verificación (/ucrt64/bin)"
fail=0
for tool in yosys ghdl iverilog vvp nextpnr-himbaechel gowin_pack openFPGALoader; do
    if p=$(command -v "$tool"); then printf '  \033[32m✓\033[0m %-20s %s\n' "$tool" "$(cygpath -w "$p")"
    else printf '  \033[31m✗\033[0m %-20s no encontrado\n' "$tool"; fail=1; fi
done
if ! command -v nextpnr-himbaechel >/dev/null; then
    warn "nextpnr instalado: $(cd /ucrt64/bin && ls nextpnr* 2>/dev/null | tr '\n' ' ')"
    warn "versión: $(pacman -Q ${P}nextpnr 2>/dev/null)"
fi
exit $fail
