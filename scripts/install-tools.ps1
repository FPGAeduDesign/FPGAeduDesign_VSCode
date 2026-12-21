<#
FPGAeduDesign HDL Workbench · instalación de herramientas en Windows (MSYS2 UCRT64)

  powershell -ExecutionPolicy Bypass -File scripts\install-tools.ps1
  opciones: -Msys C:\msys64 (carpeta de MSYS2) · -NoSettings (no tocar la configuración de VS Code)

1. Instala MSYS2 con winget si no existe.
2. Instala yosys, ghdl, iverilog, nextpnr, Apicula (gowin_pack) y openFPGALoader en UCRT64.
3. Configura fpgaedudesign.Toolchain.binPath = <MSYS2>\ucrt64\bin en VS Code.
#>
param([string]$Msys = 'C:\msys64', [switch]$NoSettings)
$ErrorActionPreference = 'Stop'
function Say($text) { Write-Host "`n==> $text" -ForegroundColor Cyan }

$bash = Join-Path $Msys 'usr\bin\bash.exe'
if (-not (Test-Path $bash)) {
    Say 'MSYS2 no está instalado: instalando con winget'
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) { throw 'No hay winget. Instala MSYS2 desde https://www.msys2.org y vuelve a ejecutar este script.' }
    winget install --id MSYS2.MSYS2 -e --accept-source-agreements --accept-package-agreements
    if (-not (Test-Path $bash)) { throw "MSYS2 no quedó en $Msys. Indica su carpeta con -Msys." }
}

function Msys([string]$command) {
    $env:MSYSTEM = 'UCRT64'; $env:CHERE_INVOKING = '1'
    & $bash -lc $command 2>&1 | ForEach-Object { Write-Host $_ }
    return $LASTEXITCODE
}

Say 'Actualizando MSYS2 (puede pedir una segunda pasada)'
$null = Msys 'pacman -Syuu --noconfirm'
$null = Msys 'pacman -Syuu --noconfirm'

Say 'Instalando herramientas HDL'
$script = (Resolve-Path (Join-Path $PSScriptRoot 'install-tools-msys2.sh')).Path -replace '\\', '/'
$code = Msys "bash `"`$(cygpath -u '$script')`""

$bin = Join-Path $Msys 'ucrt64\bin'
if (-not $NoSettings) {
    $settings = Join-Path $env:APPDATA 'Code\User\settings.json'
    if (Test-Path $settings) {
        $text = Get-Content $settings -Raw
        if ($text -notmatch 'fpgaedudesign\.Toolchain\.binPath') {
            Copy-Item $settings "$settings.bak" -Force
            $line = '    "fpgaedudesign.Toolchain.binPath": "' + ($bin -replace '\\', '/') + '",'
            $updated = ([regex]'\{').Replace($text, ("{`n" + $line), 1)
            if ($text.Trim() -match '^\{' -and $updated -ne $text) {
                Set-Content $settings $updated -Encoding UTF8
                Say "VS Code: fpgaedudesign.Toolchain.binPath = $bin (copia en settings.json.bak)"
            } else { Say "No se pudo editar settings.json automáticamente: fija fpgaedudesign.Toolchain.binPath = $bin" }
        } else { Say 'VS Code ya tiene fpgaedudesign.Toolchain.binPath: no se cambia.' }
    } else { Say "Abre VS Code y fija fpgaedudesign.Toolchain.binPath = $bin (la extensión también busca ahí por defecto)." }
}

Write-Host @"

Placa por USB (Tang Nano y otras con FTDI): openFPGALoader necesita el driver WinUSB.
  1. Descarga Zadig: https://zadig.akeo.ie
  2. Options > List All Devices, elige «JTAG Debugger (Interface 0)» (o «USB Debugger A»).
  3. Driver: WinUSB > Replace Driver. Solo hace falta una vez por placa.
"@ -ForegroundColor Yellow
if ($code -ne 0) { Write-Host 'Faltan herramientas: revisa los avisos anteriores.' -ForegroundColor Red; exit 1 }
Write-Host 'Todo listo. En VS Code: «Verificar herramientas HDL».' -ForegroundColor Green
