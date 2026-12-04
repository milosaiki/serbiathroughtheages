"""Downloads the open data that build_era_borders.py reads.

    python fetch_sources.py <data-dir>

Writes three folders under <data-dir>:

    ohm/serbia_borders.json   OpenHistoricalMap boundary relations (CC0), via Overpass
    gb/<ISO>-<ADM>.geojson    geoBoundaries gbOpen municipality units (per-country open licences)
    ne/ne_10m_land.geojson    Natural Earth 1:10m land (public domain), for the coastline
"""

from __future__ import annotations

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from build_era_borders import OHM_FR_YUGOSLAVIA, OHM_KOSOVO, OHM_SERBIA_1833, OHM_SERBIA_1878, OHM_SERBIA_1913, OHM_SERBIA_2006, OHM_YUGOSLAVIA, UNIT_FILES

AGENT = {"User-Agent": "era-border-builder/1.0"}
OVERPASS = "https://overpass-api.openhistoricalmap.org/api/interpreter"
GEOBOUNDARIES = "https://www.geoboundaries.org/api/current/gbOpen/{iso}/{level}/"
NATURAL_EARTH = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson"


def fetch(url: str, body: bytes | None = None) -> bytes:
    request = urllib.request.Request(url, data=body, headers=AGENT)
    with urllib.request.urlopen(request, timeout=300) as response:
        return response.read()


def save(path: Path, content: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    print(f"{path}  {len(content):,} bytes")


def main() -> None:
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    data = Path(sys.argv[1])

    ids = ",".join(str(i) for i in (OHM_SERBIA_1833, OHM_SERBIA_1878, OHM_SERBIA_1913, OHM_YUGOSLAVIA, OHM_FR_YUGOSLAVIA, OHM_SERBIA_2006, OHM_KOSOVO))
    query = f"[out:json][timeout:170];relation(id:{ids});out geom;"
    save(data / "ohm" / "serbia_borders.json", fetch(OVERPASS, urllib.parse.urlencode({"data": query}).encode()))

    for iso, name in UNIT_FILES.items():
        level = name.split("-")[1]
        meta = json.loads(fetch(GEOBOUNDARIES.format(iso=iso, level=level)))
        save(data / "gb" / f"{name}.geojson", fetch(meta["simplifiedGeometryGeoJSON"]))
        time.sleep(1)

    save(data / "ne" / "ne_10m_land.geojson", fetch(NATURAL_EARTH))


if __name__ == "__main__":
    main()
