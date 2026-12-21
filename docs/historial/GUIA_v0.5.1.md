# FPGAeduDesign · Ajustes de interfaz · 0.5.1

## Actualizar y reconstruir enlaces

Instala el VSIX de `instaladores/` correspondiente a Linux x64 o Windows x64 desde Extensions → `…` → Install from VSIX. Recarga la ventana de VS Code. Abre tu proyecto y pulsa **Analizar RTL**: este paso reconstruye las referencias de origen y la distribución de la FSM. No reutilices una vista analizada por la versión anterior.

## Formato individual o para todas las señales

Selecciona la señal haciendo clic en su nombre en la traza. En **Aplicar a**, elige **Señal seleccionada** o **Todas**. **Formato** ofrece Hex, Bin, decimal sin signo, decimal con signo y Octal. Las señales de un bit conservan su representación lógica 0/1.

El cambio de formato se aplica inmediatamente. Si seleccionas **Todas** y quieres volver a aplicar un formato que ya aparece elegido, pulsa **Aplicar a todas**: se eliminan las excepciones individuales y el formato pasa a ser el predeterminado de ese modo de simulación. Una señal añadida después sigue ese predeterminado. Los formatos individuales se mantienen por nombre/ruta, aunque reordenes la lista o cambies entre testbench e interactivo.

Cambiar el formato no modifica entradas, valores simulados ni el archivo GHW/VCD y no ejecuta una nueva simulación. X/Z siguen siendo estados desconocidos/alta impedancia. Decimal con signo interpreta el bus en complemento a dos; no transforma el tipo HDL de la señal.

## Zoom

Las ondas permiten alejar después de **Ajustar**, hasta 12,5 %, y acercar hasta 4096×. Al alejar por debajo del ajuste se reduce el ancho de la traza y queda espacio libre: no se inventan valores ni se extiende el tiempo simulado. El porcentaje está visible. Los cursores A/B y sus tiempos se mantienen.

En RTL, el zoom manual admite 1–1600 %. En FSM admite 2–1600 %. El ajuste automático deja de reemplazar una escala manual al cambiar de vista o al variar el tamaño del panel. **Ajustar** vuelve a activar el encuadre automático. Usa las barras de desplazamiento cuando el diagrama ampliado no cabe.

## FSM: etiquetas y posiciones de código

Las máquinas pequeñas usan una distribución circular con espacio reservado para las etiquetas y bucles exteriores. Las máquinas mayores usan el motor de distribución ELK que ya acompaña al proyecto. Se conservan curvas, condiciones completas y patrones KISS2.

Cuando aparece `tick` en una unión, la leyenda debajo del diagrama indica la comparación que abrevia; por ejemplo, `tick ≡ count = TICK_CYCLES - 1`. Es una abreviatura visual de esa expresión, no una señal añadida al HDL. Al seleccionar la unión se muestra la condición completa original.

El análisis guarda una copia de la netlist antes de extraer las FSM. Se aprovechan sus comparaciones y posiciones incluso si Yosys elimina después las celdas que las contenían. Se aceptan posiciones `archivo:línea.columna`, `archivo:línea:columna` y `archivo:línea`, y más variantes de las comparaciones generadas por GHDL. Los nombres no se asignan por el orden en que se declararon los estados.

Para VHDL con `vhdlFrontend: "auto"`, las vistas ahora emplean GHDL `--synth --out=verilog`, que permite conservar los marcadores hacia las fuentes originales. Esta elección es del análisis visual; la compilación a bitstream conserva el frontend del proyecto. Los modos explícitos `plugin`/`builtin` siguen respetándose. Si una herramienta omite todas las referencias o hay ambigüedad, se mantiene la indicación de que no existe una posición exacta.

El clic en un estado selecciona su rama y solicita al editor nativo que desplace la vista hasta ella. Una transición puede seleccionar varias líneas que forman su condición. Guardar cambios invalida los resultados; con fuentes modificadas hay que analizar otra vez. Registro informa cuántos estados y transiciones tienen referencias disponibles.

## Accesos superiores

Por defecto se utilizan los íconos de la barra nativa superior: RTL, FSM, Ondas, Pines y Herramientas. Se oculta la fila duplicada de pestañas internas. Puedes recuperarla desde Settings con `fpgaedu.ui.internalTabs`. Las vistas siguen compartiendo el Workbench en esta revisión; las pestañas de editor independientes son la propuesta para la siguiente etapa.

Pines y Herramientas conservan sus flujos de 0.5.0. El selector de placa del editor de pines controla el perfil visual; la placa de compilación está en el `.lushay.json`. Consulta `GUIA_v0.5.0.md` para instalar, navegar el RTL jerárquico y editar pines sobre la imagen.

## Desarrollo y alcance

Copia el contenido de `extension/` a la raíz de tu fork, incluyendo `.github/`. Para desarrollar: `npm ci`, `npm run compile`, F5. Para utilizar el VSIX no necesitas npm ni F5. Las pruebas están en `npm run test:ci`; el informe de esta entrega está en `VERIFICACION/V0.5.1/RESULTADOS.md`.

Se mantienen los motores GHDL/Icarus y los formatos GHW/VCD. Esta revisión no cambia el flujo de bitstream ni ejecuta programación física. Windows está empaquetado e inspeccionado; las pruebas locales se realizaron en Linux.
