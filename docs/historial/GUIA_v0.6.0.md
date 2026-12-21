# FPGAeduDesign · v0.6.0 · Jerarquía didáctica

## Instalar y comenzar

En VS Code, abre **Extensiones → … → Instalar desde VSIX** y elige el archivo de tu sistema en `instaladores/`, en la raíz del ZIP. Recarga la ventana cuando VS Code lo solicite. Se conserva la identidad `fpgaedudesign.lushay-code-vhdl`, de modo que este VSIX actualiza la versión anterior.

Para probar la jerarquía y la FSM, abre `extension/examples/hdl/demo-vhdl/demo-vhdl.lushay.json` con **FPGAedu: HDL Workbench**. Para dibujar entradas y recorrer registros, usa `extension/examples/interactive/demo-vhdl/demo-vhdl.lushay.json` y prepara `gate_demo` en Estímulos interactivos. Hay ejemplos equivalentes de Verilog y SystemVerilog.

Tus rutas de herramientas se conservan: PATH, `/usr/bin`, un directorio bin o rutas individuales. OSS CAD Suite es opcional. El VSIX incluye sus dependencias de Node. Para desarrollar con F5: abre `extension`, ejecuta `npm ci` y `npm run compile`, y pulsa F5.

## Entidad, instancia y arquitectura

La entidad define los puertos del diseño; su arquitectura implementa la lógica. La nueva vista **Interfaz · caja** representa ese contrato con una caja y sus puertos, y es la presentación inicial.

- Al abrir un proyecto se muestra una vista previa de su declaración, incluso si la entidad todavía no tiene arquitectura. Las anchuras que dependen de genéricos permanecen simbólicas hasta elaborar el diseño.
- Con arquitectura disponible, **Analizar RTL** confirma los puertos con el compilador. El doble clic sobre la caja abre su lógica. Si la vista previa aún no se elaboró, el doble clic inicia el análisis y abre la arquitectura al terminar.
- Si solo existe la entidad, el visor indica que falta la arquitectura. No se genera una circuitería ficticia.
- Dentro de una arquitectura, las entidades instanciadas aparecen en cajas grandes de color azul verdoso: nombre de entidad arriba y nombre de instancia dentro. El doble clic entra a esa instancia.
- La ruta superior conserva los niveles. **Volver** sube un nivel y **Top estructural** muestra la lógica del módulo superior.

El selector **Vista** ofrece Interfaz, Arquitectura con bloques FSM y Compuertas. La representación gráfica de caja no introduce atributos de síntesis ni cambia el HDL.

La vista previa de declaración admite puertos habituales de VHDL, Verilog y SystemVerilog, incluidos grupos de nombres y rangos simbólicos. La elaboración con GHDL/Yosys confirma los tipos y anchuras del diseño real.

Prueba adicional: `examples/learning/entidad-sin-arquitectura/`. Su guía explica cómo pasar de una entidad sin implementación a una arquitectura AND.

## Bloque amarillo de FSM

En **Arquitectura · bloques FSM**, una máquina extraída por Yosys permanece como una celda FSM amarilla, conectada al resto del circuito. El visor usa la netlist anterior a `fsm_map` para conservar esa representación y sus conexiones reales.

El doble clic en el bloque abre la máquina correspondiente. **Volver a RTL** regresa a la arquitectura conservando su ruta. **Compuertas** permite explorar la representación mapeada en lógica y registros.

El bloque aparece cuando Yosys logra extraer la FSM. Una descripción que no se reconoce como FSM conserva su lógica normal. No se agrupan circuitos por su aspecto ni por encontrar una palabra `case` en el archivo.

## Selección y navegación al código

La FSM resalta el contorno del propio estado o transición con un latido suave. Se retiró el círculo exterior añadido en 0.5.2. La preferencia del sistema para reducir movimiento desactiva la animación. RTL conserva su selección visible, con un halo más contenido al ampliar.

Los enlaces distinguen expresiones verificadas por el compilador, declaraciones de puertos/entidades y señales asociadas. Las posiciones puntuales de GHDL seleccionan desde la columna de origen hasta el final de la línea, facilitando localizar el fragmento.

Los puertos, constantes y conexiones de bus también pueden seleccionarse. Una constante puede servir a varios consumidores: si hay varias posiciones verificables, se abre un selector para elegir su uso. Si no se conserva un origen único, el visor lo indica y permite abrir la declaración del módulo. Los elementos optimizados no reciben líneas inventadas.

Los cambios de fuentes invalidan los enlaces anteriores. Guarda y vuelve a analizar para navegar con posiciones actualizadas.

## Ondas y cursor activo

La barra separa selección/desplazamiento, recorrido de eventos, reloj/flancos y formato.

1. Selecciona **A** o **B**. El texto **Valores en A/B** indica el cursor que gobierna las lecturas.
2. Elige el reloj y **↑ Subida**, **↓ Bajada** o **↕ Ambos**. Las flechas recorren el flanco anterior/siguiente de ese tipo, tomando como referencia el cursor activo.
3. **Cambio anterior/siguiente**, Reproducir e Inicio actúan sobre ese mismo cursor. El otro permanece fijo para medir Δt.
4. **Ir a … ns** permite escribir un tiempo y confirmarlo con Enter o el botón de verificación.

Todas las lecturas de entradas, salidas, buses y registros corresponden al tiempo del cursor activo. Se utilizan los valores calculados por GHDL/Icarus tras los eventos de ese instante, conservando la historia de los registros. Mover el cursor recorre el resultado; editar una entrada vuelve a ejecutar la simulación. Las salidas pendientes se identifican mientras se recalculan.

La navegación de subida busca transiciones digitales 0→1 y la de bajada 1→0. Las transiciones desde/hacia X/Z no se presentan como esos flancos digitales. Funciona tanto con el archivo testbench como con los resultados de estímulos interactivos.

Se conservan el formato por señal o global, cursores A/B, mano, resumen temporal, guías, **Ctrl+rueda** en RTL/FSM/Ondas y exportación PNG/SVG. **Guardar ondas** continúa guardando GHW para VHDL o VCD para Verilog/SystemVerilog.

## Validación

Compilación TypeScript correcta. La suite automatizada incluye declaraciones, fuentes, jerarquía, selección, formatos, cursores, flancos, archivos de imagen y controles de simulación. Se ejecuta secuencialmente para mantener acotado el uso de memoria de los visores JSDOM.

Pruebas reales en Linux con VHDL, Verilog y SystemVerilog: GHDL/Yosys e Icarus, entidad e instancia, FSM extraída y su netlist mapeada, enlaces de compuertas y puertos, testbench y simulación interactiva. Se verificó un registro que cambia a 1 en el flanco de 25 ns y su lectura desde el cursor B, manteniendo A fijo.

Pruebas de interfaz en Chromium: temas claro/oscuro, anchuras de 320 a 1024 px, doble clic entre niveles, selección sin aro exterior y movimiento reducido, edición de disposición, zoom y las seis exportaciones PNG/SVG.

Los dos VSIX se inspeccionan para verificar sus recursos, dependencias y binarios nativos. Windows se empaqueta e inspecciona; no se ejecutó VS Code en Windows. Esta entrega no prueba programación física de una placa. Los informes se incluyen en `VALIDACION/`, en la raíz del ZIP.
