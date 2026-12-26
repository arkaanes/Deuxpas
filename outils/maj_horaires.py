"""Relit les horaires des bibliothèques de la Ville sur paris.fr et écrit horaires.json.
Lancé chaque semaine par GitHub Actions. Une fiche illisible garde ses anciens horaires."""
import json, re, sys, time, datetime as dt, urllib.request, pathlib
from bs4 import BeautifulSoup

JOURS = "lundi mardi mercredi jeudi vendredi samedi dimanche".split()
H = re.compile(r"(\d{1,2})\s*h\s*(\d{2})\s*[–-]\s*(\d{1,2})\s*h\s*(\d{2})")
D = re.compile(r"(\d{2})/(\d{2})/(\d{4})")
C = "places--schedules-"


def heures(txt):
    """[] = fermé, None = non renseigné, sinon [[début, fin], ...] en minutes."""
    h = [[int(a) * 60 + int(b), int(c) * 60 + int(d)] for a, b, c, d in H.findall(txt)]
    return h if h else ([] if "Fermé" in txt else None)


def bornes(txt):
    d = [f"{y}-{m}-{j}" for j, m, y in D.findall(txt)]
    if len(d) == 2:
        return d
    if len(d) == 1:
        return [d[0], "2099-12-31"] if "partir" in txt else [d[0], d[0]]


MOISL = "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split()
BANAL = re.compile(r"24 et 31 décembre|24 décembre et 31|quartier d.accessibilité|jardin Lamoignon|figure dans un|joyeuses fêtes|ascenseur est actuellement|inscriptions|^Merci|Veuillez nous excuser|^Bienvenue", re.I)


def annonce(s):
    """Texte libre affiché en haut de la fiche, sans les phrases communes à toutes les bibliothèques."""
    t = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", s.get_text(" ")))
    m = re.search(r"Sur place Événements (.{0,900}?) S.y rendre", t)
    ph = re.split(r"(?<=[.!?])\s+", m[1].strip()) if m else []
    return " ".join(p for p in ph if p and not BANAL.search(p)).replace(" .", "")[:320]


def lire_annonce(a, auj):
    """Fermetures annoncées seulement dans le texte : grève du jour, ou « exceptionnellement fermée mercredi 30 décembre »."""
    exc, j = [], str(auj)
    for p in re.split(r"(?<=[.!?])\s+", a):
        if re.search(r"mouvement social|grève", p, re.I) and "ferm" in p:
            h = re.search(r"(?:à|dès|partir de)\s*(\d{1,2})\s*h\s*(\d{2})?", p)
            exc.append([j, j, {"max": int(h[1]) * 60 + int(h[2] or 0)} if h else {str(auj.weekday()): []}])
        elif re.search(r"exceptionnellement fermée?|est fermée? exceptionnellement", p) and not re.search(r"\bdu \w* ?\d|salle|\d ?h\b", p):
            for jours, mois in re.findall(r"((?:\d{1,2}(?:er)?(?:,| et)? ?(?:(?:lun|mar|mercre|jeu|vendre|same)di )?)+)(" + "|".join(MOISL) + ")", p):
                for n in re.findall(r"\d{1,2}", jours):
                    try:
                        d = dt.date(auj.year, MOISL.index(mois) + 1, int(n))
                    except ValueError:
                        continue
                    if (auj - d).days > 180:
                        d = d.replace(year=auj.year + 1)
                    if d >= auj:
                        exc.append([str(d), str(d), {str(d.weekday()): []}])
    return exc


def lire(html, auj):
    s = BeautifulSoup(html, "html.parser")
    per, exc = [], []
    b = s.find(class_=C + "regular")
    if b:
        titres = [bornes(li.get_text(" ")) for li in b.select("[role=option]")]
        if not titres:
            t = b.find(class_=C + "regular-main-title-text")
            titres = [bornes(t.get_text(" "))] if t else []
        blocs = []
        for r in b.find_all(class_=C + "regular-content-row"):
            if not blocs or blocs[-1][0].parent is not r.parent:
                blocs.append([])
            blocs[-1].append(r)
        if len(blocs) != len(titres):
            raise ValueError("périodes et tableaux ne correspondent pas")
        for bo, bloc in zip(titres, blocs):
            sem = [None] * 7
            for r in bloc:
                j = JOURS.index(r.find(class_=C + "regular-content-weekday").get_text(strip=True).lower())
                z = r.find(class_=C + "regular-content-timerange")
                e = z.find(class_=C + "regular-content-exceptional")
                sub = z.find_all(class_=C + "regular-content-exceptional-sub")
                sem[j] = heures(" ".join(x.get_text(" ") for x in sub) if e else z.get_text(" "))
                if e:  # jour particulier de la semaine affichée
                    t = e.get_text(" ")
                    m = re.search(r"(\d{2})/(\d{2})", t)
                    if m:
                        j1 = dt.date(auj.year, int(m[2]), int(m[1]))
                        if (auj - j1).days > 180:
                            j1 = j1.replace(year=auj.year + 1)
                        exc.append([str(j1), str(j1), {str(j1.weekday()): heures(t.replace(m[0], ""))}])
            t = bloc[0].parent.find(class_=C + "regular-content-title-text")
            titre = t.get_text(" ") if t else ""
            # un titre « fermeture » vaut pour toute la période, sauf grève ou manque de personnel (là, le tableau du jour fait foi)
            if re.search(r"fermeture|sera fermée|est fermée", titre, re.I) and not re.search(r"mouvement social|grève|effectif|anticipée|incident", titre, re.I):
                print("période fermée :", bo, titre.strip()[:110])
                sem = [[] for _ in range(7)]
                exc = [e for e in exc if not (bo and bo[0] <= e[0] <= bo[1])]
            if bo:
                per.append([*bo, sem])
    b = s.find(class_=C + "exceptional")
    if b:
        for li in b.find("ul").find_all("li", recursive=False):
            bo = bornes(li.find(class_=C + "exceptional-title").get_text(" "))
            sem = {}
            for r in li.find_all(class_=C + "exceptional-content-row"):
                j = JOURS.index(r.find(class_=C + "exceptional-content-weekday").get_text(strip=True).lower())
                h = heures(r.find(class_=C + "exceptional-content-timerange").get_text(" "))
                if h is not None:
                    sem[str(j)] = h
            if bo and bo[1] >= str(auj):
                exc.append([*bo, sem])
    # annonce générale : « Les jeudis 24 et 31 décembre, les bibliothèques (...) fermeront à 17h »
    m = re.search(r"24 et 31 décembre[^.]{0,80}fermeront à (\d{1,2})\s?h", s.get_text(" "))
    x = {"p": per, "e": exc}
    if m:
        an = auj.year if auj.month > 6 else auj.year - 1
        x["max"] = {f"{an}-12-{j}": int(m[1]) * 60 for j in (24, 31)}
    a = annonce(s)
    if a:
        for e in lire_annonce(a, auj):
            if "max" in e[2]:
                x.setdefault("max", {})[e[0]] = e[2]["max"]
            else:
                x["e"].insert(0, e)
        if re.search(r"ferm|exceptionnel|horaires|travaux|mouvement social|grève", a, re.I):
            x["a"] = a
    return x


MOIS = "janv févr mars avr mai juin juil août sept oct nov déc".split()


def affluences(html, auj):
    """Semaine affichée sur la page Affluences d'une bibliothèque."""
    s = BeautifulSoup(html, "html.parser")
    for x in s(["script", "style"]):
        x.decompose()
    t = re.sub(r"\s+", " ", s.get_text(" "))
    t = t[t.index("Ouvrir le calendrier"):].split("Informations pratiques")[0]
    exc = []
    for m in re.finditer(r"(?:lun|mar|mer|jeu|ven|sam|dim)\. (\d{2})/(\d{2}) (.*?)(?=(?:lun|mar|mer|jeu|ven|sam|dim)\. \d{2}/|$)", t):
        d = dt.date(auj.year, int(m[2]), int(m[1]))
        if (auj - d).days > 180:
            d = d.replace(year=auj.year + 1)
        h = [[int(a) * 60 + int(b), int(c) * 60 + int(e)] for a, b, c, e in re.findall(r"(\d{2}):(\d{2}) [–-] (\d{2}):(\d{2})", m[3])]
        if h or "Fermé" in m[3]:
            exc.append([str(d), str(d), {str(d.weekday()): h}])
    if not exc:
        raise ValueError("aucun horaire")
    return {"p": [], "e": exc}


def page(url):
    q = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; deux-pas; relecture des horaires)"})
    return urllib.request.urlopen(q, timeout=40).read().decode()


if __name__ == "__main__":
    ici = pathlib.Path(__file__).resolve().parent
    f = ici.parent / "public" / "horaires.json"
    src = json.loads((ici / "sources.json").read_text())
    old = json.loads(f.read_text())["b"] if f.exists() else {}
    auj = dt.datetime.now(dt.timezone(dt.timedelta(hours=1))).date()
    out, rates = {}, []
    for i, url in src["pages"].items():
        try:
            x = (affluences if "affluences.com" in url else lire)(page(url), auj)
            if not x["p"] and not x["e"]:
                raise ValueError("aucun horaire")
            out[i] = x
        except Exception as e:
            rates.append(i)
            print("gardé tel quel :", i, e)
            if i in old:
                out[i] = old[i]
        time.sleep(0.6)
    if len(rates) > len(src["pages"]) / 2:
        sys.exit("Trop de pages illisibles, rien n'est modifié.")
    # l'annonce générale de la Ville vaut pour tout son réseau
    plafond = {}
    for x in out.values():
        plafond.update({d: m for d, m in x.get("max", {}).items() if d[5:] in ("12-24", "12-31")})
    # horaires relevés à la main (grandes bibliothèques) et corrections
    for i, x in src["fixes"].items():
        y = out.setdefault(i, {"p": [], "e": []})
        ps = [p for p in x.get("p", []) if p not in y["p"]]
        es = [e for e in x.get("e", []) if e[1] >= str(auj) and e not in y["e"]]
        y["p"], y["e"] = ps + y["p"], es + y["e"]
        if "f" in x:
            y["f"] = x["f"]
    for i, x in out.items():
        if plafond and i.isdigit():
            x["max"] = {**plafond, **x.get("max", {})}
        x["p"] = [p for p in x["p"] if p[1] >= str(auj)]
    f.write_text(json.dumps({"maj": str(auj), "b": out}, ensure_ascii=False, separators=(",", ":")))
    print(len(src["pages"]) - len(rates), "pages relues sur", len(src["pages"]))
