# Iglesia: lateral y acceso desde N-120

## Alcance y referencia

Trabajo local autorizado el 14-10-2026: mejora visual y física del lateral/trasera de la iglesia y su acceso. Referencia principal indicada por el usuario: `/home/ubuntu/mission-bridge/references/montes-de-oca-offroad/villafranca/iglesia-trasera.jpg`. Se utiliza como referencia de forma y composición; sus píxeles no forman parte del juego. No es un levantamiento ni permite inferir cotas exactas.

Repositorio propietario: `/home/ubuntu/.worktrees/montes-de-oca`, HEAD de inicio `caef87e`; la ruta del pedido `/home/kiri_/projects/montes-de-oca-offroad` no existe en este host. Se preservan cambios locales anteriores, incluida la terraza recién corregida y la calzada sin relleno adicional. Sin commit, push ni despliegue para esta tarea, según el nuevo pedido.

## Inspección y comparación inicial

| Aspecto | Referencia real | Estado inicial y decisión |
|---|---|---|
| Posición/orientación | Iglesia lateral a N-120; viviendas frente a la plataforma | Conservar huellas OSM y trazado; ajustar cámara antes de afirmar error geográfico |
| Altura | Calzada inferior, plataforma superior y encuentro contenido | Terraza oriental a Y78 ya corregida; plaza/casas aún no comparten soporte físico. Mejorar localmente |
| Pendiente | Acceso acotado, separado de calzada | Evitar superficie gris extendida siguiendo todo el relieve; crear plataforma y conexión definida |
| Anchura | Acceso entre muros con borde claro | Derivar corredores de vías y huellas existentes; validar anchura y despeje |
| Volumen | Cuerpos escalonados, ventana alta, pilastras y torre detrás | Iglesia extruida a altura uniforme con cubiertas incompletas; mejorar asset existente |
| Material | Mampostería irregular, teja, piedra envejecida | Bloques repetitivos; aislar nuevos materiales de la iglesia/zona local |
| Faltantes | Barandilla, farolas negras, contenedores azules, garajes | Añadir después de resolver geometría y cotas |
| Sobrantes | No grandes planos grises inclinados | Revisar plaza/encuentros y sustituir dentro del área por pavimento contenido |

## Plan de implementación

1. Capturar vista inicial, alturas y coste con cámara equivalente; documentar sistemas existentes.
2. Resolver geometría local de plataformas, acceso, bordillos y muros manteniendo N-120/MDT fuera de la intervención. Usar los mismos triángulos para soporte visual y físico.
3. Articular el asset de iglesia/cubiertas y mantener torre/ancla; mejorar viviendas identificadas por ID y altura plausible, sin modificar otras poblaciones.
4. Aplicar mampostería y teja PBR originales; añadir mobiliario y vegetación discreta anclados a superficies finales, con lotes por material.
5. Añadir colisión local de obstáculos y validar circulación a pie, coche y moto, junto con tipos, pruebas/build y comparación visual de cerca/media.
6. Medir coste desde misma cámara, revisar diff y documentar resultados/limitaciones y captura final.

## Decisión estructural antes de modificar

La locomoción actual usa muestreo de altura y normal, y explícitamente carece de colisión con edificios/muros. Activar `checkCollisions` en una malla no resolvería ese contrato porque los actores no utilizan `moveWithCollisions`. Se añadirá una resolución acotada a este recinto en la capa de integración del mundo, sin sustituir ni modificar la física general. Los demás puntos del mapa conservarán su comportamiento.

## Clasificación de sistemas

- CONSERVAR: CRS EPSG:25830, datum870, MDT, trazado N-120, física general, misión, minimapa, streaming, assets ajenos.
- MEJORAR: iglesia GLB desde generador existente, plataforma local, acceso, muro, materiales específicos, casas identificadas, mobiliario y contacto/sombras local.
- REFACTORIZAR/REEMPLAZAR: ninguno global.

## Validación y resultado

Pendiente de implementación; aquí se registrarán métricas y evidencias observadas, sin dar por completados elementos por compilación solamente.
