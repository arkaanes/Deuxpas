# Deux Pas

Les bibliothèques et les mosquées de Paris les plus proches l'une de l'autre, à pied. Site pour téléphone.

## Mise en ligne (Cloudflare)

En Worker : `npx wrangler deploy`, tout est dans `wrangler.jsonc`. En Pages :

- Commande de build : aucune
- Dossier de sortie : `public`

## Données

- `public/horaires.json` : relu chaque nuit par `.github/workflows/horaires.yml` (paris.fr, Affluences). Une page illisible garde ses anciens horaires.
- `outils/sources.json` : pages relues, et horaires relevés à la main pour les grandes bibliothèques (BnF, Bpi, Sainte-Geneviève, Sainte-Barbe, IMA, Cité des sciences…). À revoir avant chaque période de vacances.
- `public/lieux.json` : `b` bibliothèques, `m` mosquées, `r` trajets à pied (distance en mètres, tracé encodé). Trajets : IGN, Géoplateforme.
- `public/prieres.js` : en décembre, affiche officielle de la Grande Mosquée de Paris. Les autres mois, calcul calé sur cette affiche.

Fond de carte : OpenFreeMap, © OpenStreetMap.
