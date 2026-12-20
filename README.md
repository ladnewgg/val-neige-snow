# Val Neige

**Démo en ligne : <https://snow.saloum.fr>**

Ce POC est l'une des deux implémentations construites lors d'une comparaison faite avec [skill-benchmark](https://github.com/ladnewgg/skill-benchmark) : même prompt, mêmes données figées, deux configurations d'agents de code. L'autre implémentation : [val-neige-fall](https://github.com/ladnewgg/val-neige-fall) (<https://fall.saloum.fr>).

POC de suivi de l'enneigement : la hauteur de neige estimée sur chaque tronçon de piste de la station Val Neige, à partir de trois modèles météo, lisible d'un coup d'œil sur une carte 3D vivante.

## Lancer

```bash
npm ci
npm run dev          # http://localhost:3000
npx tsc --noEmit     # typage
npm run lint         # ESLint
```

Next.js (App Router) + TypeScript + Tailwind. Les données figées de `data/` (station, météo horaire de 3 sources sur 168 h) sont chargées au démarrage dans SQLite (`better-sqlite3`, en mémoire). Carte : MapLibre GL JS, fond OpenFreeMap, relief Terrarium ; sans WebGL ou sans réseau, un plan SVG simplifié prend le relais.

## La page

- **Carte** : les tronçons colorés selon l'état de la piste (OK ≥ 40 cm, à surveiller ≥ 20 cm, critique en dessous) ou selon leur hauteur ; survol pour le détail, clic pour ouvrir la piste.
- **Curseur « Date »** (0 à 168 h depuis le début de la période) et lecture animée de la semaine, avec la bande météo (chutes, température) et la météo de l'heure à 2 000 m.
- **Liste des pistes** avec leur hauteur minimale, et **indicateur de confiance** calculé sur l'écart entre modèles pendant les 24 h précédentes.
- **Fiche piste** : hauteur de chaque tronçon, courbe de la semaine avec la bande d'incertitude des sources, « Pourquoi ce tronçon ? » (altitude, exposition, vent, fonte, pluie) et comparaison des modèles.

## Le modèle, en bref

Fusion horaire des sources (moyenne pondérée ; direction du vent de la source la plus lourde), puis pour chaque tronçon : correction de température par l'altitude (0,0065 °C/m), pluie au-dessus de 1 °C, bonus orographique (+0,08 %/m), vent (accumulation sous le vent, érosion au vent), fonte degré-heure renforcée par le soleil sur les versants sud, tassement de 0,15 %/h. Le même calcul source par source donne la bande d'incertitude.

## API (JSON, valeurs arrondies à 0,1)

| Route | Contenu |
|---|---|
| `GET /api/station` | station, période, sources et poids |
| `GET /api/pistes?at=` | état de chaque piste à l'instant `at` (défaut : fin de période) |
| `GET /api/pistes/:id?at=` | idem + tronçons |
| `GET /api/segments/:id/series` | 168 heures : hauteur, neige, fonte, hauteur par source |
| `GET /api/sources?from=&to=` | cumul de neige par source, écart, confiance |
| `GET /api/geometry`, `/api/timeline`, `/api/segments/:id/explain?at=` | géométrie GeoJSON, toutes les valeurs heure par heure, décomposition d'une hauteur |

`at` invalide ou hors période → 400 ; identifiant inconnu → 404.
