# Deux Pas

Les bibliothèques et les mosquées de Paris les plus proches l'une de l'autre, à pied, avec les heures d'ouverture et de prière. Site pour téléphone : https://deuxpas.pages.dev

Tu peux copier ce site, le modifier et mettre en ligne ta propre version. Ta copie est indépendante : ce que tu changes chez toi ne change rien au site d'origine.

## Faire ta version

1. En haut de cette page, touche **Fork**, puis **Create fork**. Tu as maintenant ta copie sur ton compte GitHub.
2. Mets-la en ligne gratuitement sur Cloudflare : ouvre https://dash.cloudflare.com/?to=/:account/workers-and-pages/create/pages, choisis **Import an existing Git repository**, puis ta copie.
   - Project name : le nom que tu veux, ce sera ton adresse
   - Build command : vide
   - Build output directory : `public`
3. Dans l'onglet **Actions** de ta copie, active les workflows, puis lance **Horaires des bibliothèques** avec **Run workflow**. Les horaires seront ensuite relus au moins une fois par jour (GitHub lance ces relectures avec du retard). Sans cette étape, ils restent figés.

Donne un autre nom à ton site, pour qu'on ne le confonde pas avec celui-ci.

## Modifier

| Pour changer | Fichier |
|---|---|
| Les couleurs et la mise en page | `public/style.css` |
| Le fonctionnement et la carte | `public/app.js` |
| Le nom et le logo | `public/index.html`, `public/manifest.webmanifest`, `public/icone*` |
| Les heures de prière | `public/prieres.js` |
| Les lieux et les trajets | `public/lieux.json` |
| Les horaires relevés à la main | `outils/sources.json` |

Voir le site sur ton ordinateur : `python -m http.server -d public`, puis http://localhost:8000

Ajouter une mosquée ou une bibliothèque, avec ses trajets à pied :

```
python outils/ajouter_lieu.py mosquee identifiant "Nom" "12 rue Exemple" "75011 Paris"
```

## Les données

- **`public/horaires.json`** : relu au moins une fois par jour sur paris.fr et Affluences. Une page illisible garde ses anciens horaires. Ne le modifie pas à la main, il serait écrasé.
- **`outils/sources.json`** : pages à relire, et horaires des grandes bibliothèques (BnF, Bpi, Sainte-Geneviève, Sainte-Barbe, IMA, Cité des sciences…). À revoir avant chaque période de vacances.
- **`public/lieux.json`** : `b` bibliothèques, `m` mosquées, `r` trajets à pied (distance en mètres, tracé compact).
- **`public/prieres.js`** : en décembre, affiche de la Grande Mosquée de Paris. Les autres mois, calcul calé sur cette affiche, à quelques minutes près.

Les horaires peuvent changer : vérifie sur la page officielle avant de te déplacer.

## Licences

- **Code** : MIT (voir `LICENSE`). Tu peux tout faire avec, en gardant la mention de licence.
- **Données** : adresses des bibliothèques, Ville de Paris (Paris Data) et OpenStreetMap, ODbL. Trajets et adresses, IGN et Base Adresse Nationale, Licence Ouverte 2.0. Garde la mention de ces sources, et partage sous ODbL la base que tu en tires.
- **Fond de carte** : OpenFreeMap, © OpenMapTiles, © OpenStreetMap. Garde la mention affichée sur la carte.
- **Inclus dans `public/vendor`** : MapLibre GL JS (BSD-3) et la police Figtree (OFL), avec leurs licences.
