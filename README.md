# Sky Planner

One web app for planning telescope nights from your own spot. It works on a phone and on an iPad, and the same address serves both.

- **Tonight**: whether the night is worth shooting, from an hourly forecast of clouds, haze, seeing, dew and wind, plus a plan of targets that clear your trees. Build my night, Random, Swap one target, and a timeline you can zoom and drag.
- **Sky**: a 3D view of the sky over your skyline at any time of the night.
- **Trace**: kneel where the scope sits and aim at the tops of trees and roofs to record your skyline. The compass correction for your location is worked out on the device.
- **Spots**: your saved spots, with a backup file you can move between devices.

The old addresses still work. The site root and `/planner/` both open the same app.

## What leaves your device

- Your spots, skylines and plans stay in your own browser. Nothing is uploaded.
- For the forecast, the spot's location is rounded to about 1 km and sent to Open-Meteo (open-meteo.com). Forecasts are saved on the device so the app works without a signal.
- Target pictures are DSS2 colour cutouts from the CDS hips2fits service in Strasbourg.

No locations are built in except two public dark sky sites as examples.

## Data sources

- Weather and aerosols: Open-Meteo forecast and air quality APIs (no key). Seeing and haze are estimates.
- Magnetic declination: World Magnetic Model 2025 coefficients, from the MIT-licensed magvar package.
- Stars and constellation lines: d3-celestial, copyright 2015 Olaf Frohn, BSD 3-clause.
- 3D view: three.js, MIT licence.
