# FutbolLog 2027

Registro personal de partidos de fútbol. Web estática (HTML, CSS y JS sin compilación), instalable como PWA.

## Uso
    python3 -m http.server 8000
Abre http://localhost:8000. Para instalarla en el móvil, publícala con HTTPS (p. ej. GitHub Pages).

## Funciones
- Partidos jugados y pendientes, goleadores (equipo, penalti, propia puerta) y árbitro
- Calendario, búsqueda y filtros
- Estadísticas, balance de tu equipo e imagen resumen
- Fichas de equipo, jugador y estadio; mapa de estadios
- Copia de seguridad JSON, CSV, Google Sheets e importación desde API-Football

## Google Sheets
1. **Antes de nada, exporta una copia** (Ajustes → Exportar todo) y duplica tu hoja.
2. Sigue las instrucciones de la cabecera de `apps-script/Code.gs`.
3. Si ya tenías un script anterior, sustitúyelo e **implementa una versión nueva**: el protocolo ha cambiado y ahora exige token.
4. Guarda URL y token en Ajustes. Pulsa **Sincronizar** y después, si faltan datos en la hoja, **Subir todo**.

Las pestañas deben llamarse `equipos`, `jugadores`, `competiciones`, `estadios` y `partidos`, con `id` en la cabecera.
La pestaña `_borrados` la crea el script.

## API-Football
Crea una cuenta en https://www.api-football.com y guarda la clave en Ajustes.
El plan gratuito limita las peticiones diarias y las temporadas/fechas disponibles.
La clave queda en tu navegador: no publiques la app con la clave escrita en el código.

## Datos
`data/*.csv` son los datos iniciales; después todo vive en el navegador (`localStorage`).

## Pruebas
    node --test tests/*.test.js
Al añadir archivos a la app, inclúyelos en `sw.js` y sube el número de `CACHE`.
