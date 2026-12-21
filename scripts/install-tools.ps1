<#
FPGAeduDesign HDL Workbench · instalación de herramientas en Windows (MSYS2 UCRT64)

  powershell -ExecutionPolicy Bypass -File scripts\install-tools.ps1
  opciones: -Msys C:\msys64 (carpeta de MSYS2) · -NoSettings (no tocar la configuración de VS Code)

1. Instala MSYS2 con winget si no existe.
2. Instala yosys, ghdl, iverilog, Apicula (gowin_pack) y openFPGALoader en UCRT64.
3. nextpnr de MSYS2 no trae Gowin: si falta nextpnr-himbaechel, lo toma de OSS CAD Suite (%USERPROFILE%\oss-cad-suite).
4. Configura fpgaedudesign.Toolchain.binPath (y, si hizo falta, Build.overrideNextpnrPath) en VS Code.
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
$nextpnr = Join-Path $bin 'nextpnr-himbaechel.exe'
if (-not (Test-Path $nextpnr)) {
    $oss = Join-Path $env:USERPROFILE 'oss-cad-suite'
    $nextpnr = Join-Path $oss 'bin\nextpnr-himbaechel.exe'
    if (-not (Test-Path $nextpnr)) {
        Say 'nextpnr de MSYS2 no soporta Gowin: descargando OSS CAD Suite para Windows (≈ 600 MB)'
        # curl.exe y tar.exe vienen con Windows 10/11. La redirección de releases/latest evita el límite de la API de GitHub.
        $curl = Join-Path $env:SystemRoot 'System32\curl.exe'; $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
        $latest = & $curl -fsSLI -o NUL -w '%{url_effective}' 'https://github.com/YosysHQ/oss-cad-suite-build/releases/latest'
        $tag = ($latest -split '/tag/')[-1]
        if (-not $tag -or $tag -eq $latest) { throw 'No se pudo consultar la última versión de OSS CAD Suite. Revisa tu conexión.' }
        $name = "oss-cad-suite-windows-x64-$($tag -replace '-', '').tgz"
        $archive = Join-Path $env:TEMP $name
        & $curl -fL --progress-bar -o $archive "https://github.com/YosysHQ/oss-cad-suite-build/releases/download/$tag/$name"
        if ($LASTEXITCODE) { throw "No se pudo descargar $name." }
        Say "Descomprimiendo en $oss"
        & $tar -xzf $archive -C $env:USERPROFILE
        Remove-Item $archive -Force
    }
    if (Test-Path $nextpnr) { Write-Host "  ✓ nextpnr-himbaechel  $nextpnr" -ForegroundColor Green }
    else { Write-Host '  ✗ nextpnr-himbaechel  no se pudo instalar' -ForegroundColor Red }
}
# Opcionales: numpy, msgspec y fastcrc aceleran Apicula (gowin_pack) de OSS CAD Suite; sin ellos funciona igual, pero más lento.
foreach ($root in @((Join-Path $env:USERPROFILE 'oss-cad-suite'), 'C:\oss-cad-suite')) {
    if (-not (Test-Path (Join-Path $root 'bin\gowin_pack.exe'))) { continue }
    $py = Get-ChildItem $root -Recurse -Depth 2 -Include 'python3.exe', 'python.exe' -File -ErrorAction SilentlyContinue | Sort-Object { $_.Name -ne 'python3.exe' } | Select-Object -First 1
    if (-not $py) { Write-Host "  ! No se encontró el Python de ${root}: se omiten los aceleradores de Apicula." -ForegroundColor Yellow; continue }
    Say "Aceleradores de Apicula (numpy, msgspec, fastcrc) en $($py.FullName)"
    $env:PATH = (Join-Path $root 'bin') + ';' + (Join-Path $root 'lib') + ';' + $env:PATH
    & $py.FullName -m pip install --disable-pip-version-check --only-binary=:all: numpy msgspec fastcrc 2>&1 | ForEach-Object { Write-Host "  $_" }
    if ($LASTEXITCODE) { Write-Host '  ! No se pudieron instalar los aceleradores: Apicula funciona igual, pero más lento.' -ForegroundColor Yellow }
    else { Write-Host '  ✓ aceleradores de Apicula' -ForegroundColor Green }
}
$missing = @(@('yosys', 'ghdl', 'iverilog', 'vvp', 'gowin_pack', 'openFPGALoader') | Where-Object { -not (Test-Path (Join-Path $bin "$_.exe")) })
if (-not (Test-Path $nextpnr)) { $missing += 'nextpnr-himbaechel' }
$code = if ($missing) { Write-Host "  ✗ Faltan: $($missing -join ', ')" -ForegroundColor Red; 1 } else { 0 }
if (-not $NoSettings) {
    $settings = Join-Path $env:APPDATA 'Code\User\settings.json'
    if (Test-Path $settings) {
        $text = Get-Content $settings -Raw
        if ($text -notmatch 'fpgaedudesign\.Toolchain\.binPath') {
            Copy-Item $settings "$settings.bak" -Force
            $line = '    "fpgaedudesign.Toolchain.binPath": "' + ($bin -replace '\\', '/') + '",'
            if ($nextpnr -notlike "$bin*") { $line += "`n" + '    "fpgaedudesign.Build.overrideNextpnrPath": "' + ($nextpnr -replace '\\', '/') + '",' }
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
