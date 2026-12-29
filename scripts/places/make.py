"""Makes the app's own list of Nigerian places, streets and boundaries, from Overture Maps (free, open).

    pip install pyarrow shapely
    python scripts/places/make.py OUT_DIR [--old OLD_META_JSON] [--local DIR_WITH_PARQUET]

Runs twice a month on GitHub (.github/workflows/places.yml), which puts the result on the branch "places".
The app reads it from there (src/lib/places.js). Nobody has to do anything: it finds the newest release by
itself, and stops without changing anything if the new list looks wrong (a lot smaller than the last one).

What comes out (all JSON):
  meta.json      release, date, counts
  c/I_J.json     what is around a point, by 0.1 degree cell (a busy one says { split: 4 } and is in c/I_J/K.json):
                 { a: [[lga, state, polygon...]], s: [[street, line...]], l: [[learned street, lat, lng]],
                   p: [[landmark, lat, lng]], t: [[town or area, lat, lng]] }
  q/abc.json     for the search box, by the first letters of each word: { r: [[name, where, lat, lng, kind, off, [[house number, lat, lng]...]]...] };
                 { more: 1 } means there are longer ones too, by the first five letters
Points are whole numbers: degrees x 100000.

Where it comes from: streets, boundaries, towns and named buildings are OpenStreetMap's (ODbL); businesses are
from Meta, Microsoft, Foursquare and others (CDLA Permissive 2.0, Apache 2.0, CC0), all through Overture Maps.
"""
import collections, difflib, json, math, os, re, shutil, sys, unicodedata, urllib.parse, urllib.request
from datetime import datetime, timezone

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as pafs
import pyarrow.parquet as pq
import shapely
from shapely import STRtree
from shapely.geometry import Point, box

BUCKET = "overturemaps-us-west-2"
WEST, EAST, SOUTH, NORTH = 2.6, 14.7, 4.2, 13.95
CELL, SPLIT, BUSY = 0.1, 4, 70_000  # degrees; parts each way; characters in a cell before it's split
PAD = 0.004  # about 440 m: what is just over the edge of a cell is in it too
WANT = {
    "places/place": ["bbox", "names", "basic_category", "confidence", "addresses", "operating_status"],
    "transportation/segment": ["names", "class", "subtype", "geometry"],
    "divisions/division_area": ["names", "subtype", "class", "region", "country", "geometry"],
    "divisions/division": ["bbox", "names", "subtype", "country", "region"],
    "buildings/building": ["bbox", "names", "class"],
    "base/infrastructure": ["bbox", "names", "class"],
    "base/land_use": ["bbox", "names", "class"],
}
NAMED_ONLY = {"transportation/segment", "buildings/building", "base/infrastructure", "base/land_use"}


# ---- Reading Overture ----
def s3_list(prefix, delimiter=""):
    out, dirs, token = [], [], ""
    while True:
        q = {"list-type": "2", "prefix": prefix, **({"delimiter": delimiter} if delimiter else {}), **({"continuation-token": token} if token else {})}
        x = urllib.request.urlopen(f"https://{BUCKET}.s3.amazonaws.com/?{urllib.parse.urlencode(q)}", timeout=60).read().decode()
        out += re.findall(r"<Key>([^<]+)</Key>", x)
        dirs += re.findall(r"<CommonPrefixes><Prefix>([^<]+)</Prefix>", x)
        m = re.search(r"<NextContinuationToken>([^<]+)", x)
        if not m:
            return dirs if delimiter else out
        token = m[1]


def newest():
    return sorted(re.search(r"release/([^/]+)/", d)[1] for d in s3_list("release/", "/"))[-1]


def read(kind, release, s3):
    theme, typ = kind.split("/")
    keys = [k for k in s3_list(f"release/{release}/theme={theme}/type={typ}/") if k.endswith(".parquet")]
    sub = pafs.SubTreeFileSystem(BUCKET, s3)
    data = ds.FileSystemDataset.from_paths(keys, schema=pq.read_schema(sub.open_input_file(keys[0])), format=ds.ParquetFileFormat(), filesystem=sub)
    f = lambda *p: pc.field("bbox", *p)
    where = (f("xmin") > WEST) & (f("xmin") < EAST) & (f("ymin") > SOUTH) & (f("ymin") < NORTH)
    if kind in NAMED_ONLY:
        where = where & pc.field("names", "primary").is_valid()
    return data.to_table(filter=where, columns=WANT[kind])


def load(release, local, save=None):
    if local:
        return {k: pq.read_table(f"{local}/{k.replace('/', '_')}.parquet") for k in WANT}
    proxy = os.environ.get("HTTPS_PROXY")
    more = {"proxy_options": proxy, "tls_ca_file_path": os.environ.get("SSL_CERT_FILE")} if proxy else {}
    s3 = pafs.S3FileSystem(anonymous=True, region="us-west-2", endpoint_override="s3.amazonaws.com", force_virtual_addressing=True, connect_timeout=30, request_timeout=120, **more)
    got = {k: read(k, release, s3) for k in WANT}
    if save:  # to work on it without downloading again: --local
        os.makedirs(save, exist_ok=True)
        for k, v in got.items():
            pq.write_table(v, f"{save}/{k.replace('/', '_')}.parquet")
    return got


# ---- Words (the same as tidy() in src/lib/placeWords.js) ----
SHORT = {"rd": "road", "st": "street", "str": "street", "ave": "avenue", "av": "avenue", "cres": "crescent", "crs": "crescent", "expy": "expressway", "exp": "expressway", "jnc": "junction", "jn": "junction", "mkt": "market", "hosp": "hospital", "sch": "school", "uni": "university", "bstop": "bus stop", "ph": "port harcourt", "vi": "victoria island"}


def tidy(s):
    s = unicodedata.normalize("NFD", (s or "").lower())
    s = re.sub(r"[\u0300-\u036f]", "", s)
    s = re.sub(r"[’']", "", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    s = re.sub(r"\bb (?:stop|s)\b", "bus stop", s)
    s = " ".join(w if w == "st" and i == 0 else SHORT.get(w, w) for i, w in enumerate(s.split())).strip()
    s = re.sub(r"\b1st\b", "first", re.sub(r"\b2nd\b", "second", re.sub(r"\b3rd\b", "third", s)))
    s = re.sub(r"(?<= )iii\b", "3", re.sub(r"(?<= )ii\b", "2", s))  # "Wuse II"
    return re.sub(r"\b(phase|zone|estate|layout|extension) i\b", r"\1 1", s)


# Too common to look anything up by, unless there's nothing else in the name.
COMMON = set("street road avenue close crescent way lane drive expressway boulevard church school hotel hospital market bank plaza estate junction bus stop the of and in at for nigeria nigerian lagos abuja state international limited ltd plc company ventures enterprises global ministry ministries centre center house god christ jesus assembly parish chapel mosque college university primary secondary nursery group new old north south east west".split())


def clean(name):
    n = re.sub(r"\s+", " ", (name or "")).strip(" .,;:-–|/\\\"'*_&")
    if not 3 <= len(n) <= 70 or re.search(r"https?:|www\.|\.com|@|\d{6,}", n, re.I):
        return ""
    letters = re.findall(r"[A-Za-zÀ-ɏḀ-ỿ]", n)
    if len(letters) < 3 or len(letters) < len(n) * 0.5:
        return ""
    return n.title() if n.isupper() and len(n) > 6 else n


# Places the public goes to. People's own small businesses are left out: some are at their home.
PUBLIC = set(
    "religious_organization christian_place_of_worship muslim_place_of_worship place_of_learning education college_university high_school elementary_school middle_school preschool specialty_school campus_building educational_service library hotel lodging resort hospital health_care outpatient_care_facility medical_service pharmacy_and_drug_store government_office community_and_government courthouse police_station military_site embassy public_utility electric_utility_provider bank_or_credit_union financial_service gas_station shopping shopping_mall warehouse_club_store department_store farmers_market food_and_beverage_store convenience_store electronics_store fast_food_restaurant restaurant casual_eatery movie_theater stadium_arena park airport air_transport_facility_or_service public_transit_facility_or_service travel_and_transportation historic_site museum public_plaza beach community_center event_venue event_or_party_service theatre_venue sport_or_fitness_facility radio_station research_institute parking corporate_or_business_office civic_organization manufacturer auto_dealer".split()
)
SKIP_OSM = {"street_lamp", "power_pole", "wall", "fence", "milestone", "waste_disposal", "waste_basket", "power_line", "stop_position", "artwork", "garage", "hut", "shed", "roof", "house", "detached", "drinking_water", "generator", "transformer", "grass", "farmland", "farmyard", "orchard", "traffic_signals", "camp_site", "construction"}


def km(a, b):
    return math.hypot((a[0] - b[0]) * 111.2, (a[1] - b[1]) * 111.2 * math.cos(math.radians(a[0])))


def deduped(items, within):
    """items: [(rank, name, lat, lng)], best rank first. The same name within so many km counts once."""
    kept, seen = [], collections.defaultdict(list)
    for it in sorted(items, key=lambda x: -x[0]):
        k = tidy(it[1])
        # A long name is one place ("Ikeja City Mall" twice, 2 km apart); a short one can be a chain ("First Bank").
        if any(km((it[2], it[3]), o) < (max(within, 3) if k.count(" ") > 1 and it[0] != 1 else within) for o in seen[k]):
            continue
        seen[k].append((it[2], it[3]))
        kept.append(it)
    return kept


STREET = re.compile(r"((?:[A-Za-z][\w’'.-]*\s+){1,4}?)(street|str|st|road|rd|avenue|ave|close|crescent|cres|way|lane|drive|dr|expressway|boulevard|blvd)\b", re.I)
KIND = {"str": "Street", "st": "Street", "rd": "Road", "ave": "Avenue", "cres": "Crescent", "dr": "Drive", "blvd": "Boulevard"}
NOT_NAME = set("no off by along opposite opp beside behind after before at the and plot block suite shop near of on house km number floor flat adjacent to from inside bustop stop bank ff".split())


def streets_in(address):
    for m in STREET.finditer(address or ""):
        w = [t.strip(".,-") for t in m[1].split()]
        last = max([i for i, t in enumerate(w) if t.lower() in NOT_NAME or re.search(r"\d", t) or not t], default=-1)
        w = w[last + 1 :]
        while w and len(w[0]) < 2:  # "12 A Adeola Odeku Street"
            w = w[1:]
        if w and len("".join(w)) >= 4:
            # The house number right before the name; not a kilometre, a plot or a shop.
            before = address[: m.start()] + " ".join(m[1].split()[: last + 1])
            num = re.search(r"(?:^|[^\d])(\d{1,4})\s*[A-Za-z]?(?:\s*[/&-]\s*\d+\w?)?[\s,.]*$", before)
            other = re.search(r"\b(?:km|kilomet\w+|plot|block|shop|suite|flat|floor|room)\W*[\dA-Za-z]*\W*$", before, re.I)
            yield " ".join(w).title() + " " + KIND.get(m[2].lower(), m[2].title()), int(num[1]) if num and not other and int(num[1]) else 0


def official(rows, known):
    """The map's boundaries with the names the app uses: [[lga, state, shape]...]. The map misspells some
    ("Markurdi", "Muhammadu Dikko Stadium" for Katsina), so each is matched by the centre inside it, then by name."""
    mine = [r for r in rows if r["country"] == "NG" and r["class"] == "land"]
    state = {r["region"]: "Abuja (FCT)" if r["region"] == "NG-FC" else re.sub(r"\s+State$", "", r["names"]["primary"]) for r in mine if r["subtype"] == "region"}
    areas = [(r["names"]["primary"], state.get(r["region"], ""), shapely.make_valid(shapely.from_wkb(r["geometry"]))) for r in mine if r["subtype"] == "county"]
    out, left, used = [], [], set()
    for n, s, g in areas:  # the same name, in the same state
        hit = next((l[0] for l in known if l[1] == s and tidy(l[0]) == tidy(n)), None)
        if hit and (hit, s) not in used:
            used.add((hit, s))
            out.append([hit, s, g])
        else:
            left.append((n, s, g))
    for n, s, g in left:
        free = [l for l in known if l[1] == s and (l[0], s) not in used]
        inside = [l[0] for l in free if g.contains(Point(l[3], l[2]))]
        like = max(((difflib.SequenceMatcher(None, tidy(n), tidy(l[0])).ratio(), l[0]) for l in free), default=(0, ""))
        name = like[1] if like[0] >= 0.75 else inside[0] if len(inside) == 1 else n
        used.add((name, s))
        out.append([name, s, g])
    # "X North" that lies clearly south of "X South" (or East west of West): the map has them the wrong way round.
    at = {(n, st): i for i, (n, st, _) in enumerate(out)}
    for (n, st), i in list(at.items()):
        for one, two, axis in ((" North", " South", 1), (" East", " West", 0)):
            j = at.get((n[: -len(one)] + two, st)) if n.endswith(one) else None
            if j is not None and out[i][2].centroid.coords[0][axis] < out[j][2].centroid.coords[0][axis] - 0.03:
                print("The wrong way round on the map:", n, "/", out[j][0])
                out[i][0], out[j][0] = out[j][0], out[i][0]
    return out


# ---- Making the list ----
def make(t, release, out):
    row = lambda k: t[k].to_pylist()
    known_lgas = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../src/constants/lgas.json"), encoding="utf-8"))
    lgas = [[n, "FCT" if s == "Abuja (FCT)" else s, g] for n, s, g in official(row("divisions/division_area"), known_lgas)]
    listed = {(l[0], "FCT" if l[1] == "Abuja (FCT)" else l[1]) for l in known_lgas}
    strange = [x[:2] for x in lgas if (x[0], x[1]) not in listed]
    if strange:
        print("Not in the app's list of local governments:", strange)
    shapes = [x[2] for x in lgas]
    tree = STRtree(shapes)

    def lga_at(lat, lng):
        hit = tree.query(Point(lng, lat), predicate="intersects")
        return lgas[hit[0]] if len(hit) else None

    # Towns and areas
    towns = []
    for r in row("divisions/division"):
        n = clean((r["names"] or {}).get("primary"))
        if r["country"] == "NG" and n and r["subtype"] in ("locality", "macrohood", "neighborhood", "microhood"):
            towns.append((1, n, r["bbox"]["ymin"], r["bbox"]["xmin"]))
    towns = deduped(towns, 1.5)
    town_tree = STRtree([Point(x[3], x[2]) for x in towns])

    def where(lat, lng, skip=""):
        """'Alausa, Ikeja, Lagos'"""
        a = lga_at(lat, lng)
        if not a:
            return None
        i = town_tree.nearest(Point(lng, lat))
        near = towns[i][1] if km((lat, lng), (towns[i][2], towns[i][3])) < 2.5 else ""
        if tidy(near) in (tidy(skip), tidy(a[0]), tidy(a[1])):
            near = ""
        return ", ".join(p for p in (near, a[0], a[1]) if p)  # always ends with the local government and the state

    # Streets that have a name
    streets, main = [], []
    for r in row("transportation/segment"):
        n = clean((r["names"] or {}).get("primary"))
        if r["subtype"] == "road" and n and r["class"] not in ("footway", "path", "steps", "track", "cycleway"):
            streets.append((n, shapely.from_wkb(r["geometry"]).simplify(0.00008)))
            main.append(r["class"] in ("motorway", "trunk", "primary", "secondary", "tertiary"))
    known = collections.defaultdict(list)
    for n, g in streets:
        c = g.centroid
        known[tidy(n)].append((c.y, c.x))
        if tidy(n).split()[-1] not in COMMON:  # "First East Circular" on the map, "First East Circular Road" in addresses
            known[tidy(n) + " road"].append((c.y, c.x))

    # Landmarks: OpenStreetMap's named buildings, grounds and stops are where the map draws them.
    marks = []
    for k in ("buildings/building", "base/infrastructure", "base/land_use"):
        for r in row(k):
            b, n = r["bbox"], clean((r["names"] or {}).get("primary"))
            if n and r["class"] not in SKIP_OSM and b["ymax"] - b["ymin"] < 0.006 and b["xmax"] - b["xmin"] < 0.006 and not re.fullmatch(r"(?:block|house|building|flat|room)\W*\w{0,3}", n, re.I):
                marks.append((2, n, (b["ymin"] + b["ymax"]) / 2, (b["xmin"] + b["xmax"]) / 2))
    # Businesses: many share one point (the middle of a town, given when the real one wasn't known).
    shops, notes = [], collections.defaultdict(list)
    rows = [r for r in row("places/place") if (r["addresses"] or [{}])[0].get("country") == "NG" and r["operating_status"] != "permanently_closed"]
    at = collections.Counter((round(r["bbox"]["ymin"], 5), round(r["bbox"]["xmin"], 5)) for r in rows)
    names_of_lgas = {tidy(x[0]): i for i, x in enumerate(lgas) if len(x[0]) > 4}
    for r in rows:
        lat, lng, sure = r["bbox"]["ymin"], r["bbox"]["xmin"], r["confidence"] or 0
        if at[(round(lat, 5), round(lng, 5))] >= 4 or sure < 0.4:
            continue
        said = list(streets_in(r["addresses"][0].get("freeform")))
        for i, (s, number) in enumerate(said):
            # "107 Owina St, off First East Circular Road", pinned by First East Circular Road: that agrees.
            off = next((o for o, _ in said if tidy(o) != tidy(s) and any(km((lat, lng), k) < 0.6 for k in known.get(tidy(o), []))), "") if i == 0 else ""
            notes[s].append((lat, lng, (r["names"] or {}).get("primary"), off, number))
        n = clean((r["names"] or {}).get("primary"))
        if not n or sure < 0.5 or r["basic_category"] not in PUBLIC:
            continue
        # "Shoprite Ikeja" pinned far outside Ikeja: the pin is wrong.
        words = re.sub(r"(?: (?:lagos|abuja|nigeria|state))+$", "", tidy(n))
        wrong = [i for name, i in names_of_lgas.items() if words.endswith(" " + name)]
        if wrong and min(shapes[i].distance(Point(lng, lat)) for i in wrong) > 0.005:
            continue
        shops.append((sure, n, lat, lng))
    places = deduped(marks + shops, 1.0)

    # Streets the map doesn't have, learned from two or more businesses close together that give the same one, or
    # from one whose address also names a street the map does have there ("off First East Circular Road").
    learned, sure_ones, off_of = [], [], {}
    for name, spots in notes.items():
        left = spots
        while left:
            near = [p for p in left if km(p, left[0]) < 0.6]
            left = [p for p in left if p not in near]
            offs = collections.Counter(p[3] for p in near if p[3])
            if len({p[2] for p in near}) < 2 and not offs:
                continue
            mid = (sorted(p[0] for p in near)[len(near) // 2], sorted(p[1] for p in near)[len(near) // 2])
            # A city can have two streets of one name (Owina Street in Benin): believed when a neighbour agrees.
            # Without one, the same name elsewhere in the city more likely means these are badly pinned.
            if not any(km(mid, o) < (1 if offs else 15) for o in known.get(tidy(name), [])):
                (sure_ones if offs else learned).append((len(near) + 1, name, *mid))
                if offs:
                    off_of[(name, *mid)] = offs.most_common(1)[0][0]
    sure_ones = deduped(sure_ones, 1.5)
    learned = sure_ones + [x for x in deduped(learned, 15.0) if not any(tidy(x[1]) == tidy(y[1]) and km(x[2:], y[2:]) < 15 for y in sure_ones)]

    # ---- Files ----
    shutil.rmtree(out, ignore_errors=True)
    os.makedirs(f"{out}/c")
    os.makedirs(f"{out}/q")
    write = lambda path, x: (os.makedirs(os.path.dirname(f"{out}/{path}") or out, exist_ok=True), open(f"{out}/{path}", "w", encoding="utf-8").write(json.dumps(x, ensure_ascii=False, separators=(",", ":"))))
    whole = lambda v: round(v * 1e5)
    line = lambda g: [[v for x, y in shapely.get_coordinates(part) for v in (whole(y), whole(x))] for part in shapely.get_parts(g) if part.geom_type == "LineString"]
    rings = lambda g: [[v for x, y in shapely.get_coordinates(p.exterior) for v in (whole(y), whole(x))] for p in shapely.get_parts(g) if p.geom_type == "Polygon"]
    street_tree = STRtree([g for _, g in streets])
    naming = [p for p in places if p[0] >= 0.9]  # sure enough to say "near" it
    layers = {"p": naming, "l": learned, "t": towns}
    trees = {k: STRtree([Point(x[3], x[2]) for x in v]) for k, v in layers.items()}

    def cell(w, s, size):
        inner, b = box(w, s, w + size, s + size), box(w - PAD, s - PAD, w + size + PAD, s + size + PAD)
        areas = []
        for i in tree.query(inner, predicate="intersects"):
            part = shapes[i].intersection(inner)
            if part.area > 1e-9:
                full = part.area > inner.area * 0.99999
                areas.append([lgas[i][0], lgas[i][1]] + ([] if full else rings(part.simplify(0.0001))))
        by_name = collections.defaultdict(list)
        for i in street_tree.query(b, predicate="intersects"):
            by_name[streets[i][0]] += line(streets[i][1].intersection(b))
        got = {"a": areas, "s": [[n, *v] for n, v in by_name.items() if v]}
        for k, tr in trees.items():
            around = box(w - 0.025, s - 0.025, w + size + 0.025, s + size + 0.025) if k == "t" else b
            got[k] = [[layers[k][i][1], whole(layers[k][i][2]), whole(layers[k][i][3])] for i in tr.query(around, predicate="intersects")]
        return got

    split, cells = [], 0
    for i in range(int(WEST * 10), int(EAST * 10) + 1):
        for j in range(int(SOUTH * 10), int(NORTH * 10) + 1):
            w, s = i / 10, j / 10
            c = cell(w, s, CELL)
            if not c["a"]:
                continue
            cells += 1
            if len(json.dumps(c, ensure_ascii=False)) <= BUSY:
                write(f"c/{i}_{j}.json", c)
                continue
            split.append(f"{i}_{j}")
            write(f"c/{i}_{j}.json", {"split": SPLIT})
            for k in range(SPLIT * SPLIT):
                write(f"c/{i}_{j}/{k}.json", cell(w + (k % SPLIT) * CELL / SPLIT, s + (k // SPLIT) * CELL / SPLIT, CELL / SPLIT))

    # Search
    entries = []
    for rank, n, lat, lng in towns:
        entries.append((4, n, lat, lng, "t"))
    for r, n, lat, lng in deduped([(1, n, g.centroid.y, g.centroid.x) for n, g in streets], 2.5):
        entries.append((3, n, lat, lng, "s"))
    entries += [(2.5 if p[0] > 1 else 1 + p[0], p[1], p[2], p[3], "p") for p in places]
    entries += [(1, n, lat, lng, "l") for _, n, lat, lng in learned]
    # Streets of one name in one city are told apart by the bigger road each is off.
    main_ones = [(n, g) for (n, g), big in zip(streets, main) if big]
    main_tree = STRtree([g for _, g in main_ones])
    spots = collections.defaultdict(list)
    for _, n, lat, lng, kind in entries:
        if kind in "sl":
            spots[tidy(n)].append((lat, lng))

    def off(n, lat, lng):
        if (n, lat, lng) in off_of:
            return off_of[(n, lat, lng)]
        if not any(0 < km((lat, lng), o) < 25 for o in spots[tidy(n)]):
            return ""
        p = Point(lng, lat)
        near = [(main_ones[i][1].distance(p), main_ones[i][0]) for i in main_tree.query(p.buffer(0.012)) if not set(tidy(main_ones[i][0]).split()) - COMMON <= set(tidy(n).split())]
        return min(near)[1] if near else ""

    # House numbers from business addresses, each with the closest street of that name.
    numbers = collections.defaultdict(dict)
    for name, found in notes.items():
        for lat, lng, _, _, number in found:
            here = min(spots.get(tidy(name), []), key=lambda o: km((lat, lng), o), default=None)
            on = here and (km((lat, lng), here) < 0.7 or any(km((lat, lng), o) < 0.25 for o in known.get(tidy(name), [])))
            if number and on and km((lat, lng), here) < 3:
                numbers[(tidy(name), here)].setdefault(number, [number, round(lat * 1e5), round(lng * 1e5)])
    files = collections.defaultdict(list)
    for rank, n, lat, lng, kind in entries:
        place = where(lat, lng, n)
        if place is None:
            continue
        row_out = [n, place, whole(lat), whole(lng), kind]
        if kind in "sl":
            beside, nums = off(n, lat, lng), sorted(numbers[(tidy(n), (lat, lng))].values())[:80]
            row_out += [beside, nums] if nums else [beside] if beside else []
        words = [w for w in dict.fromkeys(tidy(n).split()) if len(w) > 1]
        for w in [w for w in words if w not in COMMON] or words[:1]:
            files[w].append((rank, row_out))
    by3 = collections.defaultdict(dict)
    for w, v in files.items():
        by3[w[:3]][w] = v
    long = []
    best = lambda v: [x for _, x in sorted(v, key=lambda z: -z[0])][:2500]
    flat = lambda d: list({json.dumps(x[1]): x for v in d.values() for x in v}.values())
    for k, d in by3.items():
        if len(flat(d)) <= 900:
            write(f"q/{k}.json", {"r": best(flat(d))})
            continue
        long.append(k)
        by5 = collections.defaultdict(dict)
        for w, v in d.items():
            by5[w[:5]][w] = v
        for k5, d5 in by5.items():
            write(f"q/{k5}.json", {"r": best(flat(d5))}) if k5 != k else None
        write(f"q/{k}.json", {"more": 1, "r": best(flat(d))[:900]})  # while only three or four letters are typed
    counts = {"states": len({x[1] for x in lgas}), "lgas": len(lgas), "towns": len(towns), "streets": len({(tidy(n), round(g.centroid.y, 1), round(g.centroid.x, 1)) for n, g in streets}), "learned": len(learned), "numbers": sum(len(v) for v in numbers.values()), "places": len(places), "landmarks": len(naming), "cells": cells}
    meta = {"release": release, "at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "counts": counts}
    write("meta.json", meta)
    open(f"{out}/README.md", "w").write("Made by scripts/places/make.py, twice a month. Don't edit by hand.\n\nStreets, boundaries, towns and named buildings: © OpenStreetMap contributors (ODbL). Businesses: Overture Maps Foundation, from Meta, Microsoft, Foursquare and others (CDLA Permissive 2.0, Apache 2.0, CC0), filtered and joined.\n")
    return meta


def wrong_with(new, old):
    """Why the new list mustn't replace the old one, or ''."""
    c = new["counts"]
    least = {"states": 37, "lgas": 760, "towns": 10000, "streets": 8000, "places": 15000}
    for k, n in least.items():
        if c[k] < n:
            return f"only {c[k]} {k}"
    for k, n in (old or {}).get("counts", {}).items():
        if n and c.get(k, 0) < n * 0.7:
            return f"{k} went from {n} to {c.get(k, 0)}"
    return ""


if __name__ == "__main__":
    args = sys.argv[1:]
    opt = lambda n: args[args.index(n) + 1] if n in args else None
    old = None
    if opt("--old") and os.path.exists(opt("--old")):
        old = json.load(open(opt("--old")))
    release = "local" if opt("--local") else newest()
    print("Release", release, flush=True)
    tables = load(release, opt("--local"), opt("--save"))
    print({k: v.num_rows for k, v in tables.items()}, flush=True)
    meta = make(tables, release, args[0])
    print(meta["counts"])
    why = wrong_with(meta, old)
    if why:
        sys.exit(f"Stopped, the old list stays: {why}.")
