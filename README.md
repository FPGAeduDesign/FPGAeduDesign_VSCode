# FPGAeduDesign HDL Workbench

![Hecho en Cusco - Perú para el mundo](docs/images/cusco.png)

**FPGAeduDesign** = **FPGA Educación & Diseño**

**Español** · [English](#english)

Entorno de diseño digital para VS Code con soporte de VHDL, Verilog y SystemVerilog. Gestiona proyectos, explora su arquitectura, simula señales, asigna pines y programa la FPGA desde el editor.

| Herramienta | Qué puedes hacer |
|---|---|
| Proyectos | Crear un proyecto vacío o un ejemplo, gestionar Sources y Testbenches, elegir el Top y explorar sus instancias. |
| RTL | Ver el circuito en [cinco vistas](#vistas-del-esquemático), de la caja de la entidad a las compuertas; entrar en cada bloque, seguir conexiones y saltar al HDL. |
| FSM | Ver el diagrama con su estado inicial, leer la tabla de transiciones, saltar al código de cada condición, ajustar la disposición y exportar. |
| Waves | Ejecutar un testbench o editar estímulos interactivos, desglosar buses, generar reloj y valores aleatorios, recorrer flancos y medir con cursores A/B. |
| Flujo | Ver cada paso, desde el código hasta la placa, con su estado, tiempo y resultado (celdas, MHz), y abrir su salida completa. |
| Placa y pines | Asignar puertos por periférico (LEDs, display, pulsadores…) junto a la foto de la placa, o de forma automática, y guardar CST, PCF o LPF según el perfil. |
| Implementación y programación | Generar el bitstream y programar SRAM o Flash con las herramientas del perfil seleccionado. El detalle de ejecución aparece en Output → FPGAeduDesign. |

Los visores RTL, FSM y Waves permiten acercar con Ctrl+rueda y exportar imágenes PNG o SVG. Waves adapta sus controles al ancho del editor y puede simular hasta milisegundos según la configuración y el diseño. La interfaz utiliza los colores del tema claro u oscuro de VS Code.

## Temas

Tres temas opcionales, pensados para que las capturas se vean bien en la web, en GitHub y en documentos. Se ofrecen en el primer inicio y puedes cambiarlos con **FPGAeduDesign: Elegir tema** (`Ctrl+Shift+P`). La extensión funciona igual con cualquier otro tema.

| Dark | Dim | Light |
|---|---|---|
| ![Tema Dark](docs/images/tema-dark.png) | ![Tema Dim](docs/images/tema-dim.png) | ![Tema Light](docs/images/tema-light.png) |
| Web y GitHub | Sesiones largas | LaTeX, papers e impresión |

## Recorrido

Las capturas usan el ejemplo `09_semaforo` de la [Explorer Edge-9k](https://github.com/FPGAeduDesign/development_boards/tree/main/Explorer-Edge-9k/examples), con el tema FPGAeduDesign Dark.

**Proyecto:** fuentes, testbenches, Top y pines en la barra lateral.

![Proyecto y código VHDL](docs/images/proyecto.png)

**RTL:** la arquitectura del diseño; puedes entrar en cada bloque y saltar a su código.

![Vista RTL](docs/images/rtl.png)

**FSM:** los estados y transiciones detectados en tu HDL, con una flecha en el estado inicial. El botón **Ocultar «en otro caso»** quita los lazos que solo significan «se queda donde está».

![Vista FSM](docs/images/fsm.png)

**Tabla de transiciones:** una fila por flecha, agrupadas por estado. Al pulsar una fila se marca la flecha y el código que la produce.

![Tabla de transiciones](docs/images/fsm-tabla.png)

**Ondas:** simulación con cursores, flancos y buses.

![Formas de onda](docs/images/ondas.png)

**Placa y pines:** los puertos agrupados por periférico junto a la foto de tu placa.

![Editor de pines](docs/images/pines.png)

**Flujo:** al generar el bitstream o programar, la **barra de estado**, abajo, muestra en qué paso vas: Código, Síntesis, Enrutado, Bitstream y Programar. Cada uno indica ✓ o ✗ y, al pasar el ratón, cuánto tardó y su resultado principal; al programar se ve el porcentaje. Un clic en un paso abre su salida completa (se guarda en `.fpgaedu_hdl/flow/`). Si cambias fuentes o pines, los pasos se marcan como desactualizados.

![Flujo en la barra de estado](docs/images/flujo.png)

**Implementación:** genera el bitstream y programa la FPGA sin salir del editor.

![Diseño y bitstream listo](docs/images/implementacion.png)

**Bienvenida:** guía en 4 pasos, en español o inglés (botón **FPGAeduDesign** de la barra inferior).

![Página de bienvenida](docs/images/bienvenida.png)

## Vistas del esquemático

Se eligen en **Vista**, arriba del esquemático. Aquí, el mismo módulo (el control del semáforo) en las cinco:

| Vista | Para qué sirve | Ejemplo |
|---|---|---|
| **Interfaz · caja** | Ver solo las entradas y salidas de la entidad. | ![Interfaz](docs/images/vista-interface.png) |
| **Bloques** | Entender el diseño de un vistazo: máquinas de estados, registros, lógica y memorias como cajas que se abren. | ![Bloques](docs/images/vista-blocks.png) |
| **Arquitectura** | Ver el circuito elaborado, con sus operadores, multiplexores y registros. | ![Arquitectura](docs/images/vista-logic.png) |
| **Compacta** | La arquitectura con las cadenas de AND, OR y XOR y los multiplexores reunidos. | ![Compacta](docs/images/vista-compact.png) |
| **Compuertas** | Ver también la lógica que la máquina de estados genera. | ![Compuertas](docs/images/vista-gates.png) |

**Leyenda de colores** (tema oscuro):

| Color | Qué es |
|---|---|
| 🟥 Rojo | Lógica: compuertas, multiplexores, sumas y comparaciones. |
| 🟫 Ocre | Registro (almacena un valor con el reloj). |
| 🟨 Ocre con borde amarillo | Máquina de estados. |
| 🟩 Verde | Puerto de entrada o salida. |
| 🟪 Morado | Constante. |
| 🟦 Azul | Entidad o módulo instanciado. |
| ⬜ Gris azulado | Primitiva o memoria. Con borde discontinuo, en Bloques, un grupo de lógica. |

Pulsa una conexión para resaltar la señal y sus ramificaciones; **Ctrl+clic** sobre el cable lleva a su origen HDL. Un doble clic abre un bloque, y la ruta de arriba te devuelve al nivel anterior. **Esc** limpia la selección.

**Para comenzar**

1. Abre FPGAeduDesign en la barra lateral y pulsa **Añadir proyecto HDL**. Crea uno vacío, elige un ejemplo o abre un archivo `.fpgaedudesign.json`.
2. Crea o añade tus archivos en **Sources**, selecciona el **Top** y pulsa **Analizar RTL** en Diseño.
3. En **Simulación → Configuración**, elige el testbench o el modo interactivo, ajusta los tiempos y ejecuta la simulación.
4. Asigna los pines de tu placa y pulsa **Programar FPGA en SRAM** en Diseño: si el bitstream no está al día, se genera antes. Su menú ofrece la programación en Flash. El avance se sigue en la barra de estado.

**SRAM o Flash:** en SRAM el diseño se borra al apagar la placa; en Flash se conserva y arranca solo. Para elegir, pulsa **Flujo** (o el paso **Programar**) en la barra de estado.

**Herramientas necesarias**

Un solo paquete sirve para Windows, Linux y macOS. Cada proyecto utiliza un lenguaje HDL y un perfil de placa.

| Operación | Herramientas externas |
|---|---|
| Simulación VHDL | GHDL |
| Simulación Verilog o SystemVerilog | Icarus Verilog y vvp |
| Análisis RTL y FSM | Yosys y, para VHDL, GHDL o el frontend configurado |
| Implementación | nextpnr y el empaquetador correspondiente al perfil de FPGA |
| Programación | openFPGALoader |

## Instalar las herramientas

**Desde VS Code**: la vista **Herramientas** muestra cada herramienta con ✓ o ✗. Si falta alguna, pulsa **Instalar lo que falta** (o el aviso de la barra de estado): la extensión ejecuta su instalador en una terminal, donde puedes confirmar con tu contraseña, y al terminar vuelve a comprobarlo todo. No hace falta abrir la terminal a mano.

Los mismos instaladores están en `scripts/`, por si prefieres ejecutarlos tú:

| Sistema | Comando |
|---|---|
| Windows (MSYS2) | `powershell -ExecutionPolicy Bypass -File scripts\install-tools.ps1` |
| Linux, cualquier distribución | `bash scripts/install-tools.sh` |
| Linux con paquetes de la distribución (Debian/Ubuntu/Mint, Arch, Fedora) | `bash scripts/install-tools.sh --system` |

- **Windows** instala MSYS2 con winget si falta, los paquetes UCRT64 (Yosys, GHDL, Icarus, Apicula, openFPGALoader) y fija `fpgaedudesign.Toolchain.binPath`. El nextpnr de MSYS2 (0.7) no soporta Gowin, así que `nextpnr-himbaechel` se toma de OSS CAD Suite en `%USERPROFILE%\oss-cad-suite` y se configura su ruta. Para programar por USB hace falta, una sola vez, el driver WinUSB con [Zadig](https://zadig.akeo.ie); el script explica los pasos.
- **Linux** instala por defecto [OSS CAD Suite](https://github.com/YosysHQ/oss-cad-suite-build) en `~/oss-cad-suite`, con todas las herramientas al día. `--system` usa los paquetes de la distribución cuando existen y Apicula en un entorno de Python. En ambos casos añade una regla udev para programar sin `sudo`.

La versión actual se prueba con OSS CAD Suite **2026-12-24**.

Después, en VS Code, ejecuta **Verificar herramientas HDL**: comprueba las siete herramientas, muestra su versión y de dónde las toma.

La extensión busca en el PATH y también en `~/.local/bin`, entornos de Python de tu carpeta personal, OSS CAD Suite y MSYS2 UCRT64. Si una herramienta está en otro sitio, configura su ruta desde **Herramientas**, mediante un directorio bin o rutas individuales. VHDL conserva el archivo GHW y usa una traza digital para el visor integrado. Verilog y SystemVerilog utilizan VCD.

La [guía de la v0.14.2](GUIA_v0.14.2.md) explica la proporción de las compuertas agrupadas y el MUX compacto. Las guías anteriores detallan [referencias HDL y vistas](docs/historial/GUIA_v0.14.1.md), [vista Compacta](docs/historial/GUIA_v0.14.0.md), [instalación e identidad](docs/historial/GUIA_v0.13.3.md), [simulación y RTL](docs/historial/GUIA_v0.13.0.md), [mediciones y exportación](docs/historial/GUIA_v0.13.1.md) y [proyectos y jerarquía](docs/historial/GUIA_v0.13.2.md). Consulta el [historial de versiones](CHANGELOG.md) para conocer los cambios.

**Creación y dirección del proyecto, desarrollo e integración**

Roly Sandro Gutierrez Benito · **@rsgb24**  
CEO y director general de FPGAeduDesign · Cusco, Perú  
Cinco años de experiencia en hardware reconfigurable.

FPGAeduDesign HDL Workbench se basa en Lushay Code, de Lushay Labs. La distribución incluye la licencia MIT y los avisos de sus dependencias. Consulta los [créditos y licencias de terceros](THIRD_PARTY_NOTICES.md) y el [README del proyecto de base](docs/lushay-original/README.md).

Para comunicar un problema, indica la versión de la extensión, el sistema operativo, el lenguaje, la placa y los pasos para reproducirlo. Adjunta el fragmento correspondiente de Output → FPGAeduDesign, revisando antes sus rutas y datos de proyecto. [Soporte e incidencias](https://github.com/FPGAeduDesign/FPGAeduDesign_VSCode/issues)

## Comunidad y apoyo

[Comunidad de WhatsApp](https://chat.whatsapp.com/IIigqKF1jvv48SNSFCM1Sm) · [Telegram](https://t.me/FPGAeduDesign) · [YouTube](https://www.youtube.com/@FPGAeduDesign) · [TikTok](https://www.tiktok.com/@FPGAeduDesign) · [Instagram](https://www.instagram.com/fpgaedudesign) · [Facebook](https://www.facebook.com/FPGAeduDesign/) · [Web](https://www.fpgaedudesign.com)

La extensión es libre y completa. Si te sirve, puedes dejar una estrella en GitHub, compartirla con tu clase o [invitar un café por PayPal](https://paypal.me/fpgaedudesign). Desde Perú, el QR de Yape está en la página de bienvenida.

## English

![Made in Cusco - Peru for the world](docs/images/cusco-en.png)

FPGAeduDesign stands for **FPGA Education & Design**.

**Themes:** three optional ones (FPGAeduDesign Dark, Dim and Light), offered on first run and with **FPGAeduDesign: Choose theme**.

A digital design environment for VS Code with VHDL, Verilog and SystemVerilog support, made in Cusco, Peru, for the world. Manage projects, explore their architecture, simulate signals, assign pins and program the FPGA from the editor. The extension speaks Spanish and English.

| Tool | What you can do |
|---|---|
| Projects | Create an empty or example project, manage Sources and Testbenches, choose the Top and explore its instances. |
| RTL | Five views (interface, blocks, architecture, compact, gates): open any block, follow connections and jump to the HDL. See the [pictures above](#vistas-del-esquemático). |
| FSM | State diagram with its initial state, a transition table linked to the source, and image export. |
| Waves | Run a testbench or edit interactive stimuli, expand buses, step through edges and measure with A/B cursors. |
| Flow | Follow every step from the sources to the board, with its state, time and result (cells, MHz), and open its full output. |
| Board and pins | Assign ports by peripheral next to the board photo, or automatically (CST, PCF or LPF). |
| Build and program | Generate the bitstream and program SRAM or Flash. |

**Getting started**

1. Open FPGAeduDesign in the side bar and press **Add HDL project**, or open the Welcome page with the **FPGAeduDesign** button in the status bar.
2. Add your files to **Sources**, select the **Top** and press **Analyze RTL**.
3. Choose a testbench or the interactive mode and run the simulation.
4. Assign the pins of your board and press **Program FPGA (SRAM)**; the status bar shows the progress of each step.

**Tools:** the **Tools** view shows what is missing and installs it on Windows and Linux: GHDL (VHDL), Icarus Verilog (Verilog/SystemVerilog), Yosys, nextpnr, the packer of your board and openFPGALoader. See the [screenshots above](#recorrido).

**Community and support:** [WhatsApp community](https://chat.whatsapp.com/IIigqKF1jvv48SNSFCM1Sm) · [Telegram](https://t.me/FPGAeduDesign) · [YouTube](https://www.youtube.com/@FPGAeduDesign) · [Report a bug](https://github.com/FPGAeduDesign/FPGAeduDesign_VSCode/issues). The extension is free, open source and complete. If it helps you, star it on GitHub or [buy us a coffee with PayPal](https://paypal.me/fpgaedudesign).

Created by Roly Sandro Gutierrez Benito, FPGAeduDesign, Cusco, Peru. Based on Lushay Code by Lushay Labs ([credits and licences](THIRD_PARTY_NOTICES.md)).
