# v0.26.3 · Output limpio en cada generación

- El panel **Output** se limpia al empezar a generar el bitstream, para ver solo la ejecución actual. El detalle de cada paso sigue en la barra de estado.

# v0.26.2 · Preparada para la tienda de VS Code

- **Corrección:** en el esquemático, las salidas sin usar de un módulo aparecían unidas entre sí. Ahora cada una se dibuja suelta.
- Icono cuadrado, para que se vea bien en la vista Extensiones.

# v0.26.1 · Bienvenida desde la barra inferior

- El botón **FPGAeduDesign** de la barra inferior abre la página de bienvenida.
- **Corrección:** al cambiar `waves.location` a `editor`, las ondas abiertas no pasaban al editor.

# v0.26.0 · Kallpax Core-20k

- Nueva placa **Kallpax Core-20k V1.0** (GW2AR-18, 100 MHz): foto con zonas de clic, periféricos y restricciones de pines, y el barrido de 8 LEDs como ejemplo. Los LEDs, el amplificador de audio y la transmisión Ethernet quedan con pull-down cuando el diseño no los usa.
- La Kallpax se programa por el cable de su propio programador (`openFPGALoader -c ft2232`).
- Los avisos de nextpnr sobre señales que entran por un pin de reloj y solo van a lógica se resumen en una nota; si la señal sí es un reloj, el aviso se mantiene.
- **Corrección:** al hacer clic en un bloque del RTL sin ningún archivo abierto, el código salía a la derecha. Ahora abre siempre a la izquierda.

# v0.25.1 · Vista «Compuertas» al reabrir

- **Corrección:** al reabrir el esquemático en la vista «Compuertas», el selector mostraba «Interfaz».

# v0.25.0 · Diagramas de estados más claros

- Una flecha marca el estado inicial.
- Las condiciones ya no quedan escritas sobre las flechas.
- Botón para ocultar los lazos «en otro caso».
- **Corrección:** algunas condiciones negadas se mostraban mal (`¬(n = 9 ∧ listo)` salía como `n ≠ 9 ∧ listo`).
- **Corrección:** los valores como `x"01"` salían cortados (`x`) en las condiciones.
- **Corrección:** ya no aparecen transiciones imposibles, que se mostraban como `siempre`.
- Las condiciones se simplifican cuando una comparación ya incluye a otra.
- Tabla de transiciones nueva: una fila por flecha, agrupadas por estado y enlazadas con el diagrama.
- Cada máquina se llama como su señal (`oled · estado`), no «FSM 1».

# v0.24.0 · Vista «Bloques»

- Nueva vista del esquemático: cada registro con su lógica, y la lógica de cada salida, en una sola caja. Doble clic para ver su circuito.
- La ruta de módulos tiene un nivel por módulo, ya sin «Arquitectura» repetido, y al entrar se conserva la vista.
- En la vista de interfaz, los puertos `inout` ya tienen su cable, como los demás.

# v0.23.0 · Esquemático que se puede leer

- Se corrige un dibujo suelto, sin conexiones, que aparecía en módulos con un `case` sin valor por defecto.
- **Arrastra para moverte** y usa el **minimapa** para saber en qué parte estás.
- La leyenda muestra solo los colores que aparecen en el diagrama.

# v0.22.0 · Placa y pines, rediseñada

Para las placas Explorer:

- Los puertos del Top aparecen en tarjetas por periférico; arriba, los que faltan, con un botón para usar el pin sugerido.
- Foto grande de la placa. Debajo pregunta dónde conectar el puerto pendiente; al tocar una zona ofrece sus pines libres.
- El pin se elige en la misma fila, con los nombres impresos en la placa. Los pares del HDMI se distinguen (CK+, CK−, D0+…).
- La placa se muestra parada cuando así se ve más grande; "Parar placa" / "Echar placa" lo cambia.
- Buscador de puertos, barra de avance y "Asignación automática" arriba.

# v0.21.2 · Diagramas de estados completos

- El estado inicial ya no desaparece del diagrama cuando ningún otro vuelve a él (por ejemplo, el arranque de una pantalla). La recuperación que hacía la extensión no funcionaba con el formato de nombres de las versiones nuevas de Yosys.

# v0.21.1 · Zonas de la Lite-1k

- Explorer Lite-1k: las zonas de clic de la foto coinciden con cada componente, y SW1 y SW2 tienen cada uno la suya.

# v0.21.0 · Explorer Lite-1k

- Nueva placa **Explorer Lite-1k V1.0** (GW1NZ-1): foto, periféricos y restricciones de pines. Los pines sin usar quedan con pull-down y los segmentos E y DP en bajo, para que el display no se encienda solo.

# v0.20.0 · Temas FPGAeduDesign

- Tres temas opcionales: **FPGAeduDesign Dark**, **Dim** y **Light**. Se ofrecen en el primer inicio (con **Mantener mi tema** marcado) y con **FPGAeduDesign: Elegir tema**; nunca se cambian solos.
- RTL, FSM y Waves usan los colores de la marca, en temas claros y oscuros.
- RTL: las primitivas de la FPGA (rPLL, OSER10…) y las memorias ya no salen como cajas negras en temas oscuros; tienen color propio, borde discontinuo y leyenda.
- El pie de la vista ya no muestra una versión antigua.

# v0.19.0 · Flujo en la barra de estado

- **Flujo** en la barra de estado: Código, Síntesis, Enrutado, Bitstream y Programar, cada paso con su estado; al pasar el ratón, su tiempo y resultado (celdas, MHz). Al programar muestra el porcentaje. Desde **Flujo** o **Programar** se elige SRAM o Flash.
- Clic en un paso: abre su salida completa.

# v0.18.6 · Output más claro y puertos inout · 2026-12-27

- Output: el aviso `ABC: ... return code 134` de algunos Yosys (Arch Linux) ya no sale en el resumen cuando el resultado ya estaba guardado; la síntesis no cambia.
- FSM y resumen: funcionan con Yosys 0.72 (el de OSS CAD Suite 2026-12-24), que cambió el formato de sus archivos y estadísticas; antes no salía ningún diagrama de estados.
- RTL: los diagramas con buses muy anchos ya no fallan con `Maximum call stack size exceeded`.
- Nuevo `npm run verify:toolchain` para probar versiones nuevas de las herramientas antes de adoptarlas; las pruebas automáticas usan OSS CAD Suite 2026-12-24.
- RTL: los puertos `inout` se conectan con sus bloques y se dibujan a la derecha, con símbolo de doble punta; antes quedaban sueltos.
- Output: muestra un resumen de cada paso (celdas, recursos usados, frecuencia, avisos y errores). La salida completa aparece si algo falla o con el ajuste `fpgaedudesign.output.verbose`.
- Output: con colores según el tema (pasos, correcto, avisos y errores).
- Output: los mensajes de la extensión salen siempre en inglés; la interfaz sigue en el idioma elegido.

# v0.18.5 · Bitstream con cualquier OSS CAD Suite · 2026-12-26

- Bitstream: corrige la 0.18.4, que fallaba con las versiones antiguas de OSS CAD Suite (`you need to specify --vopt family`). Ya no se pasa `--chipdb`; nextpnr encuentra su base de datos a partir de la familia.

# v0.18.4 · Herramientas probadas · 2026-12-26

- El instalador descarga OSS CAD Suite **2026-12-24** en lugar de la última: el `nextpnr` de la del 26 se cierra al generar el bitstream para Gowin.
- Bitstream: ya no falla con `Use either --chipdb or --vopt family, not both` al usar las herramientas de OSS CAD Suite.
- VHDL: en modo automático se comprueba que el complemento GHDL funcione; si se cae, se usa `ghdl --synth`.

# v0.18.3 · Compatibilidad con Yosys nuevo · 2026-12-26

- RTL y FSM: vuelven a funcionar en placas Gowin con Yosys recientes (como el de MSYS2 en Windows), que reparten las primitivas en un archivo por familia.
- RTL: con Yosys 0.72 ya no falla la exportación por los procesos internos de la celda ALU.
- RTL: al pulsar un registro con valor inicial (Verilog y SystemVerilog) se abre su asignación, no su declaración.

# v0.18.2 · Diagramas de estados e interruptores de la Edge-9k · 2026-12-25

- La vista FSM vuelve a funcionar con máquinas sin reset (solo valor inicial): ya no falla Yosys al exportarlas y conserva el estado de arranque.
- Los estados de una enumeración VHDL toman siempre el nombre que les da su declaración.
- FSM: las condiciones se escriben con señales y comparaciones del código, sin cables internos, simplificadas y en varias líneas; las máquinas de hasta 10 estados se disponen en anillo.
- RTL: los diseños con primitivas de Gowin (PLL, serializadores, salidas diferenciales) ya generan sus diagramas.
- RTL: el SVG exportado ya no queda inválido cuando una señal llega a un comparador.
- FSM: si Yosys falla al exportar una máquina de estados, las vistas RTL se siguen mostrando.

- Explorer Edge-9k V1.0: los interruptores DIP 1 a 4 corresponden a los pines 11, 13, 14 y 15, como en el manual y en el componente (estaban en orden inverso).

# v0.18.1 · Explorer Edge-9k en la placa · 2026-12-24

- Explorer Edge-9k V1.0: se compila para **GW1NR-9** (sin «C»); con la 0.18.0 la placa rechazaba el bitstream.
- Pulsadores, interruptores DIP y GPIO se asignan con **pull-down** (las placas FPGAeduDesign los llevan así); sin él se podían leer como encendidos.
- En las placas Explorer, los pines que el diseño no usa quedan con **pull-down** (salvo reloj y Flash): los LEDs, dígitos y el RGB sobrantes se mantienen apagados. LD5 a LD8, cuyas líneas la placa mantiene en alto, se ponen en 0 (drenador abierto).
- El editor de pines toma la placa del proyecto dueño del `.cst`: antes mostraba Tang Nano 9K si no había una carpeta abierta o el proyecto estaba fuera de ella.

# v0.18.0 · Explorer Edge-9k · 2026-12-24

- Nueva placa: **Explorer Edge-9k V1.0** de FPGAeduDesign, con foto de ambas caras y sus periféricos según el esquemático; incluye el ejemplo de barrido de sus 8 LEDs.
- Asignación de pines: **automática** por el nombre de los puertos, **por periférico** (grupo completo), voltaje de cada pin puesto solo y avisos de pines compartidos.
- La compilación activa sola `sspi_as_gpio` / `mspi_as_gpio` cuando los pines lo requieren.
- Las placas ahora se describen con datos (`resources/boards`): agregar una nueva no requiere código.

# v0.17.1 · Hecho en Cusco para el mundo · 2026-12-23

- El primer arranque pregunta el idioma; ya en él, pregunta tu nombre (opcional, solo en tu equipo) y muestra «Cusco en simulación» en ese idioma: un cursor revela el reloj, Machu Picchu, la bandera del Perú como bus y el origen.
- La bienvenida y el README llevan la firma «Hecho en Cusco - Perú para el mundo».
- README en español e inglés.

# v0.17.0 · Español e inglés, y bienvenida · 2026-12-23

- **Idioma**: la primera vez se elige Español o English; se cambia cuando quieras desde Proyectos → «…» → Idioma / Language. Paneles, avisos, menús desplegables y árbol lateral salen en el idioma elegido. Los nombres de comandos y menús siguen el idioma de VS Code.
- **Bienvenida**: instalar y verificar herramientas, crear el ejemplo, redes de FPGAeduDesign, comunidad (WhatsApp, Telegram) y cómo apoyar el proyecto (estrella, Yape o PayPal, talleres). Se reabre desde Proyectos → «…» → Bienvenida.
- El registro de Output y las plantillas de código siguen en español.

# v0.16.7 · Rutas con acentos y ñ en Windows · 2026-12-23

- **Carpetas como `Diseño de José` ya funcionan** en Windows (análisis, simulación, compilación y programación), también cuando los acentos están en el nombre de usuario. Las herramientas reciben un alias sin acentos (una unión de directorio en `C:\Users\Public\FPGAeduDesign`); tus archivos no se mueven ni se renombran.
- Los nombres de los archivos HDL siguen las reglas del lenguaje: sin acentos ni `ñ`.

# v0.16.6 · Referencias RTL en Windows y rutas de herramientas · 2026-12-23

- **Windows, VHDL: las compuertas, sumadores, comparadores y multiplexores vuelven a llevar a su línea.** Algunas versiones de GHDL escriben la posición como `/*# archivo.vhd:17:12 */`; el `#` se tomaba como parte del nombre y la celda se quedaba sin referencia (abría la entidad).
- Incluye las mejoras de rutas de herramientas de la v0.16.5, que no llegó a publicarse como release.

# v0.16.5 · Rutas de herramientas más tolerantes · 2026-12-23

- **Gowin pack puede ser el Python de un entorno virtual** (`~/myenv/bin/python`): se ejecuta como `python -m apycula.gowin_pack`. Antes la etapa del bitstream fallaba con `can't open file '…/GW1N-9C'`.
- **Una ruta de herramienta puede ser su carpeta** (`/usr/bin/`): se usa el ejecutable que hay dentro.

# v0.16.4 · Diagnóstico de referencias RTL · 2026-12-23

- **Todo clic en una celda del RTL llega a Output** (canal FPGAeduDesign). Antes, una celda sin referencia al código no hacía nada al pulsarla; ahora avisa en la barra de estado y anota el origen que dio Yosys, el tipo de celda, el sistema y la ruta del proyecto, para localizar el fallo en Windows.

# v0.16.3 · Instalador de Windows · 2026-12-23

- **Windows, «Instalar lo que falta»**: con Windows PowerShell 5.1 (el de Windows 10/11) el instalador fallaba: lo leía mal y lo rechazaba por un error de sintaxis, y al llamar a MSYS2 perdía unas comillas, así que **no instalaba yosys, ghdl, iverilog, gowin_pack ni openFPGALoader**. Corregido; la CI lo ejecuta ahora con ese mismo PowerShell. Si OSS CAD Suite ya está en `C:\oss-cad-suite`, no se vuelve a descargar.
- Cada clic en una celda del RTL anota en **Output** a qué archivo y línea llevó y si la referencia es exacta.

# v0.16.2 · FSM con nombres y transiciones exactas, RTL sin saltos a la entidad, Windows · 2026-12-21

- **FSM: todos los estados con su nombre**, también en Verilog (`localparam`) y en VHDL cuando la comparación no lo dice (orden del `type … is (…)`, que es como codifica GHDL). Los nombres se contrastan entre sí; si algo no cuadra, no se inventa ninguno.
- **FSM: cada transición lleva a donde está escrita**: la línea de su rama que hace `next_state = DESTINO` (la rama misma si se queda), y la de reset a su `if (reset)` y `state <= …`. Antes podía abrir la rama de otro estado (una comparación compartida) y marcaba también `¬reset`/`¬tick`.
- Las condiciones de la FSM se leen como en tu código (`count = N`), no como las deja la síntesis (`lit = 6`).
- **RTL: ningún componente lleva ya a la declaración de la entidad.** La lógica que crea la síntesis sin posición propia (extracción de FSM en Verilog) toma la de la celda conectada más cercana; un registro, la línea donde se asigna. Comprobado en las tres vistas y los tres lenguajes.
- **Windows (GHDL de MSYS2)**: sus cables internos se llaman `n50` y no `n50_o`; ya no aparecen como «Registro → n50» sino con el nombre de tu diseño.
- **Windows**: las rutas de las fuentes se comparan sin distinguir mayúsculas (`c:\` de VS Code frente a `C:\` de las herramientas) y se aceptan `C:/…` y `/c/…`; la CI de Windows comprueba ahora las referencias RTL/FSM con GHDL y Yosys reales.

# v0.16.1 · Simular sin fallos, clics precisos en el RTL y seguir señales entre niveles · 2026-12-21

- **Simular ya no falla** si VS Code aún no registró la pestaña Ondas del panel (por ejemplo, tras actualizar sin recargar la ventana: `command 'fpgaedu.waves.focus' not found`). Las ondas se abren en el editor y un aviso ofrece recargar.
- **RTL, clic en un componente**: cada celda dice qué es y qué genera («Comparador ≥», «MUX → phase», «Registro → count»); todos los tipos de Yosys traducidos. Un registro lleva a donde se asigna su señal (`count <= …`), no a `rising_edge`.
- El código resalta la línea y **recuadra la expresión exacta** (`phase = "01"`, `i >= N - lit`).
- **Cables**: el de una instancia lleva a su conexión (`lit => lit`, `.lit(lit)`); se nombran como en tu código (`count`), no con alias de síntesis (`u_fsm_lit`, `n102_q`).
- **Barra de la ruta visible**: al seleccionar un cable, de dónde viene y adónde va (`lit — u_fsm.lit → u_leds.lit`).
- **Seguir una señal entre niveles**: «↳ Entrar por u_fsm.lit» abre el submódulo con ese cable seleccionado; «↑ Subir por u_fsm.lit» vuelve al padre con el cable conectado.

# v0.16.0 · Ondas en el panel inferior, programar sin ruido y aceleradores de Apicula · 2026-12-21

- **Ondas en el panel inferior**, como pestaña junto a Output, Terminal y Debug Console: simular ya no crea un tercer grupo de editor. `fpgaedudesign.waves.location = editor` vuelve al formato anterior.
- Cursores y Δt con los decimales que resuelve el zoom (`0.3 ns` en vez de `272.653 ps`); el clic se ajusta al paso del píxel.
- **Programar**: resumen corto (FPGA, SRAM/Flash, CRC, tiempo) en vez de todos los registros; si falla, la salida completa. `fpgaedudesign.programmer.verbose` muestra siempre el detalle.
- Error USB al abrir el programador (`unable to open ftdi device`): un reintento automático y, si sigue, un mensaje con las causas (otro programa, Zadig/WinUSB, udev) y **Reintentar**.
- **Aceleradores de Apicula** (numpy, msgspec, fastcrc): sus avisos se resumen en una nota; *Verificar herramientas* los revisa en el Python de `gowin_pack`. En Linux, *Instalar lo que falta* y el instalador los añaden con pip. En Windows el Python de OSS CAD Suite no puede instalarlos, así que se usa el `gowin_pack` de MSYS2, que ya los trae (la extensión ofrece el cambio).
- Instalador de Windows: corregido un error de sintaxis que impedía ejecutarlo; test que lo vigila.

# v0.15.3 · Submódulos en caja y nombres del código · 2026-12-21

- Al navegar por los submódulos (árbol de Diseño, lista de módulos o doble clic en una instancia) se abre primero su **caja** (interfaz); *Abrir arquitectura* muestra el circuito. El Top sigue abriéndose en su circuito.
- La ruta del RTL muestra el nombre del código (`sweep_fsm`, `led_pattern`) en vez del nombre interno de la síntesis (`sweep_fsm_6`, `led_pattern_6_bf8b…` en VHDL, `$paramod\…` en Verilog).

# v0.15.2 · El HDL abierto desde RTL/FSM ya no queda tapado · 2026-12-21

- Al hacer clic en un bloque del RTL o en un estado de la FSM, el HDL ya no se abre debajo de la vista y desaparece: se abre en el grupo del código o, si la vista está sola, a su lado.

# v0.15.1 · Barrido de LEDs como ejemplo de la placa · 2026-12-21

- **Ejemplo por defecto de la placa: barrido de LEDs** (Tang Nano 9K), en VHDL, Verilog y SystemVerilog. Diseño estructural: `led_sweep_top` solo conecta `reset_gen`, `tick_gen` (0,15 s por paso), la FSM `sweep_fsm` (`FILL_LEFT` → `ALL_OFF` → `FILL_RIGHT`) y `led_pattern` (polaridad de la placa). Con 4 LEDs: `1000 1100 1110 1111 0000 0001 0011 0111 1111` y se repite; en la 9K, con sus 6 LEDs. El testbench verifica dos vueltas completas. Sirve para validar todo el flujo abierto, de RTL a la placa. Autor: Roly S. Gutierrez Benito.
- *Crear proyecto de ejemplo* usa el ejemplo de la placa: el barrido si su perfil define los LEDs; la demo FSM en las demás, hasta que se añadan.
- Los ejemplos `examples/hdl/barrido-leds-*` y el test de integración comprueban en CI, con la cadena de referencia, la jerarquía, la FSM, la simulación y el bitstream de los tres lenguajes.
- CI de instalación: la variante `--system` informa con avisos de lo que falta en cada distribución, en vez de marcarse como fallo.

# v0.15.0 · Herramientas que se instalan solas, flujo completo y ventanas · 2026-12-21

- **Ventanas**: el código queda a la izquierda, RTL y FSM arriba a la derecha y las Ondas en un grupo inferior a todo el ancho, que se crea al abrirlas por primera vez. Las vistas que el usuario mueve se quedan donde las dejó. Nuevos comandos *Disposición: Diseño* y *Disposición: Simulación*, también en la barra de las secciones Diseño y Simulación.
- **Proyecto y Herramientas** dejan de abrir pestañas. *Abrir* lleva al árbol Proyectos de la barra lateral; *Herramientas* usa menús nativos (buscar en PATH, elegir carpeta bin, ruta de una herramienta, verificar) y el resultado de la verificación aparece en Output y como notificación, con acceso directo a configurar lo que falte.
- **Cabecera compacta**: en RTL, FSM y Ondas, la cabecera queda en una sola línea (logo pequeño, vista y lenguaje) y deja más espacio al contenido.
- **Barra compacta de Ondas**: el contexto (testbench o módulo, formato y ⚙ configuración) comparte fila con zoom y escala; reloj y flancos van en la fila de depuración. Si el grupo es bajo (< 320 px) arranca con una sola fila y *Depuración* despliega el resto. El grupo inferior ocupa el 45 % de la altura. Los cursores A/B y Δt van en la misma barra, y la barra de desplazamiento solo aparece al hacer zoom.
- **Nombres repetidos en Ondas**: si dos señales se llaman igual (p. ej. `tb.clk` y `tb.dut.clk`), la menos profunda queda como `clk` y la otra muestra el ámbito mínimo que la distingue (`dut · clk`).
- **Dirección de las señales**: la letra I/S/E bajo cada nombre solo aparece cuando se conoce la dirección (puertos del modo interactivo). En una traza de testbench (VCD/GHW no la guardan) se muestra solo el valor, en lugar de marcar todo como entrada.
- **Instalar lo que falta desde VS Code**: la vista Herramientas muestra cada herramienta con ✓ (y su ruta) o ✗. Si falta alguna, aparecen la fila *Instalar lo que falta*, un aviso en la barra de estado y el botón *Instalar ahora* en los errores. La extensión pide confirmación, ejecuta el instalador incluido en el VSIX como tarea (la terminal admite sudo o confirmaciones de Windows) y vuelve a verificar al terminar. Comando *Instalar herramientas HDL que faltan*.
- **Herramientas encontradas solas**: además del PATH, la extensión busca en `~/.local/bin`, entornos de Python de la carpeta personal (Apicula/gowin_pack), OSS CAD Suite y MSYS2 UCRT64. El PATH del sistema sigue teniendo prioridad.
- **Verificar herramientas** comprueba las siete (yosys, ghdl, nextpnr, empaquetador, iverilog, vvp y openFPGALoader) con su versión y ruta. Nuevo comando *Verificar herramientas HDL*.
- **Programar con un solo botón**: si el bitstream no corresponde a las fuentes, pines y herramientas actuales, se genera antes de programar.
- **Falta una herramienta**: antes de compilar o programar se comprueba que existan; si falta alguna, un aviso la nombra y ofrece *Configurar herramientas* o *Cómo instalarlas*, en lugar de `spawn … ENOENT`.
- **Windows: DLL de cada herramienta**: una herramienta lanzada desde una ruta absoluta (p. ej. nextpnr de OSS CAD Suite junto a MSYS2) recibe su carpeta y su `..\lib` al principio del PATH, solo para ese proceso. Evita el error 0xC0000135 (DLL no encontrada).
- **Scripts de instalación**: `scripts/install-tools.ps1` (Windows, MSYS2) y `scripts/install-tools.sh` (Linux: OSS CAD Suite o paquetes de Debian/Ubuntu, Arch y Fedora; regla udev para la placa).
- **Prueba del flujo completo** con la placa: `npm run test:e2e:flow`.
- **Ondas en ventana aparte**: botón en la pestaña de Ondas y en la sección Simulación para llevarlas a otra ventana (por ejemplo, a un segundo monitor).
- **Proyectos** usan `<nombre>.fpgaedudesign.json`, también los ejemplos. El esquema JSON pasa a ser `fpgaedudesign.schema.json`.
- **Ajustes** pasan de `lushay.*` y `fpgaedu.ui.internalTabs` a `fpgaedudesign.*`.
- **Retirado**: el formato `.lushay.json` y los ajustes `lushay.*` ya no se leen. También se elimina la compilación en la nube de Lushay Labs (`Build.toolchain`, `Build.cloudApiKey`); la síntesis usa siempre las herramientas locales.
- **Retirado de Lushay**: el panel *Module Debugger*, el menú *FPGA Toolchain* de la barra de estado con su selector de proyecto, la consola serie, la terminal, la Flash externa, el testbench con iverilog y el lint con Verilator al guardar. Todo lo que se usa está en el Workbench.
- **Un solo instalador**: sin el módulo nativo `serialport`, el VSIX es universal (Windows, Linux y macOS) y GitHub Actions lo genera en una sola compilación.

# v0.14.2 · MUX legible y proporción de compuertas agrupadas · 2026-11-23

- **Compuertas agrupadas** ajusta el cuerpo y reparte los terminales con una separación regular. La altura crece con las entradas y el ancho conserva la proporción de las primitivas originales. AND, OR y XOR de dos entradas, registros, puertos e instancias mantienen sus símbolos originales. Las etapas con funciones diferentes permanecen separadas.
- **MUX compacto** presenta entradas alineadas y controles con sus nombres HDL, incluidos índices reales de bus. Las condiciones breves quedan visibles; las largas se abrevian y conservan el detalle completo bajo el puntero.
- **Tipo de selección** identifica selección binaria completa, cadenas de prioridad, operadores one-hot y árboles condicionales a partir de la estructura conservada en el análisis.
- **Buses** muestra el ancho en los terminales de datos del MUX y omite la marca externa duplicada del mismo canal.
- **Seguimiento** resalta el terminal concreto del MUX conectado a la ruta seleccionada. Ctrl+clic y Ctrl+Enter consultan el HDL correspondiente; Esc limpia el seguimiento y la referencia.
- **Verificación de dimensiones** compara las plantillas originales y los elementos renderizados con v0.14.1. Las agrupaciones y los ajustes de disposición pertenecen al dibujo del resultado de análisis.

# v0.14.1 · Proporción de compuertas y referencias de rutas · 2026-11-23

- **Compuertas compactas** amplía un 50 % el cuerpo de AND, OR, XOR, NAND, NOR y XNOR de varias entradas, con la altura y separación de terminales de la propuesta aprobada. Las curvas, la burbuja y los anclajes se calculan con el nuevo ancho.
- **Seguimiento de rutas** conserva el resaltado del cable, sus ramas y sus extremos. Se retira el recuadro fijo y el nombre queda disponible al pasar el puntero. Se mantiene el anuncio accesible de la selección.
- **Origen HDL** incorpora Ctrl+clic y Ctrl+Enter sobre una ruta. Las entradas apuntan a su declaración y las señales internas o de salida a los controladores que conservan un origen verificado. Los buses mantienen los orígenes por bit y las ubicaciones múltiples se eligen en el selector nativo. Las referencias se comprueban contra el proyecto y la revisión actuales.
- **Vistas** ofrece Compuertas cuando su circuito difiere de Arquitectura en el módulo inspeccionado. Las referencias de origen y el orden de las propiedades del netlist no producen opciones duplicadas. Un acceso anterior a una vista redundante recupera Arquitectura.
- **Avisos** permite consultar HDL durante una operación y descarta acciones concurrentes que ya estaban bloqueadas. Los avisos antiguos se limpian al cambiar de contexto, iniciar un trabajo o recibir un resultado válido. Las consultas de origen usan la barra de estado y Output; los errores actuales de análisis conservan su indicador y acceso al detalle.

# v0.14.0 · RTL compacto y seguimiento de conexiones · 2026-11-23

- **Vista Compacta** representa cadenas privadas de AND, OR y XOR con compuertas de varias entradas, también para operaciones bit a bit entre buses del mismo ancho. Incluye NAND, NOR y XNOR cuando la inversión pertenece a la salida del grupo. Las señales intermedias declaradas, las conexiones compartidas, los cambios de ancho y los límites de módulo conservan su representación individual.
- **Multiplexores** agrupa árboles privados en un símbolo con sus condiciones de selección. Los selectores S0, S1 y sucesivos identifican cada entrada de control y sus condiciones exactas. Los multiplexores paralelos se identifican como one-hot. Los grupos se limitan a 32 entradas lógicas y 8 alternativas de datos para mantener la lectura.
- **Conexiones** permite seleccionar un cable con clic o teclado, resalta sus ramificaciones y extremos y muestra una etiqueta discreta con su nombre y ancho. El seguimiento distingue identidades eléctricas y bits de bus. Esc o el fondo limpia la selección.
- **Navegación HDL** conserva los orígenes de los elementos reunidos. El acceso al código y la exportación siguen disponibles en la nueva vista.
- **Renderizado** serializa las peticiones al motor de esquemas para mantener los símbolos correctos al alternar vistas. Las agrupaciones se construyen en la proyección del dibujo.

# v0.13.3 · Identidad y presentación de FPGAeduDesign · 2026-11-23

- **Marketplace** adopta el nombre FPGAeduDesign HDL Workbench y la identidad `fpgaedudesign.fpgaedudesign`. Se incorpora a Roly Sandro Gutierrez Benito en los metadatos de autor y a **@rsgb24** en la presentación.
- **Marca visible** utiliza FPGAeduDesign en Output, ajustes, barra de estado y mensajes del simulador.
- **Presentación** reúne las funciones de la extensión, los pasos de uso, las herramientas externas necesarias y los canales de soporte.
- **Empaquetado** comprueba el nombre y editor declarados, y genera los archivos con la marca completa.
- **Instalación** documenta la transición desde la identidad de las versiones de prueba y la preparación de las sesiones bajo la nueva identidad.

# v0.13.2 · Proyectos y jerarquía de Diseño · 2026-11-23

- **Proyectos** incorpora el icono × para quitar una entrada del explorador. El cierre se recuerda incluso para proyectos detectados dentro de la carpeta de trabajo. Abrir de nuevo su archivo de proyecto recupera la entrada.
- **Proyecto activo** pasa a otro proyecto disponible cuando se quita el actual. Al quitar el último, se cierra su sesión de resultados y se limpia la selección de la barra de estado.
- **Diseño** presenta el Top como primera raíz desplegada y anida las instancias con su entidad y nombre. Las FSM aparecen dentro de su módulo. Otros diseños se agrupan al final.
- **Jerarquía** muestra dependencias declaradas antes del análisis y las instancias elaboradas después. Cada aparición tiene su propio identificador y los hijos se cargan al desplegar la rama.

# v0.13.1 · Desglose y mediciones en Waves · 2026-11-17

- **Buses** muestra los bits desde la flecha junto al nombre o con doble clic, tanto en Testbench como en Interactivo. El modo compacto conserva ese acceso y pagina de 32 en 32 cuando hace falta.
- **Selección** resalta la fila sin remontar el gráfico. Al medir, el diagrama se reemplaza completo para mantener la posición vertical.
- **Cursores** permite ocultar A o B desde su marcador y recuperarlo desde su botón de tiempo. La medición Δt queda disponible con ambos visibles.
- **Exportación** está accesible en la barra principal. PNG y SVG conservan los marcadores visibles y sus tiempos en una franja inferior adaptada al tema del editor.

# v0.13.0 · Simulación en milisegundos y FSM inicializadas · 2026-11-16

- **Waves** conserva el desplazamiento temporal en modo simple. La configuración admite tiempos de testbench en ns, µs y ms. En modo interactivo se muestra la duración de la ventana según el paso y los intervalos.
- **Estímulos** incorpora generación aleatoria para entradas escalares y buses, reloj con semiperiodo en intervalos, edición de bus con doble clic y desglose por bits. El editor de valores usa el formato seleccionado y valida el ancho.
- **Recálculo** muestra el estado en un icono fijo del visor y utiliza la revisión HDL guardada. Los mensajes de simulación quedan en Waves y su detalle se consulta en Output. El análisis al guardar agrupa cambios con una espera de 180 ms.
- **Trazas largas** agrupa visualmente transiciones densas al alejarse. La vista integrada indica cuando alcanza su límite y permite guardar el archivo completo.
- **RTL** muestra el ancho con una marca diagonal en los buses de interfaz y en los conductores externos de la arquitectura. El menú de opciones usa iconos alineados.
- **FSM** recupera registros VHDL enumerados e inicializados con un `case` cuando la heurística de Yosys los omite en el flujo GHDL a Verilog. La recuperación trabaja en la vista de análisis.

# v0.12.0 · Diseño, análisis al guardar y visor adaptable · 2026-11-16

- **Diseño** ejecuta el bitstream y la programación en SRAM directamente. Flash y detección están en el menú. Output recibe el detalle de la herramienta. La barra de estado muestra la etapa del bitstream y el porcentaje de escritura cuando lo informa el programador.
- **Analizar al guardar** reanaliza el Top al guardar una fuente. Agrupa guardados, cede el paso a las operaciones manuales y conserva el diagrama anterior si falla el análisis.
- **RTL** concentra la navegación y el ajuste. La selección resalta las líneas de HDL y Esc limpia el resaltado. Conserva la leyenda y usa una nota breve para orígenes aproximados. El dibujo combina inversores privados de un bit con sus compuertas y corrige el relleno de OR, NOR, XOR y XNOR.
- **FSM** identifica el Top cuando no se detectan máquinas. Abre por primera vez el visor en el análisis manual de un Top con una única FSM propia. En RTL hay acceso directo a las máquinas detectadas en toda la jerarquía.
- **Waves** pasa al modo simple en paneles angostos y recupera la depuración, los cursores y la escala al ensancharse. Agrupa flancos, seguimiento, formatos y estímulos, y muestra la salida del simulador en Output.
- **Pines** permite elegir un puerto desde un pin libre o elegir el pin de un puerto desde su fila. Las opciones eléctricas quedan plegadas y Ctrl+S guarda la asignación.

# v0.11.0 · Alta de proyectos con selectores nativos · 2026-11-16

- **Añadir proyecto** reúne vacío, ejemplo y abrir existente en el selector de VS Code. Crear o activar un proyecto deja el editor actual en su sitio. Se heredan las rutas de herramientas activas y las rutas de proyectos abiertos se recuerdan.
- El árbol gestiona Sources, Testbenches, Top y pines. La ficha queda como **Detalles del proyecto HDL** en su menú contextual. Las acciones de Implementación y Programación pasan al menú de Diseño.
- **Analizar RTL** comprueba el Top y muestra el esquema al terminar. Las declaraciones VHDL sin arquitectura muestran la interfaz. La cancelación deja el editor en su sitio.
- Cambiar el modo, módulo, testbench o tiempos de simulación actualiza la barra lateral. **Ejecutar simulación** abre Waves y los resultados tienen acceso directo desde el árbol. Se retiran los accesos duplicados en las cabeceras.

# v0.10.0 · Crear desde cero, Top visible y estados en Waves · 2026-11-04

- Crear proyecto HDL inicia en **Vacío**: configuración, restricciones sin asignaciones y .gitignore; ninguna fuente/testbench de demostración. **Ejemplo** conserva controller/demo_top/demo_tb de forma explícita. Los proyectos nuevos usan listas de archivos explícitas y no incorporan vecinos del disco.
- Sources y Testbenches reciben acciones separadas **Crear archivo** y **Añadir existente**, disponibles en esos grupos y en el proyecto. Se crea un archivo del lenguaje seleccionado en la carpeta del proyecto, se registra únicamente su referencia y se abre en el editor nativo. No se sobrescriben archivos ni se admiten rutas en el nombre. El testbench base debe completarse con señales y DUT.
- Fila **Top** visible dentro del proyecto. El contexto de una fuente y los diseños declarados permiten seleccionarlo. La primera entidad única se establece automáticamente; con varias candidatas se ofrece un selector. Quitar todas las referencias vuelve a un proyecto vacío sin borrar los archivos físicos. Se rechazan nombres de síntesis que solo se parecen al nombre real de una entidad.
- Antes de analizar/implementar se comprueba el Top: un demo_top obsoleto se corrige a la única entidad existente, o se solicita una elección si hay varias. La preparación interactiva usa solo objetivos declarados. Se invalidan resultados cuando cambian fuentes/Top.
- El asistente conserva la ventana y el workspace actuales, incluso si el destino está fuera de sus carpetas. Activa la barra FPGAeduDesign, muestra el nuevo proyecto y cierra el asistente al terminar. Se elimina la llamada automática a Abrir carpeta.
- Herramientas guarda la búsqueda y rutas propias en `toolchain` del proyecto. Se mantiene el uso de PATH, bin y ejecutables individuales, también sin workspace abierto. Los proyectos legados heredan los ajustes del workspace hasta guardar sus herramientas. Cambiar rutas conserva la firma del diseño y la sesión retenida; el bitstream sí queda obsoleto.
- Waves dibuja únicamente guías verticales principales adaptadas al zoom; las marcas menores quedan en la regla superior. Se retiran las líneas horizontales y el fondo de celdas de edición. Un relleno tenue marca los intervalos digitales conocidos en 1.
- Formatos **Auto** y **Estados** con mapas explícitos `waveformStates`. La presentación puede mostrar uno/dos/tres y volver a Bin/Hex sin modificar valores ni simular de nuevo. No se infieren nombres desde una recodificación de síntesis. X/Z conservan su representación.
- Ejemplos de estados en VHDL, Verilog y SystemVerilog, con testbench que verifica diez flancos. VHDL conserva GHW y expone state_view como espejo digital para el visor integrado. Los ejemplos incluyen mapas de etiquetas y documentación de su alcance.
- Regresiones de creación vacía, no incorporación de archivos vecinos, creación sin sobrescribir, cambios de Top, recuperación de demo_top, foco sin Abrir carpeta, herramientas por proyecto y formato de estados. Simulaciones y RTL reales de los tres ejemplos; regresión interactiva de 64 intervalos de 10 ns.

# v0.9.0 · Flancos directos, pines centrados y proyecto sin duplicados · 2026-11-04

- Waves sustituye el desplegable de flancos por botones ↑/↓ independientes, reloj visible y navegación anterior/siguiente. El indicador A/B y el subrayado de los tipos activos usan el color del cursor seleccionado. Subida+bajada recorre ambos tipos; sin tipos activos, las flechas se deshabilitan. La medición Δt y Ajustar A–B se conservan; este último pasa a icono con ayuda.
- El editor CST/PCF/LPF usa centros de pads en una escena común de 600 px. Los marcadores son botones nativos centrados, independientes del tamaño interno del Toolkit. Se mantiene la numeración de los perfiles de placa. Ajustar muestra su porcentaje efectivo; las escalas fijas son 50/75/100/150/200 %, con 100 % = 1:1. Imagen y hitboxes se escalan juntos y permiten desplazamiento. La placa del proyecto aparece como texto legible, sin un selector deshabilitado.
- Las pestañas Proyecto, Crear proyecto HDL, RTL, FSM, Waves, Herramientas, Implementación, Programación y el editor de pines reciben sus iconos correspondientes en variantes clara/oscura. Los iconos proceden del mismo conjunto Codicons usado en las acciones.
- Ondas pasa a Waves; Fuentes pasa a Sources; Preparación de simulación pasa a Configuración. Los IDs de comandos, vistas, archivos de proyecto y estados guardados se conservan.
- Proyecto se convierte en ficha de propiedades: placa, Top, testbench activo, restricciones, orden de compilación y apertura de su JSON. Se eliminan los accesos repetidos de analizar, simular, crear/abrir, implementar y programar. La barra lateral mantiene la gestión y ejecución.
- Crear proyecto HDL mantiene un asistente independiente Proyecto → Placa → Herramientas, con resumen de nombre, lenguaje, ubicación, placa y búsqueda de ejecutables antes de crear. Se retiran el panel antiguo de proyecto y mensajes redundantes de estas dos vistas.
- Se añaden regresiones para filtros de flancos y cursor B, ficha de configuración e iconos de pestañas. La revisión de navegador mide centros sobre el PNG original y verifica escalas, temas y anchos de 320–1040 px.

# v0.8.0 · Preparación lateral y visores de resultados

Logo nuevo con transparencia, cabeceras más amplias e iconos de acciones con títulos breves. Proyectos con grupos virtuales de fuentes/testbenches, añadir/quitar referencias, orden de compilación, selección de Top y testbench activo. Preparación de simulación desde el árbol y nuevo catálogo nativo de señales. El visor de ondas deja los formularios de preparación y concentra navegación, medición, flancos, formatos, edición y exportación en una barra compacta y menús. Se conservan cursores y zoom al gestionar señales y al utilizar Herramientas. La preparación inicial respeta los tiempos elegidos y genera el reloj para todos los intervalos. Pines con placa visible, selección directa, Ajustar/100 %, puntos legibles en ambos temas y tabla nativa sin filas duplicadas; se corrigen índices de inserción para las ediciones. Se mantiene la validación del manifiesto y se excluye dist del VSIX.

# v0.7.1 · Registro del explorador

Corrige el ID del contenedor de la barra de actividad: `fpgaedu.explorer` → `fpgaedu-explorer`. Los cuatro IDs de las vistas y el estado de los grupos se conservan. Se añade validación de contenedores, vistas y eventos antes de compilar/empaquetar y sobre cada VSIX. Las pruebas de árboles ahora comprueban sus registros contra el manifiesto real.

# v0.7.0 · Explorador nativo

Logo en la barra de actividad con árboles de Proyectos, Diseño, Simulación y Herramientas. Grupos plegables, Contraer todo y expansión persistida por espacio de trabajo. Pestañas independientes y sesiones retenidas al abrir/cerrar la configuración. Asistente Proyecto → Placa → Entorno con selección nativa de carpeta, validación y creación sin sobrescribir. Formularios y diagramas adaptados a tema claro/oscuro; FSM petróleo/turquesa. Selección RTL/FSM con latido sobre el contorno real, sin marcos añadidos; Escape o fondo deseleccionan. Puertos de interfaz clásicos, incluido inout. Implementación y programación separadas con estado real de etapa, detección por openFPGALoader, RAM/Flash explícitos y comprobación de vigencia del bitstream. La implementación admite PATH sin exigir un directorio de OSS CAD y descubre nextpnr-himbaechel en PATH.

# v0.6.0 · Jerarquía didáctica y cursor activo

Vista inicial de interfaz de entidad con puertos, disponible antes de la arquitectura. Cajas de instancia grandes y diferenciadas, con entidad e instancia identificadas; navegación de niveles por doble clic. La vista de arquitectura conserva las celdas FSM reales anteriores a fsm_map como bloques amarillos que abren su máquina, junto a la opción de compuertas mapeadas. FSM seleccionada con contorno propio y latido, respetando movimiento reducido. Enlaces al HDL para puertos, instancias y elementos generados, con selección de usos para constantes compartidas y referencias explícitas de declaración/señal cuando corresponde. Ondas con grupos de herramientas, flancos ascendentes/descendentes/ambos en ambas direcciones y lecturas/transporte sobre el cursor activo. Ejercicio de entidad sin arquitectura y pruebas reales de los tres lenguajes.

# v0.5.2 · Diagramas y temas

Colores de controles emparejados con el tema de VS Code, incluido el modo claro y los controles deshabilitados. Selección con contorno, halo y destello breve en RTL/FSM. FSM pequeñas con rutas curvas hacia el exterior y carriles opuestos; modo de edición visual para mover estados, curvaturas y etiquetas, con restauración y persistencia por revisión del diseño. Zoom con Ctrl+rueda en RTL/FSM/Ondas; regla con divisiones principales/secundarias y guías horizontales opcionales. Exportación local PNG/SVG con colores resueltos; los GHW/VCD originales se conservan por separado. La paleta de circuito predeterminada no cambia: tres propuestas se entregan en imágenes.

# v0.5.1 · Formatos, navegación y zoom

Formato por señal o global con valores X/Z preservados, decimal con signo y persistencia por modo. Zoom de ondas por debajo de Ajustar y mayor acercamiento; los diagramas conservan el zoom manual al cambiar de vista o tamaño. FSM con espacio reservado para etiquetas y bucles, referencias conservadas antes de la extracción y soporte de más formatos de posición GHDL/Yosys. Salto al código con selección y revealRange explícitos. Análisis VHDL automático por la ruta GHDL con marcadores originales; bitstream sin cambios. Barra superior nativa como navegación principal, con pestañas internas opcionales.

# v0.5.0 · Nativo compacto

Barra nativa de VS Code con RTL/FSM/Ondas/Pines/Herramientas. Navegación por instancias de módulos con ruta, volver y top estructural; skin Clásico legible de 0.4.0 conservado. Editor visual de restricciones de Lushay integrado, pines sobre imágenes y descubrimiento de puertos en PATH/bin. FSM con referencias a fuentes verificadas, recuperación de marcadores GHDL y nombres de estados cuando existen. Dos cursores visibles A/B, Δt, ajuste a eventos, mano y resumen temporal con extremos ajustables. Herramientas y selección de vistas conservan las sesiones de simulación.

# v0.4.0 · Señales y dos modos de simulación

Navegador jerárquico de señales con búsqueda, añadir/insertar/quitar/reordenar y estado independiente por modo. Interacción real con entradas digitales y buses mediante testbench temporal y GHDL/Icarus, con revisiones para descartar resultados obsoletos. Selección nativa de archivo testbench y top, exportación GHW/VCD y tipografía adaptada a VS Code. Ejemplos y pruebas reales para los tres lenguajes.

# v0.3.0 · Clásico legible

Editor nativo a la izquierda y RTL/FSM/Ondas a la derecha. Skin clásico para la netlist real de Yosys, selección de celdas y enlaces a posiciones de código cuando existen. Panel de herramientas con PATH/bin/overrides que conserva la sesión. Logo FPGAeduDesign y valores por defecto de cuatro espacios y guías para HDL. El motor de simulación mantiene el alcance de v0.2.

# 0.2.0 · FPGAedu HDL Workbench

- Asistente para un proyecto VHDL, Verilog o SystemVerilog y nueve perfiles de placa heredados.
- Ejemplos con jerarquía, reset, FSM de tres estados y testbench con assertions.
- Esquemático RTL por módulos con netlistsvg; extracción real de FSM y KISS2 con Yosys.
- GHDL para simulación VHDL; Icarus para Verilog/SystemVerilog; visor VCD con cursor y pasos.
- Frontend VHDL auto: integrado, plugin o GHDL --synth hacia Verilog.
- Informe de módulos/puertos, invalidación al guardar cambios y cancelación de operaciones.
- Pruebas de interfaz y flujo HDL, CI de referencia y VSIX Linux/Windows x64.
- No incluye proyectos mixtos, breakpoints/control del simulador en vivo ni captura de señales de hardware.

# Change Log

## 0.1.0 (fork)

- Add Windows/Linux GitHub Actions VSIX builds, artifact checks and tag releases.
- Set fork package metadata from the GitHub repository owner during CI.
- Support an explicit external toolchain binary directory, including MSYS2.
- Preserve the host environment for synthesis, routing and pin discovery.
- Add a gowin_pack executable override.

## VHDL integration

### Added

- Local VHDL synthesis through the GHDL Yosys frontend, with ordered source
  files, configurable frontend options and plugin location.
- VHDL-aware pin checking and top-level port discovery in the constraints editor.
- A Tang Nano 9K VHDL example and optional real-toolchain regression tests.

### Changed

- Source discovery includes `.vhd` and `.vhdl`, excluding VHDL testbenches.
- Unsupported VHDL cloud, mixed-language and iVerilog operations report errors.
- Verilator diagnostics are skipped for VHDL projects.

## [0.0.21]

### Added
- Added support for the UPduino 3.1 FPGA board ([PR #12](https://github.com/lushaylabs/lushay-code/pull/12))

### Changed
- Changed debug module migration behavior to backup the old debug module ([PR #9](https://github.com/lushaylabs/lushay-code/pull/9/files))
- Fix to debug module input conversion type ([PR #9](https://github.com/lushaylabs/lushay-code/pull/9/files))

## [0.0.20]

### Added
- Added support to debug registers and wires in the module debugger ([PR #8](https://github.com/lushaylabs/lushay-code/pull/8))
- Added support for `x` and `z` values in the module debugger ([PR #8](https://github.com/lushaylabs/lushay-code/pull/8))

### Changed
- Fixes to dragging in module debugger when window is scrolled ([PR #8](https://github.com/lushaylabs/lushay-code/pull/8))
- Fix to module debugger for himbaechel version

## [0.0.19]

### Added
- Added support for nextpnr-himbaechel
- Added overrideYosysPath, overrideNextpnrPath, overrideOpenFpgaLoaderPath to settings

## [0.0.18]

### Changed
- Fixes to Module Debugger on Windows

## [0.0.17]

### Added
- Visual realtime debugger panel for verilog modules

### Changed
- Fixed PCF file generation by removing comment that broke compatibility

## [0.0.16]

### Added
- iCEStick support
- Visual constraints editor for project icestorm and project trellis
- Cloud build support for tang nano 20k

### Changed
- Fixed to cloud builds for tang nano 9k

## [0.0.15]

### Added
- Cloud builds option for Tang Nano boards using Gowin EDA educational edition

## [0.0.14]

### Added
- Support for new boards and toolchains, OrangeCrab board and Icebreaker board options added to project file powered by project trelis and project icestorm

### Changed
- Fixes to linting
- Fix to constraints editor "Select from Top Module" not trimming line carriage on windows
- Fix to constraints editor pull mode setting pull down to pull up

## [0.0.13]

### Added
- Verilog Linting thanks to verilator

### Changed
- Fix to UART tx/rx `DRIVE` setting ([PR #1](https://github.com/lushaylabs/lushay-code/pull/1))

## [0.0.12]

### Changed
- Fix for port checking, was missing inout ports
- Fix for port selection on windows

## [0.0.11]

### Added
- Added option to choose port name from top module

## [0.0.10]

### Added
- Added pre-build stage to make sure all ports are defined in CST file
- Added project file option to skip this pre-build stage (`skipCstChecking`)

## [0.0.9]

### Added
- Colored output for toolchain output
- Ability to select project file in the bottom bar
- Added instruction for usb setup on ubuntu

### Changed
- Fix for openFPGALoader bin not cased correctly
- updated project file schema to include completions for `nextPnrGowinOptions` and `synthGowinOptions` 
- Fix to comment type in constraints file generation
- Fix to path variable on Mac and linux

## [0.0.8]

### Added
- Added constraints editor for .cst files

## [0.0.7]

### Changed
- Fix to add board to project file schema

## [0.0.6]

### Added
- Added support for more tangnano boards

### Changed
- Updates to Serial console, added auto-reconnect and better messages

## [0.0.5]

### Changed
- Fixes to Serial Console

## [0.0.4]

### Changed
- Updates to README

## [0.0.3]

### Added
- Iverilog Support
- Support for no projectfile
- Way to supply nextpnr / synth_gowin parameters from project file
- New Open terminal command to open a terminal with oss-cad-suite loaded

### Changed
- Removed mandatory fields in projectfile providing defaults for all

## [0.0.2]

### Changed
- Fix to constraints file in projectfile
- Changed key for constraints file

## [0.0.1]
- First release
