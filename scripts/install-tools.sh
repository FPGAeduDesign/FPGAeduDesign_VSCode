#!/usr/bin/env bash
# FPGAeduDesign HDL Workbench · instalación de herramientas en Linux
#
#   bash scripts/install-tools.sh            OSS CAD Suite en ~/oss-cad-suite (recomendado, cualquier distribución)
#   bash scripts/install-tools.sh --system   paquetes de la distribución (apt, pacman o dnf), cuando existan
#   opciones: --no-udev (no instalar la regla USB) · --yes (no preguntar)
#
# OSS CAD Suite incluye yosys, ghdl (+ plugin de Yosys), iverilog, nextpnr-himbaechel, gowin_pack y openFPGALoader.
set -euo pipefail

METHOD=oss; UDEV=1; YES=0
for arg in "$@"; do
    case "$arg" in
        --system) METHOD=system ;;
        --oss) METHOD=oss ;;
        --no-udev) UDEV=0 ;;
        --yes|-y) YES=1 ;;
        -h|--help) sed -n '2,9p' "$0"; exit 0 ;;
        *) echo "Opción desconocida: $arg" >&2; exit 2 ;;
    esac
done

say()  { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m[!] %s\033[0m\n' "$*"; }
ask()  { [ "$YES" = 1 ] && return 0; read -r -p "$1 [S/n] " r; [[ -z "$r" || "$r" =~ ^[sSyY] ]]; }
SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"

# Distribución: ID / ID_LIKE de /etc/os-release
. /etc/os-release 2>/dev/null || true
FAMILY=other
case " ${ID:-} ${ID_LIKE:-} " in
    *" debian "*|*" ubuntu "*) FAMILY=debian ;;
    *" arch "*) FAMILY=arch ;;
    *" fedora "*|*" rhel "*) FAMILY=fedora ;;
esac
say "Sistema: ${PRETTY_NAME:-Linux} (familia: $FAMILY) · método: $METHOD"

pkg_install() {   # instala los paquetes que existan en la distribución; informa de los que no
    local found=() missing=()
    for pkg in "$@"; do
        case "$FAMILY" in
            debian) apt-cache show "$pkg" >/dev/null 2>&1 && found+=("$pkg") || missing+=("$pkg") ;;
            arch)   pacman -Si "$pkg" >/dev/null 2>&1 && found+=("$pkg") || missing+=("$pkg") ;;
            fedora) dnf -q info "$pkg" >/dev/null 2>&1 && found+=("$pkg") || missing+=("$pkg") ;;
        esac
    done
    if [ ${#found[@]} -gt 0 ]; then
        case "$FAMILY" in
            debian) $SUDO apt-get install -y "${found[@]}" ;;
            arch)   $SUDO pacman -S --needed --noconfirm "${found[@]}" ;;
            fedora) $SUDO dnf install -y "${found[@]}" ;;
        esac
    fi
    [ ${#missing[@]} -gt 0 ] && warn "No disponibles en $FAMILY: ${missing[*]}"
    return 0
}

base_tools() {
    case "$FAMILY" in
        debian) $SUDO apt-get update -y; pkg_install curl ca-certificates tar python3 python3-venv ;;
        arch)   $SUDO pacman -Sy --noconfirm; pkg_install curl ca-certificates tar python ;;
        fedora) pkg_install curl ca-certificates tar python3 ;;
        *) command -v curl >/dev/null && command -v tar >/dev/null || { warn "Instala curl y tar con el gestor de tu distribución."; exit 1; } ;;
    esac
}

install_oss() {
    local arch dest="$HOME/oss-cad-suite" url
    case "$(uname -m)" in x86_64) arch=x64 ;; aarch64|arm64) arch=arm64 ;; *) warn "Arquitectura $(uname -m) no soportada por OSS CAD Suite."; exit 1 ;; esac
    say "Buscando la última versión de OSS CAD Suite (linux-$arch)"
    # La redirección de releases/latest da la fecha de la versión sin pasar por la API (que limita a 60 consultas/hora).
    local tag
    tag=$(curl -fsSLI -o /dev/null -w '%{url_effective}' https://github.com/YosysHQ/oss-cad-suite-build/releases/latest | sed 's#.*/tag/##')
    [ -n "$tag" ] || { warn "No se pudo consultar la última versión. Revisa tu conexión."; exit 1; }
    url="https://github.com/YosysHQ/oss-cad-suite-build/releases/download/$tag/oss-cad-suite-linux-$arch-${tag//-/}.tgz"
    echo "$url"
    if [ -d "$dest" ]; then
        ask "Ya existe $dest. ¿Reemplazarlo por la versión nueva?" || { echo "Se mantiene la instalación actual."; return 0; }
        rm -rf "$dest.old"; mv "$dest" "$dest.old"
    fi
    local tmp; tmp=$(mktemp -d)
    say "Descargando (≈ 500 MB, puede tardar)"
    curl -fL --progress-bar "$url" -o "$tmp/oss.tgz"
    say "Descomprimiendo en $dest"
    tar -xzf "$tmp/oss.tgz" -C "$HOME"
    rm -rf "$tmp" "$dest.old"
    TOOLBIN="$dest/bin"
}

# Opcionales: numpy, msgspec y fastcrc hacen más rápido Apicula (gowin_pack); sin ellos funciona igual.
ACCEL_PY=""
accelerators() {
    local py="$1"; [ -x "$py" ] || { warn "No se encontró el Python de Apicula: se omiten sus aceleradores."; return 0; }
    ACCEL_PY="$py"
    say "Aceleradores de Apicula (numpy, msgspec, fastcrc)"
    "$py" -m pip install --disable-pip-version-check --only-binary=:all: numpy msgspec fastcrc \
        || warn "No se pudieron instalar los aceleradores: Apicula funciona igual, pero más lento."
}

install_system() {
    say "Instalando paquetes de la distribución"
    case "$FAMILY" in
        debian) pkg_install yosys ghdl yosys-plugin-ghdl iverilog nextpnr-himbaechel nextpnr-gowin openfpgaloader ;;
        arch)   pkg_install yosys ghdl iverilog nextpnr openfpgaloader ;;
        fedora) pkg_install yosys ghdl iverilog nextpnr openFPGALoader ;;
        *) warn "Distribución no reconocida: usa el método recomendado (sin --system)."; exit 1 ;;
    esac
    say "Instalando Apicula (gowin_pack) en ~/.venvs/fpgaedudesign"
    python3 -m venv "$HOME/.venvs/fpgaedudesign"
    "$HOME/.venvs/fpgaedudesign/bin/pip" install --upgrade apycula
    accelerators "$HOME/.venvs/fpgaedudesign/bin/python"
    TOOLBIN=""
}

install_udev() {
    local rule=/etc/udev/rules.d/99-fpgaedudesign.rules
    say "Permiso USB para programar sin sudo ($rule)"
    $SUDO tee "$rule" >/dev/null <<'RULES'
# FPGAeduDesign: acceso a programadores FTDI (Tang Nano 9K/20K/4K y otras placas) para el usuario con sesión activa
SUBSYSTEM=="usb", ATTRS{idVendor}=="0403", ATTRS{idProduct}=="6010", MODE="0664", TAG+="uaccess"
SUBSYSTEM=="usb", ATTRS{idVendor}=="0403", ATTRS{idProduct}=="6014", MODE="0664", TAG+="uaccess"
SUBSYSTEM=="usb", ATTRS{idVendor}=="0403", ATTRS{idProduct}=="6001", MODE="0664", TAG+="uaccess"
RULES
    $SUDO udevadm control --reload-rules && $SUDO udevadm trigger || true
    echo "Si la placa ya estaba conectada, desconéctala y vuelve a conectarla."
}

verify() {
    say "Verificación"
    local search="${TOOLBIN:+$TOOLBIN:}$PATH:$HOME/.local/bin:$HOME/.venvs/fpgaedudesign/bin" fail=0
    for tool in yosys ghdl iverilog vvp nextpnr-himbaechel gowin_pack openFPGALoader; do
        if p=$(PATH="$search" command -v "$tool"); then printf '  \033[32m✓\033[0m %-20s %s\n' "$tool" "$p"
        else printf '  \033[31m✗\033[0m %-20s no encontrado\n' "$tool"; fail=1; fi
    done
    if [ -n "$ACCEL_PY" ]; then
        if "$ACCEL_PY" -c 'import numpy, msgspec, fastcrc' 2>/dev/null; then printf '  \033[32m✓\033[0m %-20s %s\n' "aceleradores" "numpy, msgspec, fastcrc"
        else printf '  \033[33m!\033[0m %-20s %s\n' "aceleradores" "incompletos (opcional: Apicula funciona, pero más lento)"; fi
    fi
    [ "$fail" = 0 ] && echo "Todo listo. En VS Code: «Verificar herramientas HDL» para confirmarlo." \
        || warn "Faltan herramientas. Prueba el método recomendado: bash $0 (sin --system)."
    return "$fail"
}

base_tools
TOOLBIN=""
if [ "$METHOD" = oss ]; then
    install_oss
    for py in "$HOME/oss-cad-suite/bin/python3" "$HOME/oss-cad-suite/py3bin/python3"; do [ -x "$py" ] && { accelerators "$py"; break; }; done
else install_system; fi
[ "$UDEV" = 1 ] && install_udev
status=0; verify || status=1
[ -n "$TOOLBIN" ] && echo "La extensión encuentra $TOOLBIN sola. Si prefieres fijarlo: ajuste fpgaedudesign.Toolchain.binPath = $TOOLBIN"
exit "$status"
