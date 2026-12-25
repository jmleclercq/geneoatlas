# GeneoAtlas

[English](README.md) · [Français](README.fr.md) · **Español**

Explore su árbol genealógico en un mapa.

## Funciones
- Importación de un archivo GEDCOM y localización de sus lugares
- Recorrido vital animado, seguido por un pequeño personaje
- Antepasados coloreados por rama
- Ciudades donde la familia fue más numerosa
- Direcciones detectadas en sus notas, para confirmar
- Añada domicilios en cualquier lugar del mundo, corrija lugares y fechas
- Una imagen de cada dirección, fachada o vista aérea, que se guarda con un clic
- Fotos de casas y tiendas que usted añade
- La lista de sus cambios para anotar en su programa de genealogía, y sus fotos
- Inglés, francés, español · temas claro, oscuro y pergamino

## Privacidad
No hay servidor ni cuenta. El GEDCOM y las fotos permanecen en su navegador. Estas peticiones sí salen del dispositivo:
- los nombres de lugares, enviados para localizarlos (solo si usted lo pide): los franceses al [geocodificador del IGN](https://geoservices.ign.fr), los demás a [Nominatim](https://nominatim.openstreetmap.org), y a [Photon](https://photon.komoot.io) como último recurso
- el mapa base de [OpenFreeMap](https://openfreemap.org)
- la posición del lugar mostrado, enviada a Wikimedia Commons para mostrar vistas cercanas, y las imágenes enlazadas en el GEDCOM
- las direcciones del lugar mostrado, enviadas a los geocodificadores de IGN y Nominatim, y sus posiciones, enviadas a IGN (vistas aéreas), Panoramax (fotos de calle) y Wikimedia Commons
- las búsquedas de direcciones (solo si usted lo pide); los demás sitios de imágenes solo se abren al pulsar su enlace

Las personas vivas se ocultan por defecto. Un navegador puede borrar sus datos: elija una carpeta de trabajo o guarde su trabajo en un archivo (botón Carpeta).

## Ejecutar en local
Node.js 22 o posterior.

```bash
npm install
npm run dev     # servidor de desarrollo
npm test
npm run build   # sitio estático en dist/
```

Servida así en su ordenador, la aplicación puede guardar su trabajo en la carpeta que elija (botón **📁 Carpeta**), sea cual sea el navegador. Con `--host`, otros dispositivos pueden abrir la aplicación pero no escribir en esa carpeta.

## Contribuir
Una traducción o un tema cabe en un solo archivo JSON: véase [CONTRIBUTING.md](CONTRIBUTING.md) (en inglés). Especificaciones: [docs/SPECIFICATIONS.md](docs/SPECIFICATIONS.md) · Arquitectura: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (en inglés).

No adjunte nunca un archivo GEDCOM real a una incidencia: contiene datos personales.
