# Éditeur mBot2 (Technologie Services)

Éditeur de programmation par blocs, en français, pour le robot **mBot2 de Makeblock** (carte CyberPi, MicroPython).
Ergonomie des éditeurs micro:bit (`easybloc_ts_mode_classe`) : bandeau orange, thèmes clair / sombre / contraste élevé /
saisons, blocs de la couleur de la puce de leur catégorie, titres de groupe avec trait de séparation, console, visite guidée.

## Lancer

- Double-cliquer sur `lancer_projet.bat` (ou `python app.py`) : l'éditeur s'ouvre sur http://localhost:8020.
- Pour envoyer un programme au robot : **Chrome ou Edge** (Web Serial). Fermer mBlock et mLink avant.
- Aucune dépendance Python (bibliothèque standard) ; Blockly 13.5.1 est embarqué dans `lib/blockly` (aucun CDN), avec le champ couleur officiel `@blockly/field-colour`.

## Exécutable Windows (sans Python)

- Construire : `python -m PyInstaller --noconfirm app.spec` (PyInstaller 6.22). Résultat en mode dossier (« onedir »,
  comme l'éditeur micro:bit) : `dist/Mbot2Easybloc_V1/Mbot2Easybloc_V1.exe` et son dossier `_internal/` (≈ 15 Mo).
- Distribuer le **dossier entier**, jamais l'exe seul : zipper `dist/Mbot2Easybloc_V1` en `dist/Mbot2Easybloc_V1.zip`
  (≈ 6 Mo, dossier racine `Mbot2Easybloc_V1`), puis supprimer `build/`. `build/` et `dist/` ne sont pas versionnés.
- L'exe sert les copies embarquées dans `_internal/` (`sys._MEIPASS`) : port 8020, ou l'un des neuf suivants s'il
  est occupé ; il ouvre le navigateur (sauf option `--sans-navigateur`) et n'affiche pas de console. Pour l'arrêter :
  Gestionnaire des tâches, ou fermer la session Windows.
- Tout nouveau fichier chargé par `index.html` doit être ajouté à la liste `datas` de `app.spec`. Au changement de
  version : `VERSION` (`app.py`), menu Aide (`index.html`), nom de l'exe (`app.spec`) et `version_info.txt`.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | page, styles (thèmes repris des éditeurs micro:bit), bandeau, panneaux, fenêtres |
| `blocs.js` | blocs mBot2, générateur Python (format mBlock « téléversement »), générateur « SIMU » pour le simulateur |
| `app.js` | espace Blockly, boîte à outils et couleurs, thèmes Blockly, code Python, fichiers, exemples, aide, console |
| `simulateur.js` | robot 2D sur piste à l'échelle (200 × 150 cm), capteurs, écran 128 × 128, LED, son, boutons |
| `logo_ts_clair.png` | logo Technologie Services à texte blanc pour le bandeau bleu nuit (le contraste élevé garde `logo_ts.png` sur pastille blanche) |
| `images/mbot2_dessus.png` | photo du mBot2 vu de dessus (fond transparent), dessinée par le simulateur à l'échelle des roues |
| `exemples_aide.js` | un programme d'exemple par bloc, montré dans « Aide sur ce bloc » avec le bouton « Insérer l'exemple » |
| `vue3d.js` | vue 3D de la piste et du robot (bouton « Vue 3D ») : relief de la piste Puzzle concours, bascule, ombres ; Three.js chargé au premier clic |
| `scene.js` | extension « Scène » : scène de lutins 480 × 360 façon Scratch (dessins, clics, clavier, moteur des lutins), reprise de l'éditeur Maqueen |
| `blocs_scene.js` | les 23 blocs de l'extension « Scène » (simulateur seulement ; `pass` dans le code Python du robot) |
| `exercices.js` | moteur des exercices pas à pas : liste, panneau « Mission », vérification des blocs, des questions et du comportement dans le simulateur |
| `exercices_mbot2.js` | les 17 exercices (5e, 4e, 3e) : consignes, indices, règles, blocs de départ et solutions |
| `blockly_fr.js` | messages de Blockly 13 que `msg/fr.js` laisse en anglais (aide au clavier, lecteurs d'écran, sélecteur de couleur) |
| `blocs_ia.js` | blocs « IA » : code Python du robot (pilote qui lit les résultats envoyés par le PC), simulation, ouverture de la fenêtre IA |
| `ia.js`, `ia-immediat.js`, `ia-son-immediat.js` | fenêtre IA, reprise de l'éditeur micro:bit : apprentissage immédiat (images, mains, bras, sons), QR codes, modèles Teachable Machine |
| `lib/mediapipe`, `lib/zxing`, `lib/tm` | bibliothèques de l'IA (29 Mo), chargées seulement à la première utilisation |
| `lib/three/` | Three.js 0.160.0 (`three.module.min.js`, licence MIT dans `lib/three/LICENSE`), embarqué pour fonctionner hors ligne |
| `televersement.js` | envoi du programme dans le CyberPi par USB (protocole F3…F4 de mBlock) et console du robot |
| `bandeau.js` | thème, contraste, saisons et décors, puces, recherche de blocs (repris de `easybloc_ts_mode_classe`) |
| `tuto.js` | visite guidée (moteur repris de `easybloc_ts_mode_classe`, étapes mBot2) |
| `app.py`, `lancer_projet.bat` | petit serveur local sans cache |
| `app.spec`, `version_info.txt` | construction de l'exe Windows (PyInstaller) et sa ressource de version |

## Programme généré

```python
# Programme créé avec l'éditeur mBot2 (Technologie Services)
import event, time, cyberpi, mbot2, mbuild

@event.start
def on_start():
    cyberpi.console.println('Je trace un carré')
    for count in range(4):
        mbot2.straight(30)
        mbot2.turn(90)
```

- Seuls les blocs placés sous un événement (« quand le programme démarre », « quand le bouton … est pressé »,
  « quand je reçois … ») ou dans une fonction s'exécutent ; un bloc posé seul est grisé.
- Sur tous les blocs, une vitesse positive fait **avancer** la roue. Le moteur droit (EM2) étant monté en miroir,
  le générateur inverse son signe : `mbot2.drive_speed(50, -50)` = avancer (documentation Makeblock).
- « Enregistrer » produit un vrai fichier `.py` ; les blocs y sont ajoutés en dernière ligne (commentaire
  `# blocs-mbot2:`) pour pouvoir le rouvrir dans l'éditeur. Le dernier programme est aussi gardé dans le navigateur.

## Envoi au robot (téléversement)

Makeblock ne publie pas le protocole. Il est repris de deux rétro-ingénieries indépendantes et concordantes :
[weare2plus3/cyberpi-uploader](https://github.com/weare2plus3/cyberpi-uploader) et
[dachrisch/mbot2-course-setup](https://github.com/dachrisch/mbot2-course-setup).
115 200 bauds ; trame `F3 | (F3+lenLo+lenHi)&FF | lenLo lenHi | corps | somme(corps)&FF | F4` ;
2 × [ping `0D 00 00`, exec « import config », exec « repl_enable = False »], en-tête de `/flash/_xx_main.py`,
blocs de 80 octets (le dernier de 4), ping + exec + exec, puis fermeture et réouverture du port (redémarrage).

Vérifié **sans robot** : trames, découpage, somme XOR, et un envoi complet contre un CyberPi simulé dans la page.

## À vérifier sur un vrai mBot2

1. **Envoi réel** : jamais testé sur le matériel. Si le robot ne répond pas : identifiant USB (filtre `0x1A86`,
   case « Afficher tous les ports série »), pilote CH340 / CH9102, redémarrage après réouverture du port.
2. **Sens de `get_offset_track`** (bloc « écart à la ligne ») : la documentation dit « -100 = capteur à gauche de la
   ligne » ; le simulateur suit cette convention, à confirmer.
3. **Ordre des 4 capteurs de ligne** (L2, L1, R1, R2) et réglage « voit la ligne » après calibrage du capteur.
4. **Dimensions** du simulateur : diamètre des roues 6,5 cm et entraxe 11,5 cm sont **estimés** ; à mesurer
   (`ROUE_D`, `ENTRAXE` en tête de `simulateur.js`) puis comparer `avancer de 100 cm` et `tourner de 360°`.
5. **Noms des sons** enregistrés (`hello`, `yeah`, `wow`, `laugh`, `right`, `wrong`, `level-up`, `score`, `laser`,
   `beeps`) et `display.show_label(…, index=…)`.

## Tests rapides (console du navigateur)

- `mbot2Test.chargerExemple('ligne'); mbot2Test.genererPython()` : code Python d'un exemple.
- `Simulateur.etat()` : position, vitesses, capteurs du robot simulé.
- `TeleversementTest.trame(TeleversementTest.corpsPing())` → `F3 F6 03 00 0D 00 00 0D F4`.

## Relief (piste « Puzzle concours »)

Hauteurs **estimées**, la fiche du pack réf. 277697 ne les donnant pas : étage 1 à 6 cm, étage 2 à 12 cm, rampes d'une
dalle (25 cm, 6 cm de dénivelé, environ 13°), bascule de 25 cm pivotant à 3 cm du sol. À corriger après mesure dans `RELIEF` en tête de la partie
« Relief » de `simulateur.js`. Le robot ralentit un peu en montée, le bloc « angle de tangage » lit la pente, la bascule
penche du côté du centre du robot, et un robot qui quitte l'étage par le côté tombe (message dans la console).
Parcours : rampe du côté droit vers l'étage 1 (virage), rampe vers l'étage 2, puis deux rampes pour redescendre au sol.

## Éditeur de piste en dalles (« Ma piste »)

Bouton « Modifier la piste » : grille de 8 × 6 dalles de 25 cm sur la vue de dessus, palette de 20 dalles en dessous
(lignes, virages, zigzags, ligne discontinue, croisements en T et en X avec marques vertes, arrivée, pentes et étages 1
et 2, bascule). Choisir une dalle puis cliquer une case la pose (elle remplace la dalle présente) ; « Pivoter » tourne la
dalle choisie, un clic droit tourne une dalle posée ; « Gomme » retire ; « Départ ici » prend la position du robot.
La première ouverture part d'une copie de la piste du concours. « Ma piste » est gardée dans le navigateur et enregistrée
avec le programme dans le fichier `.py` ; le relief, la bascule et la vue 3D suivent les dalles posées.
La dalle « Étage 2, ligne droite » est un **pont** évidé : tablier à 12 cm (environ 11 cm de hauteur libre, le mBot2
mesure environ 9 cm), ligne au sol qui le croise à angle droit. Un robot arrivé par les rampes roule dessus ; un robot
au sol passe dessous, ses capteurs lisant alors le sol. Vue de dessus : tablier en transparence ; vue 3D : tablier sur
quatre piliers d'angle.
L'éditeur ne vérifie pas encore que les lignes de deux dalles voisines se raccordent.

## Mise à jour du simulateur (19/12/2026, reprise de l'éditeur Maqueen)

- **Piste façon vrai pack** (maquette C) : fond crème papier (#f2eee5), relief en gris plus marqués, joints des dalles
  en puzzle (deux tenons par bord, à côté de la ligne ; encoches sur le pourtour), dessinés en « darken » pour ne jamais
  couper la ligne. Vérifié : les capteurs de ligne ne prennent ni le fond, ni les joints, ni le relief pour la ligne.
- **Robot 3D réaliste** (maquette A) : photo plaquée sur le dessus d'un châssis en aluminium bleu, capteur à ultrasons,
  pneus à crampons, roulette, LED qui brillent ; matériaux physiques, reflets (environnement en dégradé), contre-jour bleuté.
- **Déplacement 3D lissé** : le robot dessiné rejoint la position calculée en ~0,1 s et ses roues tournent ; sans lissage
  si le système demande moins d'animations. La simulation et les capteurs ne changent pas. Vue 3D pilotable au clavier
  (flèches, + et -).
- **Sélecteur de piste lisible** : libellé « Piste », icône, texte 14 px, cadre orange, 44 px de haut.

## Extension « Scène » (19/12/2026, reprise de l'éditeur Maqueen)

Fichier > Extensions > « Scène » ajoute la catégorie « Scène » (après « Son ») et une bascule « Piste / Scène » en haut
du simulateur ; la scène prend la place de la piste, le CyberPi reste dessous. Le choix est retenu par le navigateur
(`mbot2_extensions`) et enregistré dans le fichier `.py` (champ `extensions` des blocs) ; un fichier qui contient des blocs
« Scène » active l'extension à l'ouverture.

- 6 lutins (TS-Bot et ses 22 costumes, Balle, Étoile, Fusée, Poisson, Papillon), 5 arrière-plans, bulles « dire / penser ».
- Un tour de boucle qui change un lutin dure 1/30 s : « avancer de 4 pas » dans « répéter indéfiniment » fait environ
  120 pas par seconde, comme Scratch. « glisser » et « dire … pendant » attendent sur l'horloge de simulation.
- « quand le lutin est cliqué » et « quand la touche est pressée » lancent la simulation si elle est arrêtée ; le contact
  (bord ou autre lutin) se déclenche une fois, au début du contact.
- Sur le robot, ces blocs ne font rien : le CyberPi n'a pas de scène.

## Exercices pas à pas (19/12/2026, repris de l'éditeur Maqueen)

Fichier > Apprendre > « Exercices pas à pas ». 17 exercices suivant le projet d'aménagement des programmes de
technologie du cycle 4 (CSP, juin 2025) : 5e « Lire et modifier un programme » (6), 4e « Compléter et faire évoluer »
(6), 3e « Concevoir et structurer » (5). Chaque exercice : consigne, 3 indices, solution, étoiles (3 sans aide, une de
moins par indice ou mauvaise réponse, 1 avec la solution). Un exercice s'ouvre quand le précédent est réussi ; la case
« Tout ouvrir (enseignant) » les ouvre tous.

- Trois vérifications : blocs posés (règle), question à choix, comportement du robot dans le simulateur (revenir au
  départ après un carré, suivre l'ovale 15 s, s'arrêter sur la zone verte).
- Progression par prénom (pas de nom de famille), dans le navigateur (`mbot2_exercices_v1`), exportable en `.json`.
- Pour ajouter ou modifier un exercice : `exercices_mbot2.js` (format décrit en tête du fichier). Ne pas changer l'`id`
  d'un exercice déjà utilisé : la progression s'y rattache.

## Intelligence artificielle (20/12/2026, reprise de l'éditeur micro:bit)

Bouton « IA » du bandeau : même fenêtre que l'éditeur micro:bit (apprentissage immédiat d'images, de signes de la
main, de positions des bras ou de sons ; lecture et création de QR codes ; modèles Teachable Machine en mode
administrateur). La reconnaissance se fait dans le navigateur ; le programme ne reçoit que le résultat,
`IA:<vision|son|qr>:<classe>:<confiance>`, renvoyé toutes les 500 ms et oublié après 1,5 s. Catégorie « IA » après Son.

- Simulation : les résultats arrivent directement dans le programme simulé (`EB_ia`, `blocs_ia.js`).
- Robot : avec la console connectée (« Écouter le robot ») et « Envoyer au robot » activé dans la fenêtre IA,
  `televersement.js` envoie chaque résultat au CyberPi par une trame « exec » qui l'ajoute à `builtins._ia_file` ; le
  pilote généré par les blocs IA la lit toutes les 50 ms. Les blocs « allumer la caméra / le micro » écrivent
  `#IA|camera|1`, que la console reconnaît. **Chemin pas encore essayé sur un vrai mBot2** (Makeblock ne documente pas
  la lecture de l'USB par un programme téléversé) : à tester, la simulation n'en dépend pas.

## Passage à Blockly 13.5.1 (21/12/2026, comme les éditeurs Maqueen et mBot1)

- `lib/blockly` : Blockly 10.4.3 remplacé par 13.5.1, copié de l'éditeur Maqueen. Le champ couleur, sorti de Blockly
  en version 11, vient du module officiel `@blockly/field-colour` (`lib/blockly/field-colour.js`, copié de l'éditeur
  mBot1). Rendu « geras » conservé.
- Code adapté : blocs détachés grisés par `setDisabledReason` (raison « orphelin » ; un ancien fichier qui notait un
  bloc détaché « enabled: false » est converti à l'ouverture), table des variables (`getVariableMap()`), paramètres des
  fonctions (`arguments_`), générateur `Blockly.CodeGenerator`, classes CSS de la colonne des catégories renommées,
  zone « Rechercher un bloc » protégée du gestionnaire de focus, événement dont tous les blocs sont désactivés : `pass`.
- Vérifié : code Python et code du simulateur identiques à Blockly 10.4.3 pour les 85 blocs de la boîte à outils, les
  5 exemples et les blocs de départ et solutions des 17 exercices.
