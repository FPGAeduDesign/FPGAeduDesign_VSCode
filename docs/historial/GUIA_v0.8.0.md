# FPGAeduDesign · v0.8.0 · Flujo de trabajo

## Instalar

En VS Code, Extensiones → menú `…` → **Instalar desde VSIX**. Elige el instalador de Linux x64 o Windows x64 de `instaladores/`, acepta actualizar la extensión y ejecuta **Developer: Reload Window** desde Ctrl+Shift+P. El código para desarrollo está en `extension/`; requiere `npm ci` y `npm run compile` antes de F5.

El logo nuevo se utiliza en la barra de actividad y en las cabeceras. Se conserva el archivo original con su transparencia y se amplía la cabecera para aprovecharlo. Los iconos de la barra de actividad siguen el tamaño que establece VS Code.

## Organización

| Barra lateral | Visor derecho |
| --- | --- |
| Proyectos, Fuentes y Testbenches | RTL, FSM y Ondas en pestañas independientes |
| Top y orden de compilación | Explorar jerarquía, selección y salto al código |
| Preparación de simulación | Herramientas para manipular el resultado |
| Catálogo de señales y señales visibles | Cursores A/B, zoom, desplazamiento y lectura |
| Rutas de herramientas | Flancos, formatos y exportación en menús compactos |

Los árboles se pueden plegar y tienen **Contraer todo**. Las fuentes se editan en el editor nativo de VS Code. Los textos, menús y campos siguen sus fuentes y colores de tema. La marca aparece en la categoría de la paleta de comandos; los títulos de las acciones son breves, como **Crear proyecto HDL**.

## Crear y gestionar un proyecto

1. Pulsa el logo y, en Proyectos, **Crear proyecto HDL**. El asistente conserva los pasos Proyecto → Placa → Entorno.
2. Elige VHDL, Verilog o SystemVerilog. Usa PATH automático si tus herramientas ya están en `/usr/bin`; también puedes configurar un directorio bin o rutas individuales.
3. En el árbol del proyecto, el botón `+` de **Fuentes** añade archivos existentes. El de **Testbenches** añade bancos de pruebas. Puedes crear y editar los archivos desde el editor nativo y después incorporarlos al proyecto.
4. El menú contextual de una fuente permite **Subir/Bajar en orden de compilación**. Esto es útil para paquetes y dependencias VHDL.
5. **Quitar del proyecto** elimina la referencia de la configuración; no borra el archivo del disco. Se conserva al menos una fuente.
6. **Seleccionar Top** está en el menú del proyecto y de Diseño. Selecciona la entidad o módulo superior entre los declarados.
7. **Usar como testbench** en un archivo de Testbenches lo activa para la simulación. Hacer clic en su nombre abre el código.

Fuentes y Testbenches son grupos virtuales: no crean carpetas en el disco. La configuración se guarda en `.lushay.json`, conservando las demás opciones. La extensión pide guardar ese JSON si tiene cambios pendientes antes de editarlo desde el árbol. Un proyecto sigue usando un solo lenguaje.

## Simular con o sin testbench

Abre **Simulación → Preparación**. Haz clic en cada valor para cambiarlo con el selector o cuadro nativo de VS Code.

- **Interactivo:** selecciona el módulo, el paso en ns y el número de intervalos. La acción **Ejecutar simulación** de la cabecera prepara el módulo y calcula su respuesta. La primera preparación utiliza los tiempos elegidos.
- **Testbench:** selecciona el archivo y su top. También puedes elegir otro archivo existente desde el selector. La acción **Ejecutar simulación** ejecuta ese banco de pruebas.

Si no hay testbench, puedes utilizar el modo interactivo. En el modo testbench, si falta el archivo activo, se ofrece seleccionarlo antes de ejecutar. Puedes cancelar una operación desde la cabecera de Simulación cuando está en curso.

VHDL conserva el GHW original y utiliza una representación digital para las ondas integradas. Verilog/SystemVerilog produce VCD. Son simulaciones por software con GHDL/Icarus; no son depuración física de la FPGA.

## Elegir señales

Después de preparar o simular aparece la vista **Señales**:

- **En el visor:** señales que ya estás observando. Haz clic para seleccionar una y usa `×` para quitarla del visor.
- **Disponibles:** señales agrupadas por ámbito. Haz clic o usa `+` para añadirlas. El máximo actual es 48 señales visibles.
- Una entrada de un bit en modo interactivo tiene las acciones contextuales **Generar reloj** y **Generar pulso**. Las salidas e internas no ofrecen esos generadores.

Añadir, quitar o seleccionar señales conserva los cursores y el zoom y no vuelve a ejecutar el simulador. El botón de señales en la barra de ondas lleva al árbol lateral. En el visor puedes subir o bajar las señales ya añadidas.

## Trabajar con el resultado

La barra de Ondas contiene los iconos de selección, mano, edición de entradas, ajuste a cambios, reproducción, navegación por cambios y zoom. Los botones tienen nombres accesibles y ayuda al pasar el cursor.

Los menús agrupan opciones de **flancos**, **formato**, **estímulos de la entrada** y **más opciones**. El formato puede aplicarse a una señal o a todas. La edición de estímulos solo está disponible para entradas; los generadores de reloj y pulso requieren un bit. Para un bus, introduce su valor en el menú de estímulos y dibuja sobre la entrada.

La lectura y la navegación usan el cursor A o B activo. Se conservan Δt, el ajuste A–B, las guías, el resumen temporal y Ctrl+rueda. **Más opciones → Guardar archivo de ondas** guarda el GHW/VCD; **Exportar imagen** guarda el diagrama PNG/SVG.

RTL mantiene la representación clásica y la exploración por doble clic. El selector de módulos principal está en Diseño, de modo que el visor evita duplicarlo. FSM mantiene las curvas, edición de disposición, selección con latido y enlaces al código. Las referencias generadas sin una expresión única siguen indicándose como tales.

Abrir o cerrar Herramientas conserva las otras pestañas y su sesión. Una sesión completa de estímulos, cursores y disposición para guardar y reabrir como archivo queda para una etapa posterior.

## Placa y restricciones

Pulsa el archivo de restricciones del proyecto o **Pines**. La imagen de la placa aparece directamente junto a la tabla y a la asignación seleccionada.

1. Selecciona una fila de la tabla, o añade una señal.
2. Puedes escribir el nombre o utilizar **Elegir puerto del top**.
3. Pulsa un pin en la imagen. La fila y el campo Pin se actualizan; la placa permanece visible.
4. Guarda con Ctrl+S. El archivo conserva el formato CST, PCF o LPF correspondiente.

**Ajustar** adapta la imagen al espacio; **100 %** permite trabajar al tamaño original con desplazamiento cuando sea necesario. Se resaltan los pines seleccionados y usados. La placa del proyecto se muestra como referencia; se elige en la creación del proyecto. Se mantienen las nueve imágenes y mapas de pines de Lushay, no perfiles inventados de placas personalizadas.

La tabla utiliza filas nativas para evitar duplicados visuales durante las actualizaciones. Se conservan las opciones de IO, resistencias y plantillas del editor original.

## Validación y siguientes etapas

La entrega incluye pruebas de gestión virtual de archivos, Top, orden de compilación, independencia de vistas, preparación y catálogo de señales. Se validaron simulaciones reales de los tres lenguajes con 64 intervalos de 10 ns y respuesta secuencial. La revisión de navegador comprobó temas claro/oscuro, tamaños de 320–1040 px, tabla sin duplicados, selección sobre la placa y serialización de CST; también cargó los nueve perfiles y comprobó Ajustar/100 %.

Los árboles se probaron con adaptadores de la API de VS Code y se verificaron los dos VSIX. No se ejecutó una sesión gráfica de VS Code en Windows ni programación de una FPGA física en esta entrega.

Las siguientes etapas propuestas están en `PENDIENTES.md`. La cadena de síntesis y programación mantiene los controles de vigencia del bitstream de la versión anterior.
