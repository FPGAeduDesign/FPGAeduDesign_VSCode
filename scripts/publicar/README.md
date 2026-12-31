# Publicar cambios

Los repositorios se esperan en la misma carpeta: `FPGAeduDesign_VSCode`, `development_boards`, `perfil-github`, `fpgaedudesign-web`.

## Qué actualizar según el cambio

| Si cambia… | Ejecuta | Revisa y haz commit en |
|---|---|---|
| Diagramas de estados (condiciones, disposición) | `comprobar-fsm.cjs`, `diagramas.cjs`, `capturas.cjs` | extensión, `development_boards` |
| Esquemático RTL | `diagramas.cjs`, `capturas.cjs` | extensión, `development_boards`, perfil, web |
| Placa y pines, ondas, bienvenida, temas | `capturas.cjs` | extensión, perfil, web |
| Un ejemplo VHDL | `diagramas.cjs Lite-1k/09_semaforo` (el que sea) | `development_boards` |
| Ondas de un ejemplo | `ondas.cjs Kallpax-Core-20k/09_semaforo [desde hasta] [señales]` (ns) | `development_boards` |
| Un ejemplo nuevo, sin `docs/` | `diagramas.cjs Kallpax-Core-20k/09_semaforo --nuevo` y `ondas.cjs` | `development_boards` |
| Una función nueva o que se quita | además, texto del `README.md` (español e inglés) | extensión; perfil si se nombra |
| Corrección interna sin cambio visible | nada más | extensión |

Todos se ejecutan desde la raíz de la extensión: `node scripts/publicar/<script>`.

## Pasos de una versión

1. Versión en `package.json` y `package-lock.json`; sección `# vX.Y.Z · Título` en `CHANGELOG.md`.
2. `npm run test:ci` y `npm run package:vsix`; instalar el `.vsix` y probarlo.
3. Con el visto bueno: commit, push y tag `vX.Y.Z` (GitHub Actions crea el release).
4. Ejecutar lo que indique la tabla y **mirar las imágenes** antes de subirlas.
5. Commit y push en cada repositorio que cambió.

La web en vivo solo cambia cuando se publica su rama; las capturas se dejan en la rama de trabajo.
Manuales PDF: hoy no describen la extensión.

## Requisitos

OSS CAD Suite (`OSS_CAD_BIN` si no está en `~/tools` o `~/oss-cad-suite`), Brave o Chromium (`NAVEGADOR`), VS Code e ImageMagick.
