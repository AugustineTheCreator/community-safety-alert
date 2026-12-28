"""Checks the app's 774 local governments against the real boundaries, and the news runner's towns too.

    python scripts/places/lgas.py DIR_WITH_PARQUET TOWNS_IN.json      (once; make.py doesn't need it)

- src/constants/lgas.json: a centre that lies outside its own local government is moved inside it.
- scripts/news/towns.json: the real spot of towns the runner only knew by their local government.
TOWNS_IN.json: [[town, local government, state]...], as the runner has them.
"""
import collections, json, sys

import pyarrow.parquet as pq
import shapely
from shapely.geometry import Point

from make import clean, official, tidy

RENAMED = {("Ataoja", "Osun"): "Osogbo", ("Ayedaade East", "Osun"): "Ifedayo", ("Oko Igbo", "Ondo"): "Okitipupa"}
folder, towns_in = sys.argv[1:3]
path = "src/constants/lgas.json"
lgas = [[RENAMED.get((n, s), n), s, lat, lng] for n, s, lat, lng in json.load(open(path))]
names = official(pq.read_table(f"{folder}/divisions_division_area.parquet").to_pylist(), lgas)
shape = {(n, s): g for n, s, g in names}
towns = collections.defaultdict(list)
for r in pq.read_table(f"{folder}/divisions_division.parquet").to_pylist():
    n = clean((r["names"] or {}).get("primary"))
    if r["country"] == "NG" and n and r["subtype"] in ("locality", "macrohood", "neighborhood", "microhood"):
        towns[tidy(n)].append((r["bbox"]["ymin"], r["bbox"]["xmin"]))
moved = 0
for l in lgas:
    g = shape.get((l[0], l[1]))
    if g is None:
        print("no boundary:", l)
        continue
    off = g.distance(Point(l[3], l[2])) * 111
    if off < 20:  # a few km can be the map's mistake as easily as ours
        continue
    seat = next((p for p in towns[tidy(l[0])] if g.contains(Point(p[1], p[0]))), None)
    c = g.representative_point()
    was = l[2:]
    l[2:] = [round(x, 4) for x in (seat or (c.y, c.x))]
    moved += 1
    print(f"{l[0]}, {l[1]}: was {off:.0f} km outside, {was} -> {l[2:]}")
json.dump(sorted(lgas, key=lambda x: (x[1], x[0])), open(path, "w"), ensure_ascii=False, separators=(",", ":"))
found, all_in = {}, json.load(open(towns_in))
for name, lga, state in all_in:
    g = shape.get((RENAMED.get((lga, state), lga), state))
    if g is None:
        continue
    near = [p for p in towns[tidy(name)] if g.buffer(0.02).contains(Point(p[1], p[0]))]
    if len(near) == 1 or (near and max(abs(a[0] - near[0][0]) + abs(a[1] - near[0][1]) for a in near) < 0.03):
        found[f"{state}|{name}"] = [round(near[0][0], 4), round(near[0][1], 4)]
json.dump(found, open("scripts/news/towns.json", "w"), ensure_ascii=False, separators=(",", ":"))
print("centres moved:", moved, "| towns with their real spot:", len(found), "of", len(all_in))
