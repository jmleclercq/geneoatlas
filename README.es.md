<p align="center"><img src="docs/images/banner.svg" alt="GeneoAtlas" width="100%"></p>

<div align="center">

[English](README.md) · [Français](README.fr.md) · **Español**

[![CI](https://github.com/jmleclercq/geneoatlas/actions/workflows/ci.yml/badge.svg)](https://github.com/jmleclercq/geneoatlas/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/jmleclercq/geneoatlas?color=4338ca)](https://github.com/jmleclercq/geneoatlas/releases/latest)
[![Licence](https://img.shields.io/badge/licence-PolyForm%20Noncommercial-green)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white)
![GEDCOM](https://img.shields.io/badge/GEDCOM-5.5%20%C2%B7%207-f59e0b)
![Languages](https://img.shields.io/badge/i18n-EN%20%C2%B7%20FR%20%C2%B7%20ES-ec4899)
[![Patrocinar](https://img.shields.io/badge/%E2%99%A5-Patrocinar-db2777)](https://github.com/sponsors/jmleclercq)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-10b981)](CONTRIBUTING.md)

### Cada antepasado tuvo una puerta de casa. Vaya a verla.

## [▶ Probar la demo en línea](https://jmleclercq.github.io/geneoatlas/?demo)

[📦 Última versión](https://github.com/jmleclercq/geneoatlas/releases/latest)

</div>

Un programa de genealogía dice *cuándo* vivieron sus antepasados. **GeneoAtlas muestra su vida como un recorrido**: el pueblo donde nacieron, la calle donde abrieron una tienda, la ciudad donde terminaron sus días. Cargue su archivo GEDCOM y sígalos en el mapa.

La demo sigue a los Martel, una familia inventada de 29 personas: panaderos en París, pescadores en Bretaña, viticultores en Alsacia, estibadores en Génova y un pastelero que se fue a Nueva York. Sus retratos están generados por IA: estas personas no existen.

## En imágenes

![Una dirección, ayer y hoy: su foto de la tienda sobre la calle actual](docs/images/address.jpg)
*Una dirección, ayer y hoy: su foto de la tienda sobre la calle actual*

![El recorrido de una vida](docs/images/journey.jpg)
*El recorrido de una vida*

| ![Los antepasados, un color por rama](docs/images/lineage.jpg) | ![Donde la familia fue más numerosa](docs/images/towns.jpg) |
|:---:|:---:|
| Los antepasados, un color por rama | Donde la familia fue más numerosa |

<p align="center"><img src="docs/images/phone.jpg" alt="En el teléfono" width="260"><br><em>En el teléfono</em></p>

<sub>Mapas © colaboradores de OpenStreetMap, OpenFreeMap. Fotografías antiguas: Eugène Atget, dominio público ([créditos](public/demo/CREDITS.md)).</sub>

## Qué hace

- 🚶 **Recorridos de vida** animados, con un pequeño personaje que camina
- 🌳 **Linajes**: antepasados coloreados por rama, generación por generación
- 🏘️ **Ciudades de la familia**: dónde estaban los suyos, año tras año
- 🏠 **Direcciones**: vista aérea o fachada actual, guardada con un clic
- 📷 **Sus fotos** de casas y comercios, unidas a su dirección
- 🔎 **Pistas de sus notas** convertidas en lugares por confirmar
- ✏️ **Correcciones y domicilios** en todo el mundo, con la lista para su programa de genealogía
- 🔁 **Vuelva a importar** su archivo actualizado: lo trasladado sale de la lista, el resto permanece
- 📁 **Su trabajo sigue siendo suyo**: en el navegador o en una carpeta de su elección
- 🎨 **Tres temas** y los suyos · 🌍 español, francés, inglés y el suyo
- 📱 **Ordenador y teléfono**

## Privada por diseño

Sin cuenta ni servidor nuestro. Su archivo GEDCOM y sus fotos se quedan en su dispositivo, y las personas vivas se ocultan por defecto. Para dibujar el mapa, algunos datos sí salen:

- nombres de lugares y direcciones, enviados a los geocodificadores del [IGN](https://geoservices.ign.fr), [Nominatim](https://nominatim.openstreetmap.org) y [Photon](https://photon.komoot.io)
- la posición de los lugares en pantalla, enviada al IGN (vistas aéreas), a Panoramax (fotos de calle) y a Wikimedia Commons
- los mapas de [OpenFreeMap](https://openfreemap.org), las imágenes enlazadas en su GEDCOM
- otros sitios de imágenes solo cuando pulsa su enlace

Un navegador puede borrar sus datos: elija una carpeta de trabajo o guarde su trabajo en un archivo (botón Carpeta).

## Estado del proyecto

GeneoAtlas es joven. Su lectura de GEDCOM se ha probado con **más de un centenar de archivos públicos** de distintos programas, pero los archivos de genealogía son maravillosamente diversos y **seguro que quedan errores**. Las imágenes de direcciones abundan más en Francia; fuera dependen de lo que tengan Wikimedia Commons y Panoramax.

## Se busca ayuda

- 🧪 **Pruébela con su archivo** y [díganos qué falla](https://github.com/jmleclercq/geneoatlas/issues/new/choose) (no adjunte nunca un GEDCOM real: descríbalo o invente un ejemplo)
- 🌍 **Tradúzcala**: un solo archivo JSON
- 🎨 **Dibuje un tema**: un solo archivo JSON
- ⭐ Ponga una estrella si le ha presentado a un antepasado

Cómo: [CONTRIBUTING.md](CONTRIBUTING.md) (en inglés).

## Instálela en su equipo

Requiere Node.js 22 o posterior.

```bash
npm install
npm run dev     # servidor de desarrollo
npm test
npm run build   # sitio estático en dist/
```

Servida así en su ordenador, la aplicación puede guardar su trabajo en una carpeta de su elección (botón **📁 Carpeta**), sea cual sea el navegador. Con `--host`, otros dispositivos pueden abrir la aplicación pero no escribir en esa carpeta.

## Documentación

[Especificaciones](docs/SPECIFICATIONS.md) · [Arquitectura](docs/ARCHITECTURE.md) · [Registro de cambios](CHANGELOG.md) · [Seguridad](SECURITY.md)

## Licencia

[PolyForm Noncommercial 1.0.0](LICENSE) © jmleclercq. Libre para su investigación familiar, el estudio, asociaciones, escuelas e instituciones públicas. **No se permite el uso comercial**; para ello, consulte al autor.
