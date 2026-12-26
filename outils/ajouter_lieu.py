"""Ajoute une bibliothèque ou une mosquée dans public/lieux.json et calcule les trajets à pied (IGN).

  python outils/ajouter_lieu.py mosquee identifiant "Nom" "12 rue Exemple" "75011 Paris"
  python outils/ajouter_lieu.py bibliotheque identifiant "Nom" "12 rue Exemple" "75011 Paris" "Accès libre." https://page-officielle

Une bibliothèque a aussi besoin d'horaires : ajoute son identifiant dans outils/sources.json.
"""
import json, math, pathlib, sys, time, urllib.parse, urllib.request

F = pathlib.Path(__file__).resolve().parent.parent / "public" / "lieux.json"


def lire(url, essais=4):
    for i in range(essais):
        try:
            return json.load(urllib.request.urlopen(url, timeout=30))
        except Exception:
            if i == essais - 1:
                raise
            time.sleep(2 + 2 * i)


def metres(a, b):
    return math.hypot((a[0] - b[0]) * 111195, (a[1] - b[1]) * 73200)


def coder(points):
    """Tracé compact (format « encoded polyline »), à partir de [longitude, latitude]."""
    s, avant = "", [0, 0]
    for lon, lat in points:
        for k, v in ((0, lat), (1, lon)):
            v = round(v * 1e5)
            x = v - avant[k]
            avant[k] = v
            x = ~(x << 1) if x < 0 else x << 1
            while x >= 32:
                s += chr((32 | (x & 31)) + 63)
                x >>= 5
            s += chr(x + 63)
    return s


def trajet(b, m):
    q = {"resource": "bdtopo-osrm", "profile": "pedestrian", "optimization": "shortest", "getSteps": "false",
         "start": f"{b[5]},{b[4]}", "end": f"{m[5]},{m[4]}"}
    j = lire("https://data.geopf.fr/navigation/itineraire?" + urllib.parse.urlencode(q))
    g = j["geometry"]["coordinates"]
    time.sleep(0.4)
    return [b[0], m[0], round(j["distance"] + metres(b[4:6], g[0][::-1]) + metres(m[4:6], g[-1][::-1])), coder(g)]


def main(a):
    if len(a) < 5 or a[0] not in ("mosquee", "bibliotheque"):
        sys.exit(__doc__)
    genre, ident, nom, rue, ville = a[:5]
    L = json.loads(F.read_text())
    if any(x[0] == ident for x in L["b"] + L["m"]):
        sys.exit(f"L'identifiant « {ident} » existe déjà.")
    q = urllib.parse.urlencode({"limit": 1, "index": "address", "q": f"{rue} {ville}"})
    r = lire("https://data.geopf.fr/geocodage/search?" + q)["features"]
    if not r:
        sys.exit("Adresse introuvable.")
    lon, lat = r[0]["geometry"]["coordinates"]
    print("Adresse trouvée :", r[0]["properties"]["label"])
    if genre == "mosquee":
        x = [ident, nom, rue, ville, lat, lon, "", a[5] if len(a) > 5 else "", []]
        proches = sorted(L["b"], key=lambda b: metres(b[4:6], x[4:6]))[:7]
        t = [trajet(b, x) for b in proches]
        L["m"].append(x)
    else:
        x = [ident, nom, int(ville[3:5]), rue, lat, lon, a[5] if len(a) > 5 else "", a[6] if len(a) > 6 else ""]
        proches = sorted(L["m"], key=lambda m: metres(m[4:6], x[4:6]))[:5]
        t = [trajet(x, m) for m in proches]
        L["b"].append(x)
    L["r"] += t
    F.write_text(json.dumps(L, ensure_ascii=False, separators=(",", ":")))
    for b, m, d, _ in sorted(t, key=lambda r: r[2]):
        print(f"{d} m : {b} / {m}")


if __name__ == "__main__":
    main(sys.argv[1:])
