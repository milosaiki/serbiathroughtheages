"""Builds the border ring of every era (`era.border` in packages/seed/atlas.json).

Two kinds of source, both real geometry rather than hand-drawn shapes:

* Surveyed borders (1833 onwards) are taken directly from OpenHistoricalMap boundary
  relations, which are dated and traced from treaty lines.
* Medieval borders were never surveyed, so every published map of them is a reconstruction.
  Each one is digitised here as a coarse outline read off a cited reference map, then snapped
  to modern municipality boundaries: a municipality belongs to the state when at least half
  of it lies inside the outline. Municipal boundaries follow the same ridgelines and rivers
  the medieval frontiers did, so the result follows the terrain instead of a drawn curve.
  Enclaves (Dubrovnik, Thessaloniki, the Venetian coast towns) are left out by name.

From June 1999 an era also gets a second ring, `era.kosovo`: the province line, drawn dashed
inside the state. Where that line is also the state border it reuses the state's own ring.

Inputs are not committed; `fetch_sources.py` downloads them into a data directory:

    python fetch_sources.py <data-dir>
    python build_era_borders.py <data-dir> [--preview <dir>] [--write-seed]

Requires shapely (and Pillow for --preview).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, shape
from shapely.ops import linemerge, polygonize, split, unary_union

REPO = Path(__file__).resolve().parents[4]
SEED = REPO / "packages" / "seed" / "atlas.json"
GEO = REPO / "apps" / "web" / "src" / "data" / "geo.json"

# Municipality-level units per country (geoBoundaries gbOpen, simplified).
UNIT_FILES = {
    "SRB": "SRB-ADM2",
    "XKX": "XKX-ADM2",
    "MNE": "MNE-ADM1",
    "BIH": "BIH-ADM3",
    "HRV": "HRV-ADM2",
    "ALB": "ALB-ADM3",
    "MKD": "MKD-ADM2",
    "GRC": "GRC-ADM3",
    "BGR": "BGR-ADM2",
}

# OpenHistoricalMap relation ids (see fetch_sources.py).
OHM_SERBIA_1833 = 2952970  # Principality of Serbia, 1833-1867
OHM_SERBIA_1878 = 2692716  # Kingdom of Serbia, 1882-1913 (the Congress of Berlin border)
OHM_SERBIA_1913 = 2746681  # Kingdom of Serbia, 1913-1918 (Treaty of Bucharest)
OHM_YUGOSLAVIA = 2957466  # SFR Yugoslavia, 1963-1986 (unchanged from 1954 to 1991)
OHM_FR_YUGOSLAVIA = 2692988  # FR Yugoslavia, 1992-2003 (Serbia and Montenegro; the same border until 2006)
OHM_SERBIA_2006 = 2692989  # Republic of Serbia, 2006-2008 (drawn including Kosovo)
OHM_KOSOVO = 2694626  # Kosovo and Metohija, 1990-2008: the province line, UN-administered from June 1999

MAP_BOUNDS = box(12.0, 37.0, 30.0, 48.0)
MAX_RING_POINTS = 800
TOLERANCES = (0.004, 0.005, 0.006, 0.008, 0.01, 0.013)
# The province line counts as the state border where the two run closer than this (degrees).
SHARED_BORDER = 0.003
SNAP_SHARE = 0.5
# Closes the slivers left where two countries' datasets do not share an edge exactly.
SEAM = 0.012

# Open-sea vertices that close an outline along the Adriatic and Ionian coast. The ring is
# clipped to the real coastline afterwards, so these only need to stay offshore.
ADRIATIC = [(19.25, 41.55), (18.60, 41.95), (17.80, 42.35), (16.90, 42.80), (16.40, 43.20)]

# Sava and Danube from the mouth of the Drina to the Iron Gates, traced a little north of
# the south bank so that the municipalities of Srem and Banat stay outside.
SAVA_DANUBE = [
    (19.37, 44.91), (19.62, 44.975), (19.78, 44.80), (20.00, 44.69), (20.22, 44.68), (20.45, 44.84),
    (20.62, 44.87), (20.76, 44.73), (20.93, 44.69), (21.10, 44.76), (21.34, 44.84), (21.52, 44.79),
    (21.64, 44.67), (21.90, 44.66), (22.05, 44.57),
]

# The Drina from Višegrad down to the Sava, traced just west of the east bank.
DRINA_NORTHWARD = [(19.28, 43.80), (19.42, 43.95), (19.56, 43.99), (19.36, 44.19), (19.11, 44.40), (19.17, 44.56), (19.33, 44.75)]

# Hum's inland edge, from the coast at Makarska to the upper Neretva and the Drina.
HUM_WEST = [(16.95, 43.33), (17.25, 43.52), (17.55, 43.70), (17.80, 43.86), (18.15, 43.80), (18.28, 43.60), (18.55, 43.55), (18.80, 43.62)]

# The 13th-century eastern frontier, from the Great Morava past Niš to the Vlasina.
MORAVA_EAST = [(21.72, 44.05), (21.70, 43.80), (21.55, 43.68), (21.80, 43.52), (22.05, 43.35), (22.30, 43.12), (22.40, 42.88)]

# Dubrovnik held only the city and its nearest villages until it bought Pelješac in 1333.
DUBROVNIK = ["HRV:Grad Dubrovnik", "HRV:Općina Župa dubrovačka"]

# The Rama valley and the Sarajevo field were Bosnian; Hum reached only the upper Neretva.
BOSNIA_PROPER = [
    "BIH:Prozor-Rama", "BIH:Fojnica", "BIH:Kreševo", "BIH:Kiseljak", "BIH:Hadžići", "BIH:Ilidža",
    "BIH:Trnovo (BiH)", "BIH:Trnovo (RS)",
]

ERAS: dict[str, dict] = {
    # Stefan Nemanja's state at his abdication in 1196: Raška with Zeta, Travunia, Hum and
    # the lands taken from Byzantium between the West and South Morava. Prizren and Niš,
    # held only briefly, are outside.
    "raska": {
        "source": "Commons: Srbsko XII (Serbia in the 12th century); Drzava Stefana Nemanje XII vijek",
        "outline": [
            (16.95, 43.33), (17.25, 43.50), (17.60, 43.62), (17.95, 43.78), (18.30, 43.62), (18.45, 43.50),
            (18.75, 43.68), (19.00, 43.78), (19.28, 43.80), (19.42, 43.95), (19.56, 43.99), (19.36, 44.19),
            (19.11, 44.40), (19.30, 44.48), (19.55, 44.38), (19.75, 44.20), (20.10, 44.12), (20.50, 44.08),
            (20.95, 44.18), (21.28, 44.12), (21.36, 43.85), (21.45, 43.66), (21.68, 43.50), (21.78, 43.30),
            (21.92, 43.10), (22.08, 42.86), (21.95, 42.66), (21.70, 42.46), (21.35, 42.33), (21.05, 42.33),
            (20.80, 42.33), (20.55, 42.27), (20.40, 42.12), (20.10, 41.95), (19.85, 41.74), (19.58, 41.72),
            *ADRIATIC,
        ],
        "drop": [*DUBROVNIK, *BOSNIA_PROPER],
    },
    # The kingdom of Stefan the First-Crowned and Uroš I, around 1265: Prizren, Vranje and
    # the Niš basin are added, the north still ends at the Rudnik hills.
    "kingdom": {
        "source": "Commons: Kingdom of Serbia at the end of the XIII century and early fourteenth (core kingdom); Shepherd, Historical Atlas (1911), The Byzantine Empire in 1265",
        "outline": [
            *HUM_WEST, (18.95, 43.80), (19.28, 43.80), (19.42, 43.95), (19.56, 43.99), (19.42, 44.14),
            (19.75, 44.14), (20.30, 44.08), (20.75, 44.10), (21.25, 44.12), *MORAVA_EAST,
            (22.30, 42.62), (22.05, 42.40), (21.80, 42.38), (21.50, 42.38), (21.05, 42.18), (20.75, 42.05),
            (20.45, 42.00), (20.20, 42.05), (19.95, 41.95), (19.75, 41.80), (19.57, 41.76),
            *ADRIATIC,
        ],
        "drop": [*DUBROVNIK, *BOSNIA_PROPER],
    },
    # Around 1300: Milutin's conquests down to the Ohrid-Prilep-Štip line, and Dragutin's
    # northern realm (Mačva, Belgrade, Braničevo, Usora and Soli).
    "expansion": {
        "source": "Commons: Kingdom of Serbia at the end of the XIII century and early fourteenth; Kingdom of Syrmia according to Stanoje Stanojević",
        "outline": [
            *HUM_WEST, (18.95, 43.80), (19.05, 44.05), (18.85, 44.30), (18.55, 44.38), (18.35, 44.62),
            (18.30, 44.92), (18.47, 45.09), (18.72, 45.11), (18.95, 44.90), (19.20, 44.93),
            *SAVA_DANUBE,
            (22.00, 44.30), (21.90, 44.14), *MORAVA_EAST, (22.45, 42.70), (22.55, 42.45), (22.88, 42.38),
            (22.98, 42.10), (22.92, 41.85), (22.60, 41.70), (22.35, 41.60), (21.95, 41.55), (21.60, 41.50),
            (21.20, 41.36), (20.80, 41.33), (20.55, 41.40), (20.20, 41.45), (19.85, 41.50), (19.58, 41.56),
            *ADRIATIC,
        ],
        # Prilep and its plain stayed Byzantine until 1334.
        "drop": [*DUBROVNIK, *BOSNIA_PROPER, "MKD:Krushevo", "MKD:Krivogashtani"],
    },
    # Dušan's empire at his death in 1355: from the Danube to the Gulf of Corinth and from
    # the Adriatic to the Mesta. Thessaloniki, Durrës, Butrint and Vonitsa never fell;
    # Hum had gone to Bosnia in 1326 and Pelješac to Dubrovnik in 1333.
    "empire": {
        "source": "Commons: Serbian Empire 1355 CE relief (Tobias1984); Map of the Serbian Empire, University of Belgrade, 1922 (via OpenHistoricalMap relation 2855619)",
        "outline": [
            (17.95, 42.50), (18.12, 42.68), (18.01, 42.87), (18.35, 43.42), (18.72, 43.76), (19.10, 43.86),
            *DRINA_NORTHWARD[:5], (19.17, 44.56), (19.21, 44.65), (19.55, 44.60), (19.89, 44.63),
            *SAVA_DANUBE[4:], (22.15, 44.50), (22.42, 44.70), (22.41, 44.41), (22.23, 44.04), (22.20, 43.67),
            (22.41, 43.36), (22.72, 43.05), (22.81, 42.69), (22.96, 42.53), (23.46, 42.20), (23.61, 41.95),
            (23.70, 41.64), (24.01, 41.33), (24.30, 41.08), (24.32, 40.80),
            (24.60, 40.40), (24.60, 39.80), (23.50, 39.60), (23.40, 39.05), (22.95, 39.05), (22.23, 39.06),
            (21.61, 38.35), (21.30, 38.20), (20.60, 38.60), (20.30, 39.20), (19.60, 39.60), (19.10, 40.30),
            (19.20, 41.30), (18.60, 41.95),
        ],
        "cutouts": [
            # Thessaloniki and its hinterland stayed Byzantine.
            [(22.58, 40.50), (22.62, 40.86), (22.86, 40.96), (23.16, 40.80), (23.10, 40.40), (22.88, 40.30)],
        ],
        "drop": [
            *DUBROVNIK, "HRV:Općina Dubrovačko primorje", "HRV:Općina Ston",
            "ALB:Durrës", "ALB:Rashbull", "ALB:Xhafzotaj", "ALB:Sukth", "ALB:Katund i Ri",
            "ALB:Ksamil", "ALB:Xarrë", "GRC:Aktio-Vonitsa",
        ],
    },
    # Prince Lazar's realm on the eve of the Battle of Kosovo (1389). The Branković lands
    # (Kosovo, Sjenica, Ras) and Zeta were separate lordships.
    "moravian": {
        "source": "Commons: Moravian Serbia (WikiEditor2004); Central Balkans 1373-1395",
        "outline": [
            *SAVA_DANUBE, (22.15, 44.50), (22.42, 44.74), (22.26, 44.43), (22.19, 44.14), (22.03, 43.92),
            (22.03, 43.72), (22.08, 43.42), (22.20, 43.34), (22.68, 43.29), (22.87, 43.15), (22.70, 43.02),
            (22.55, 42.94), (22.12, 42.82), (21.98, 42.66), (21.82, 42.41), (21.72, 42.26), (21.53, 42.24),
            (21.34, 42.26), (21.29, 42.39), (21.18, 42.47), (21.22, 42.56), (21.40, 42.58), (21.42, 42.68),
            (21.20, 42.74), (21.13, 42.90), (21.03, 42.98), (20.80, 42.99), (20.73, 43.08), (20.58, 43.23),
            (20.48, 43.25), (20.13, 43.25), (19.90, 43.32), (19.70, 43.50), (19.62, 43.69), (19.48, 43.88),
            *DRINA_NORTHWARD[1:],
        ],
    },
    # The Despotate of Stefan Lazarević in 1422, its greatest extent: Belgrade and Mačva
    # from Hungary, Srebrenica, and Zeta inherited from Balša III. Skadar, Ulcinj and Kotor
    # were Venetian; the Timok valley and Pirot were Ottoman.
    "despotate": {
        "source": "Commons: Serbian Despotate (1422), historical map (Ivan25)",
        "outline": [
            *SAVA_DANUBE, (22.10, 44.58), (22.13, 44.44), (22.08, 44.25), (21.91, 44.14), (21.72, 44.08),
            (21.65, 43.91), (21.68, 43.75), (21.77, 43.65), (21.94, 43.61), (21.96, 43.45), (22.08, 43.25),
            (22.27, 43.11), (22.41, 43.05), (22.42, 42.95), (22.31, 42.85), (22.34, 42.68), (22.30, 42.50),
            (22.10, 42.36), (21.85, 42.34), (21.62, 42.42), (21.51, 42.30), (21.30, 42.25), (20.85, 42.03),
            (20.43, 42.02), (20.24, 42.03), (20.12, 42.12), (20.05, 42.20), (19.91, 42.22), (19.67, 42.10),
            (19.48, 42.10), (19.38, 42.02), (19.20, 42.03), (18.95, 41.95), (18.55, 42.20), (18.72, 42.38),
            (18.75, 42.58), (18.89, 42.73), (19.20, 42.85), (19.44, 43.01), (19.67, 43.18), (19.91, 43.38),
            (19.98, 43.48), (19.93, 43.58), (19.60, 43.60), (19.48, 43.78), (19.25, 43.96), (19.18, 44.05),
            (19.12, 44.20), (19.08, 44.36), (19.11, 44.40), (19.17, 44.56), (19.33, 44.75),
        ],
        "drop": ["MNE:Kotor Municipality", "MNE:Tivat Municipality", "MNE:Ulcinj Municipality"],
    },
    # The 1833 border: the Belgrade pashalik plus the six districts won back that year,
    # which is also the territory the insurgents held in 1813.
    "revolution": {"source": "OpenHistoricalMap relation 2952970, Principality of Serbia 1833-1867", "ohm": OHM_SERBIA_1833},
    # The border set at the Congress of Berlin in 1878, kept until the Balkan Wars.
    "principality": {"source": "OpenHistoricalMap relation 2692716, Kingdom of Serbia 1882-1913", "ohm": OHM_SERBIA_1878},
    # The border of the Treaty of Bucharest, 1913.
    "balkan": {"source": "OpenHistoricalMap relation 2746681, Kingdom of Serbia 1913-1918", "ohm": OHM_SERBIA_1913},
    # Socialist Yugoslavia after the 1954 settlement with Italy (mainland only).
    "yugoslavia": {"source": "OpenHistoricalMap relation 2957466, SFR Yugoslavia 1963-1986", "ohm": OHM_YUGOSLAVIA},
    # The Federal Republic of Yugoslavia: Serbia and Montenegro, proclaimed on 27 April 1992.
    "fry": {"source": "OpenHistoricalMap relation 2692988, FR Yugoslavia 1992-2003", "ohm": OHM_FR_YUGOSLAVIA},
    # The same border until Montenegro left in June 2006 (renamed Serbia and Montenegro in 2003).
    # Kosovo is under United Nations administration from June 1999.
    "union": {"source": "OpenHistoricalMap relations 2692988 (state) and 2694626 (Kosovo and Metohija)", "ohm": OHM_FR_YUGOSLAVIA, "kosovo": True},
    # Serbia after 2006, drawn including Kosovo, which declared independence in 2008.
    "today": {"source": "OpenHistoricalMap relations 2692989 (Republic of Serbia 2006-2008) and 2694626 (Kosovo and Metohija)", "ohm": OHM_SERBIA_2006, "kosovo": True},
}


def load_ohm(path: Path) -> dict[int, Polygon | MultiPolygon]:
    """Assembles each boundary relation of an Overpass `out geom` export into polygons."""
    relations = {}
    for element in json.loads(path.read_text(encoding="utf-8"))["elements"]:
        if element["type"] != "relation":
            continue
        outer, inner = [], []
        for member in element.get("members", []):
            points = [(p["lon"], p["lat"]) for p in member.get("geometry") or [] if p]
            if member["type"] != "way" or len(points) < 2:
                continue
            (inner if member.get("role") == "inner" else outer).append(LineString(points))
        area = unary_union(list(polygonize(unary_union(outer)))) if outer else Polygon()
        if inner:
            area = area.difference(unary_union(list(polygonize(unary_union(inner)))))
        relations[element["id"]] = area
    return relations


def load_units(data: Path, serbia_proper: Polygon) -> dict[str, Polygon | MultiPolygon]:
    units: dict[str, Polygon | MultiPolygon] = {}
    for iso, name in UNIT_FILES.items():
        features = json.loads((data / "gb" / f"{name}.geojson").read_text(encoding="utf-8"))["features"]
        for feature in features:
            geometry = shape(feature["geometry"]).buffer(0)
            key = f"{iso}:{feature['properties']['shapeName']}"
            # Names repeat inside a country (two Novo Selo in North Macedonia).
            while key in units:
                key += "'"
            units[key] = geometry
    # The City of Belgrade is one unit that also covers Zemun and the Banat bank. Every
    # medieval frontier here ran along the Sava and the Danube, so keep the south bank only.
    units["SRB:Belgrade"] = units["SRB:Belgrade"].intersection(serbia_proper)
    return units


def snap(era: dict, units: dict[str, Polygon | MultiPolygon]) -> tuple[Polygon | MultiPolygon, list[str]]:
    outline = Polygon(era["outline"]).buffer(0)
    cutouts = [Polygon(c).buffer(0) for c in era.get("cutouts", [])]
    dropped = set(era.get("drop", []))
    missing = dropped - units.keys()
    if missing:
        sys.exit(f"Unknown units in drop list: {sorted(missing)}")
    chosen = []
    for key, geometry in units.items():
        if key in dropped or not geometry.intersects(outline):
            continue
        if geometry.intersection(outline).area < SNAP_SHARE * geometry.area:
            continue
        if any(geometry.intersection(c).area >= SNAP_SHARE * geometry.area for c in cutouts):
            continue
        chosen.append(key)
    merged = unary_union([units[k].buffer(SEAM) for k in chosen]).buffer(-SEAM)
    return merged, chosen


def mainland(geometry: Polygon | MultiPolygon) -> Polygon:
    parts = list(geometry.geoms) if geometry.geom_type == "MultiPolygon" else [geometry]
    return Polygon(max(parts, key=lambda p: p.area).exterior)


def to_ring(geometry: Polygon | MultiPolygon, land: Polygon | MultiPolygon) -> list[list[float]]:
    """Largest landmass, clipped to the coastline, simplified to a drawable ring."""
    solid = mainland(mainland(geometry).intersection(land))
    for tolerance in TOLERANCES:
        ring = mainland(solid.simplify(tolerance, preserve_topology=True))
        if len(ring.exterior.coords) - 1 <= MAX_RING_POINTS:
            break
    return [[round(x, 3), round(y, 3)] for x, y in list(ring.exterior.coords)[:-1]]


def overshoot(start: tuple[float, float], end: tuple[float, float], length: float) -> tuple[float, float]:
    """The point `length` past `end` on the line from `start`."""
    dx, dy = end[0] - start[0], end[1] - start[1]
    norm = (dx * dx + dy * dy) ** 0.5 or 1.0
    return (end[0] + dx / norm * length, end[1] + dy / norm * length)


def province_ring(province: Polygon | MultiPolygon, state: Polygon | MultiPolygon, ring: list[list[float]]) -> list[list[float]]:
    """The part of a state's drawn ring that lies inside a province.

    Only the province line that runs inside the state is taken from the province. It cuts
    the drawn ring in two, so along the state border the result has the ring's own vertices
    and the dashed line lies exactly on the solid one.
    """
    drawn = Polygon(ring)
    outline = mainland(province).exterior
    inner = outline.difference(mainland(state).exterior.buffer(SHARED_BORDER))
    merged = linemerge(inner) if inner.geom_type == "MultiLineString" else inner
    parts = list(merged.geoms) if merged.geom_type == "MultiLineString" else [merged]
    line = max(parts, key=lambda p: p.length).simplify(TOLERANCES[0], preserve_topology=True)
    coords = list(line.coords)
    # Both ends stop just short of the state border: carry them across the drawn ring.
    ends = []
    for end in (coords[0], coords[-1]):
        if not drawn.contains(Point(end)):
            ends.append([])
            continue
        nearest = drawn.exterior.interpolate(drawn.exterior.project(Point(end)))
        ends.append([overshoot(end, (nearest.x, nearest.y), SHARED_BORDER), (nearest.x, nearest.y)])
    cut = LineString([*ends[0], *coords, *reversed(ends[1])])
    pieces = [p for p in split(drawn, cut).geoms if p.geom_type == "Polygon"]
    if len(pieces) < 2:
        sys.exit("The province line does not cut the state ring in two")
    inside = max(pieces, key=lambda p: p.intersection(province).area / p.area)
    return [[round(x, 3), round(y, 3)] for x, y in list(inside.exterior.coords)[:-1]]


Rings = dict[str, list[list[float]]]


def build(data: Path) -> tuple[Rings, Rings, dict[str, list[str]]]:
    ohm = load_ohm(data / "ohm" / "serbia_borders.json")
    land_features = json.loads((data / "ne" / "ne_10m_land.geojson").read_text(encoding="utf-8"))["features"]
    land = unary_union([shape(f["geometry"]).intersection(MAP_BOUNDS) for f in land_features if shape(f["geometry"]).intersects(MAP_BOUNDS)])
    units = load_units(data, mainland(ohm[OHM_SERBIA_1878]))
    rings, kosovo, members = {}, {}, {}
    for era_id, era in ERAS.items():
        if "ohm" in era:
            geometry = ohm[era["ohm"]]
        else:
            geometry, members[era_id] = snap(era, units)
        rings[era_id] = to_ring(geometry, land)
        if era.get("kosovo"):
            kosovo[era_id] = province_ring(ohm[OHM_KOSOVO], geometry, rings[era_id])
    return rings, kosovo, members


def write_seed(rings: Rings, kosovo: Rings) -> None:
    atlas = json.loads(SEED.read_text(encoding="utf-8"))
    for era in atlas["eras"]:
        if era["id"] in rings:
            era["border"] = rings[era["id"]]
            era["kosovo"] = kosovo.get(era["id"])
    # Same layout the file already has, so the diff is the rings and nothing else.
    SEED.write_text(json.dumps(atlas, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")


def preview(rings: Rings, kosovo: Rings, out: Path) -> None:
    """Draws every ring over the app's own coastline and rivers, in the app's projection."""
    import re

    from PIL import Image, ImageDraw

    scale = 3
    geo = json.loads(GEO.read_text(encoding="utf-8"))

    def project(lon: float, lat: float) -> tuple[float, float]:
        return ((lon - 13) * 38 * scale, (47 - lat) * 52 * scale)

    def subpaths(d: str) -> list[list[tuple[float, float]]]:
        return [[(float(a) * scale, float(b) * scale) for a, b in (p.split(",") for p in part.split())] for part in re.split(r"[MZ]", d) if part.strip()]

    out.mkdir(parents=True, exist_ok=True)
    for era_id, ring in rings.items():
        image = Image.new("RGB", (608 * scale, int(457.6 * scale)), (28, 52, 92))
        draw = ImageDraw.Draw(image, "RGBA")
        for path in subpaths(geo["land"]):
            if len(path) > 2:
                draw.polygon(path, fill=(74, 92, 70))
        for key in ("riv3", "riv2", "riv1"):
            for path in subpaths(geo[key]):
                draw.line(path, fill=(130, 180, 225), width=1)
        for path in subpaths(geo["borders"]):
            draw.line(path, fill=(205, 205, 205, 150), width=1)
        points = [project(lon, lat) for lon, lat in ring]
        draw.polygon(points, fill=(200, 40, 40, 70))
        draw.line(points + points[:1], fill=(255, 80, 60), width=2)
        if era_id in kosovo:
            province = [project(lon, lat) for lon, lat in kosovo[era_id]]
            draw.polygon(province, fill=(255, 255, 255, 60))
            draw.line(province + province[:1], fill=(255, 255, 255), width=1)
        image.save(out / f"{era_id}.png")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("data", type=Path, help="directory filled by fetch_sources.py")
    parser.add_argument("--out", type=Path, help="write the rings to this JSON file")
    parser.add_argument("--preview", type=Path, help="write one PNG per era to this directory")
    parser.add_argument("--write-seed", action="store_true", help="update era.border and era.kosovo in packages/seed/atlas.json")
    args = parser.parse_args()

    rings, kosovo, members = build(args.data)
    for era_id, ring in rings.items():
        note = f", {len(members[era_id])} municipalities" if era_id in members else ""
        note += f", Kosovo layer {len(kosovo[era_id])} points" if era_id in kosovo else ""
        print(f"{era_id}: {len(ring)} points{note}")
    if args.out:
        args.out.write_text(json.dumps({"rings": rings, "kosovo": kosovo, "members": members}, ensure_ascii=False), encoding="utf-8", newline="\n")
    if args.preview:
        preview(rings, kosovo, args.preview)
    if args.write_seed:
        write_seed(rings, kosovo)


if __name__ == "__main__":
    main()
