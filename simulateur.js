// simulateur.js — mBot2 simule en 2D, vue de dessus, sur une piste a l'echelle (unites : cm, s, degres).
//
// Le programme des blocs est traduit en JavaScript asynchrone par blocs.js (generateur « SIMU ») ; il appelle
// l'objet R cree ici a chaque lancement. Le robot avance selon la vitesse de ses deux roues (entrainement
// differentiel) ; les capteurs lisent la piste : ultrasons par lancer de rayons sur les obstacles et les murs,
// quad RGB par lecture de la couleur du sol sous chacun des 4 capteurs.
//
// Dimensions : mBot2 ≈ 18 × 13 cm (fiches revendeurs), moteurs 200 tr/min max, ultrasons 3 a 300 cm (Makeblock).
// Diametre des roues et entraxe NON documentes : valeurs estimees, a mesurer sur un vrai robot (ROUE_D, ENTRAXE).

(function () {
    'use strict';
    const $ = id => document.getElementById(id);

    // ---------- Geometrie du robot (cm ; f = vers l'avant depuis l'axe des roues, l = vers la droite) ----------
    const ROUE_D = 6.5;             // diametre des roues (estime)
    const ENTRAXE = 11.5;           // distance entre les deux roues (estimee)
    const CORPS = { arriere: -7, avant: 11, demiLargeur: 6.5 };
    const ULTRASONS_F = 10.5;
    const QUAD_F = 7.5;
    const QUAD_L = { L2: -2.7, L1: -0.9, R1: 0.9, R2: 2.7 };
    const RPM_MAX = 200;
    const TAU_MOTEUR = 0.08;        // temps de reponse des moteurs (s)

    // ---------- Pistes (200 × 150 cm, dessinees a 4 px/cm) ----------
    const LARGEUR = 200, HAUTEUR = 150, ECH = 4;
    // Reglages du panneau (memes curseurs que le simulateur micro:bit, memorises pour ce navigateur) :
    //  - largeur de la ligne noire des pistes, en cm : plus etroite, plus facile de la perdre ;
    //  - echelle du robot : purement visuelle (dessin agrandi), sans effet sur sa position, ses capteurs ni les collisions.
    function lireReglage(cle, defaut, min, max) {
        let v = NaN;
        try { v = parseFloat(localStorage.getItem(cle)); } catch (e) { /* navigation privee */ }
        return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : defaut;
    }
    let LARGEUR_LIGNE = lireReglage('mbot2_largeur_ligne', 2.5, 1, 5);
    let ECHELLE_ROBOT = lireReglage('mbot2_echelle_robot', 1, 1, 4);
    function courbeFermee(ctx, pts) {   // Catmull-Rom fermee passant par tous les points
        const n = pts.length;
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i < n; i++) {
            const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
            ctx.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6,
                              p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
        }
    }
    // Fond creme papier, comme le vrai pack de dalles (maquette C, dec. 2026, reprise de l'editeur Maqueen). Les capteurs
    // le lisent comme du blanc (gris ≈ 89 sur 100, seuil de la ligne : 50).
    const FOND_PISTE = '#f2eee5';
    function quadrillage(ctx) {
        ctx.strokeStyle = '#e6e1d6'; ctx.lineWidth = 0.15;
        for (let x = 10; x < LARGEUR; x += 10) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HAUTEUR); ctx.stroke(); }
        for (let y = 10; y < HAUTEUR; y += 10) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(LARGEUR, y); ctx.stroke(); }
    }
    const SINUEUX = [[40, 28], [100, 48], [160, 28], [180, 75], [160, 122], [120, 100], [80, 126], [28, 112], [22, 70]];
    const PISTES = {
        libre: { nom: 'Sol libre', depart: [40, 75, 0], obstacles: [], dessin: quadrillage },
        ovale: {
            nom: 'Ovale (suivi de ligne)', depart: [92, 120, 0], obstacles: [],
            dessin(ctx) {
                quadrillage(ctx);
                ctx.strokeStyle = '#111'; ctx.lineWidth = LARGEUR_LIGNE;
                ctx.beginPath(); ctx.arc(55, 75, 45, Math.PI / 2, 3 * Math.PI / 2); ctx.lineTo(145, 30);
                ctx.arc(145, 75, 45, -Math.PI / 2, Math.PI / 2); ctx.closePath(); ctx.stroke();
            },
        },
        sinueux: {
            nom: 'Circuit sinueux (suivi de ligne)', obstacles: [],
            depart: (() => {   // sur la ligne, capteurs au-dessus du trait, dans le sens du parcours
                const [p0, p1, pn] = [SINUEUX[0], SINUEUX[1], SINUEUX[SINUEUX.length - 1]];
                const a = Math.atan2(p1[1] - pn[1], p1[0] - pn[0]);
                return [p0[0] - Math.cos(a) * QUAD_F, p0[1] - Math.sin(a) * QUAD_F, a * 180 / Math.PI];
            })(),
            dessin(ctx) {
                quadrillage(ctx);
                ctx.strokeStyle = '#111'; ctx.lineWidth = LARGEUR_LIGNE; ctx.lineJoin = 'round';
                ctx.beginPath(); courbeFermee(ctx, SINUEUX); ctx.closePath(); ctx.stroke();
            },
        },
        obstacles: {
            nom: 'Arène à obstacles', depart: [22, 75, 0],
            obstacles: [{ x: 70, y: 62, w: 20, h: 26 }, { x: 120, y: 18, w: 18, h: 30 }, { x: 125, y: 100, w: 30, h: 18 }, { x: 165, y: 60, w: 16, h: 16 }],
            dessin: quadrillage,
        },
        // Pistes en dalles de 25 cm (DALLES plus bas) : la piste du concours, et « Ma piste », modifiable avec l'editeur.
        puzzle: { nom: 'Puzzle concours (dalles 25 cm)', depart: [55, 112.5, 0], obstacles: [], grille: () => GRILLE_CONCOURS,
                  dessin: c => dessinerGrille(c, GRILLE_CONCOURS) },
        perso: { nom: 'Ma piste (dalles)', get depart() { return perso.depart; }, obstacles: [], grille: () => perso.grille,
                 dessin: c => dessinerGrille(c, perso.grille) },
        couleurs: {
            nom: 'Zones de couleur', depart: [20, 75, 0], obstacles: [],
            dessin(ctx) {
                quadrillage(ctx);
                const zones = [['#e03131', 45], ['#fcc419', 80], ['#2f9e44', 115], ['#1971c2', 150]];
                for (const [c, x] of zones) { ctx.fillStyle = c; ctx.fillRect(x, 60, 25, 30); }
                ctx.fillStyle = '#111'; ctx.fillRect(183, 20, 4, 110);
            },
        },
    };

    // ---------- Etat ----------
    const horloge = { t: 0, attentes: [] };   // temps de simulation (s) et attentes du programme
    const robot = { x: 40, y: 75, a: 0, cibleG: 0, cibleD: 0, rpmG: 0, rpmD: 0, angleG: 0, angleD: 0, cap0: 0 };
    let piste = 'ovale', obstacles = [], sol = null, solDessous = null;   // pixels lus par les capteurs (sur le tablier / dessous)
    // Trois dessins du sol : « fond » pour l'affichage (tablier des ponts en transparence), « fondDessus » tel que le voit un
    // robot sur le tablier, « fondDessous » tel que le voit un robot qui passe sous un pont (sans tablier). Sans pont,
    // les trois sont identiques et seul « fond » est dessine.
    const nouveauFond = () => {
        const cv = document.createElement('canvas');
        cv.width = LARGEUR * ECH; cv.height = HAUTEUR * ECH;
        cv.getContext('2d', { willReadFrequently: true });   // la piste est relue (getImageData) a chaque changement
        return cv;
    };
    const fond = nouveauFond(), fondDessus = nouveauFond(), fondDessous = nouveauFond();
    let modeSol = 'affichage', avecPont = false;
    const canevas = $('piste'), ctx = canevas.getContext('2d');

    /** Dessine le sol de la piste et le relit pour les capteurs (sans toucher au robot ni aux obstacles). */
    let versionSol = 0;   // change a chaque redessin du sol : la vue 3D recopie alors la texture
    function rendreSol(cv, mode) {
        const c = cv.getContext('2d');
        modeSol = mode;
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.fillStyle = FOND_PISTE; c.fillRect(0, 0, cv.width, cv.height);
        c.setTransform(ECH, 0, 0, ECH, 0, 0);
        PISTES[piste].dessin(c);
        modeSol = 'affichage';
        return c.getImageData(0, 0, cv.width, cv.height).data;
    }
    function dessinerSol() {
        const p = PISTES[piste];
        avecPont = !!(p.grille && p.grille().some(rangee => rangee.some(cell => cell && DALLES[cell.type] && DALLES[cell.type].pont)));
        const affichage = rendreSol(fond, 'affichage');
        if (avecPont) { sol = rendreSol(fondDessus, 'dessus'); solDessous = rendreSol(fondDessous, 'dessous'); }
        else { sol = affichage; solDessous = affichage; }
        versionSol++;
    }
    function chargerPiste(cle) {
        piste = PISTES[cle] ? cle : 'ovale';
        const p = PISTES[piste];
        dessinerSol();
        obstacles = p.obstacles.map(o => Object.assign({}, o));
        replacer();
        try { localStorage.setItem('mbot2_piste', piste); } catch (e) { /* navigation privee */ }
    }
    function replacer() {
        Object.assign(relief, { tombe: false, z: 0, tangage: 0 });
        basculesEtat = {};
        const [x, y, a] = PISTES[piste].depart;
        Object.assign(robot, { x, y, a: a * Math.PI / 180, cibleG: 0, cibleD: 0, rpmG: 0, rpmD: 0 });
        relief.z = hauteur(x, y);
    }

    // ---------- Capteurs ----------
    const avant = (f, l) => [robot.x + Math.cos(robot.a) * f - Math.sin(robot.a) * l, robot.y + Math.sin(robot.a) * f + Math.cos(robot.a) * l];
    function couleurSolEn(x, y) {   // moyenne 3 × 3 pixels (0 a 255)
        let r = 0, g = 0, b = 0, n = 0;
        // Robot au sol sous un pont : ses capteurs voient le sol, pas le tablier.
        const pixels = avecPont && relief.z < 6 && (() => { const l = lieu(x, y); return l && l.d && l.d.pont; })() ? solDessous : sol;
        const cx = Math.round(x * ECH), cy = Math.round(y * ECH);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            const px = cx + dx, py = cy + dy;
            if (px < 0 || py < 0 || px >= fond.width || py >= fond.height) { n++; continue; }   // hors piste : noir
            const i = (py * fond.width + px) * 4;
            r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; n++;
        }
        return [r / n, g / n, b / n];
    }
    const luminance = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    function gris(capteur) {   // lumiere reflechie : ~95 sur blanc, ~5 sur noir
        const [x, y] = avant(QUAD_F, QUAD_L[capteur] || 0);
        return Math.round(5 + 90 * luminance(couleurSolEn(x, y)));
    }
    const voitLigne = capteur => gris(capteur) < 50;
    function nomCouleur(rgb) {
        const [r, g, b] = rgb.map(c => c / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), s = max ? (max - min) / max : 0;
        if (s < 0.3) return max > 0.55 ? 'white' : 'black';
        let h;
        if (max === r) h = ((g - b) / (max - min) + 6) % 6; else if (max === g) h = (b - r) / (max - min) + 2; else h = (r - g) / (max - min) + 4;
        h *= 60;
        if (h < 25 || h >= 330) return 'red';
        if (h < 70) return 'yellow';
        if (h < 160) return 'green';
        if (h < 200) return 'cyan';
        if (h < 260) return 'blue';
        return 'purple';
    }
    function ecartLigne() {
        // Barycentre de la ligne sous la barre de capteurs (± 4 cm). Convention de la documentation Makeblock :
        // -100 = capteur a gauche de la ligne (ligne a droite). A verifier sur le vrai robot.
        let somme = 0, poids = 0;
        for (let l = -4; l <= 4.001; l += 0.5) {
            const [x, y] = avant(QUAD_F, l), noir = 1 - luminance(couleurSolEn(x, y));
            if (noir > 0.5) { somme += l * noir; poids += noir; }
        }
        if (!poids) return 0;
        return Math.round(Math.max(-100, Math.min(100, -(somme / poids) / 3.6 * 100)));
    }
    function rayon(x, y, dx, dy) {   // distance jusqu'au premier obstacle ou mur
        let t = Infinity;
        const tranche = (o) => {
            let tmin = -Infinity, tmax = Infinity;
            for (const [p, d, a, b] of [[x, dx, o.x, o.x + o.w], [y, dy, o.y, o.y + o.h]]) {
                if (Math.abs(d) < 1e-9) { if (p < a || p > b) return; continue; }
                let t1 = (a - p) / d, t2 = (b - p) / d;
                if (t1 > t2) [t1, t2] = [t2, t1];
                tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
            }
            if (tmax >= tmin && tmin > 0) t = Math.min(t, tmin);
        };
        obstacles.forEach(tranche);
        if (dx > 0) t = Math.min(t, (LARGEUR - x) / dx); else if (dx < 0) t = Math.min(t, -x / dx);
        if (dy > 0) t = Math.min(t, (HAUTEUR - y) / dy); else if (dy < 0) t = Math.min(t, -y / dy);
        return t;
    }
    function mesureUltrasons() {
        const [x, y] = avant(ULTRASONS_F, 0);
        let d = Infinity;
        for (const ecart of [-0.12, 0, 0.12]) d = Math.min(d, rayon(x, y, Math.cos(robot.a + ecart), Math.sin(robot.a + ecart)));
        return d > 300 ? 300 : Math.max(3, Math.round(d * 10) / 10);
    }

    // ---------- Mouvement ----------
    function collision() {
        const pts = [];
        for (const f of [CORPS.arriere, 2, CORPS.avant]) for (const l of [-CORPS.demiLargeur, 0, CORPS.demiLargeur]) if (f !== 2 || l !== 0) pts.push(avant(f, l));
        return pts.some(([x, y]) => x < 0 || y < 0 || x > LARGEUR || y > HAUTEUR ||
            obstacles.some(o => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h));
    }
    // ---------- Dalles de 25 cm (pistes « Puzzle concours » et « Ma piste ») ----------
    // Comme le « Pack puzzle concours robotique » (Technologie Services, ref. 277697). Chaque dalle est dessinee dans son
    // repere (u vers la droite, v vers le bas, de 0 a 25 cm), la ligne entrant au milieu du bord gauche, puis tournee de
    // rot quarts de tour dans le sens des aiguilles d'une montre. Les pentes montent vers u = 25 (fleche de la legende).
    // Hauteurs ESTIMEES (la fiche du pack ne les donne pas) : etage 1 a 6 cm, etage 2 a 12 cm, pentes d'une dalle
    // (6 cm de denivele, environ 13°), bascule pivotant a 3 cm du sol. A corriger ici apres mesure du vrai pack.
    const DALLE = 25, COLONNES = LARGEUR / DALLE, RANGEES = HAUTEUR / DALLE, PIVOT_BASCULE = 3;
    // Relief en gris bien distincts du fond (visible en 3D) mais tres loin du noir : les capteurs ne le prennent jamais
    // pour la ligne (gris de l'etage 2 ≈ 68 sur 100, seuil 50). Memes teintes que l'editeur Maqueen (dec. 2026).
    const GRIS = { pente: '#d5dae0', etage1: '#c3c9d1', etage2: '#adb4be', bascule: '#cfd5dc' };
    const JOINT = '#d6cfc0', SOCLE = '#ddd6c8';
    const trait = (c, ...pts) => { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) c.lineTo(x, y); c.stroke(); };
    const droite = c => trait(c, [0, 12.5], [25, 12.5]);
    const virage = c => { c.beginPath(); c.arc(0, 25, 12.5, -Math.PI / 2, 0); c.stroke(); };
    const brancheT = c => { droite(c); trait(c, [12.5, 12.5], [12.5, 25]); };
    const brancheX = c => { droite(c); trait(c, [12.5, 0], [12.5, 25]); };
    const vert = (c, x, y) => { c.fillStyle = '#2f9e44'; c.fillRect(x, y, 3, 3); };
    const legende = (c, t) => { c.fillStyle = '#7c848e'; c.font = '3px "Segoe UI", Arial, sans-serif'; c.textAlign = 'center'; c.fillText(t, 12.5, 5); };
    const DALLES = {
        droite: { nom: 'Ligne droite', dessin: droite },
        virage: { nom: 'Virage courbe', dessin: virage },
        virage_angle: { nom: 'Virage en angle', dessin: c => trait(c, [0, 12.5], [12.5, 12.5], [12.5, 25]) },
        double_virage: { nom: 'Double virage court', dessin: c => { c.beginPath(); c.moveTo(0, 12.5); c.bezierCurveTo(8, 12.5, 6, 20, 12.5, 20); c.bezierCurveTo(19, 20, 17, 12.5, 25, 12.5); c.stroke(); } },
        zigzag: { nom: 'Zigzag en angle', dessin: c => trait(c, [0, 12.5], [5, 6], [10, 19], [15, 6], [20, 19], [25, 12.5]) },
        zigzag_courbe: { nom: 'Zigzag courbe', dessin: c => { c.beginPath(); c.moveTo(0, 12.5); c.bezierCurveTo(4, 4, 8, 4, 12.5, 12.5); c.bezierCurveTo(17, 21, 21, 21, 25, 12.5); c.stroke(); } },
        discontinue: { nom: 'Ligne discontinue', dessin: c => { trait(c, [0, 12.5], [6, 12.5]); trait(c, [10, 12.5], [15, 12.5]); trait(c, [19, 12.5], [25, 12.5]); } },
        t: { nom: 'Croisement en T', dessin: brancheT },
        t_vert: { nom: 'Croisement en T, tourner (marque verte)', dessin: c => { brancheT(c); vert(c, 5, 15); } },
        t_demitour: { nom: 'Croisement en T, demi-tour (deux marques)', dessin: c => { brancheT(c); vert(c, 5, 15); vert(c, 5, 7); } },
        x: { nom: 'Croisement en X', dessin: brancheX },
        x_vert: { nom: 'Croisement en X, tourner (marque verte)', dessin: c => { brancheX(c); vert(c, 5, 15); } },
        arrivee: { nom: 'Arrivée (ligne rouge)', dessin: c => { droite(c); c.save(); c.strokeStyle = '#e03131'; c.lineWidth = 2; trait(c, [12.5, 3.5], [12.5, 21.5]); c.restore(); } },
        pente1: { nom: 'Pente étage 1 (monte vers la flèche)', fond: GRIS.pente, h: u => 6 * u / 25, dessin: c => { legende(c, 'pente 1 ▸'); droite(c); } },
        pente2: { nom: 'Pente étage 2 (monte vers la flèche)', fond: GRIS.pente, h: u => 6 + 6 * u / 25, dessin: c => { legende(c, 'pente 2 ▸'); droite(c); } },
        etage1: { nom: 'Étage 1, ligne droite', fond: GRIS.etage1, h: () => 6, dessin: c => { legende(c, 'étage 1'); droite(c); } },
        etage1_virage: { nom: 'Étage 1, virage', fond: GRIS.etage1, h: () => 6, dessin: c => { legende(c, 'étage 1'); virage(c); } },
        // Pont : tablier a 12 cm, evide dessous ; au sol, une ligne le croise a angle droit (passage inferieur).
        etage2: { nom: 'Étage 2, ligne droite (pont, passage dessous)', fond: GRIS.etage2, pont: true, h: () => 12,
                  sol: c => trait(c, [12.5, 0], [12.5, 25]), dessin: c => { legende(c, 'étage 2 · pont'); droite(c); } },
        etage2_virage: { nom: 'Étage 2, virage', fond: GRIS.etage2, h: () => 12, dessin: c => { legende(c, 'étage 2'); virage(c); } },
        bascule: { nom: 'Bascule', fond: GRIS.bascule, bascule: true, dessin: c => {
            legende(c, 'bascule'); droite(c);
            c.save(); c.strokeStyle = '#8a929c'; c.lineWidth = 0.4; c.setLineDash([1.5, 1.5]); trait(c, [12.5, 0], [12.5, 25]); c.restore();
        } },
    };
    /** Une dalle dans son repere de 25 x 25 cm, tournee de cell.rot quarts de tour. */
    // Pont (d.pont) selon modeSol : « dessous » = seulement la ligne au sol ; « dessus » = tablier opaque ;
    // « affichage » = ligne au sol, puis tablier en transparence avec sa ligne.
    function dessinerDalle(c, cell) {
        const d = DALLES[cell.type];
        if (!d) return;
        c.save();
        c.translate(12.5, 12.5); c.rotate((cell.rot || 0) * Math.PI / 2); c.translate(-12.5, -12.5);
        c.strokeStyle = '#111'; c.lineWidth = LARGEUR_LIGNE; c.lineJoin = 'round'; c.lineCap = 'butt';
        if (d.pont && modeSol !== 'dessus') d.sol(c);
        if (d.pont && modeSol === 'dessous') { c.restore(); return; }
        if (d.fond) {
            c.globalAlpha = d.pont && modeSol === 'affichage' ? 0.6 : 1;
            c.fillStyle = d.fond; c.fillRect(0, 0, DALLE, DALLE);
            c.globalAlpha = 1;
        }
        c.strokeStyle = '#111'; c.lineWidth = LARGEUR_LIGNE;
        d.dessin(c);
        c.restore();
    }
    // ---------- Joints en puzzle (maquette C, dec. 2026, repris de l'editeur Maqueen) ----------
    // Comme le vrai pack : deux tenons par bord de dalle, a 5,5 cm et 19,5 cm du coin, donc toujours a cote de la ligne
    // (qui entre au milieu du bord, 12,5 cm). Sens alterne d'un tenon a l'autre. Sur le pourtour, les tenons sont des
    // encoches remplies de la couleur de la table (SOCLE).
    const TENONS = [5.5, 19.5], R_TENON = 1.6;
    /** Ajoute au chemin courant un tenon centre en (x, y) sur un bord dirige selon (ux, uy), saillant du cote s (+1/-1). */
    function tenon(c, x, y, ux, uy, s) {
        const nx = -uy * s, ny = ux * s, r = R_TENON;
        const P = (a, b) => [x + ux * a + nx * b, y + uy * a + ny * b];
        c.lineTo(...P(-r, 0));
        c.bezierCurveTo(...P(-r * 0.3, r * 0.3), ...P(-r * 1.5, r * 1.9), ...P(0, r * 1.9));
        c.bezierCurveTo(...P(r * 1.5, r * 1.9), ...P(r * 0.3, r * 0.3), ...P(r, 0));
    }
    /** Bord droit de (x0, y0) sur une longueur L, avec ses tenons ; sens(i) donne le cote de chaque tenon. */
    function bordPuzzle(c, x0, y0, ux, uy, L, sens) {
        c.moveTo(x0, y0);
        let i = 0;
        for (let a = 0; a < L; a += DALLE) for (const f of TENONS) { tenon(c, x0 + ux * (a + f), y0 + uy * (a + f), ux, uy, sens(i)); i++; }
        c.lineTo(x0 + ux * L, y0 + uy * L);
    }
    function jointsPuzzle(c) {
        c.save();
        // « darken » : le joint fonce le fond et les rampes mais laisse la ligne noire intacte (lecture des capteurs).
        c.globalCompositeOperation = 'darken';
        c.strokeStyle = JOINT; c.lineWidth = 0.35; c.lineJoin = 'round'; c.setLineDash([]);
        let k = 0;
        for (let x = DALLE; x < LARGEUR; x += DALLE, k++) { c.beginPath(); bordPuzzle(c, x, 0, 0, 1, HAUTEUR, i => ((i + k) % 2 ? 1 : -1)); c.stroke(); }
        for (let y = DALLE; y < HAUTEUR; y += DALLE, k++) { c.beginPath(); bordPuzzle(c, 0, y, 1, 0, LARGEUR, i => ((i + k) % 2 ? 1 : -1)); c.stroke(); }
        // Pourtour : encoches tournees vers l'interieur, remplies de la couleur de la table.
        c.fillStyle = SOCLE;
        const pourtour = [[0, 0, 1, 0, LARGEUR], [LARGEUR, 0, 0, 1, HAUTEUR], [LARGEUR, HAUTEUR, -1, 0, LARGEUR], [0, HAUTEUR, 0, -1, HAUTEUR]];
        for (const [x0, y0, ux, uy, L] of pourtour) {
            for (let a = 0; a < L; a += DALLE) for (const f of TENONS) {
                const x = x0 + ux * (a + f), y = y0 + uy * (a + f);
                c.beginPath(); c.moveTo(x - ux * R_TENON, y - uy * R_TENON); tenon(c, x, y, ux, uy, 1); c.closePath(); c.fill(); c.stroke();
            }
        }
        c.restore();
    }
    function dessinerGrille(c, grille) {
        grille.forEach((rangee, r) => rangee.forEach((cell, col) => {
            if (!cell) return;
            c.save(); c.translate(col * DALLE, r * DALLE); dessinerDalle(c, cell); c.restore();
        }));
        jointsPuzzle(c);
    }
    const grilleVide = () => Array.from({ length: RANGEES }, () => Array(COLONNES).fill(null));
    const copieGrille = g => g.map(rangee => rangee.map(cell => (cell ? { type: cell.type, rot: cell.rot || 0 } : null)));
    // Piste du concours : boucle avec zigzag, bascule, ligne discontinue, T avec marque verte (branche a droite), montee a
    // l'etage 1 (virage) puis a l'etage 2, descente, croisement en X et arrivee rouge.
    const GRILLE_CONCOURS = (() => {
        const g = grilleVide(), p = (c, r, type, rot = 0) => { g[r][c] = { type, rot }; };
        p(1, 1, 'virage', 3); p(2, 1, 'pente1'); p(3, 1, 'pente2'); p(4, 1, 'etage2'); p(5, 1, 'pente2', 2); p(6, 1, 'etage1_virage');
        p(1, 2, 'x'); p(6, 2, 'pente1', 3);
        p(1, 3, 'arrivee', 1); p(6, 3, 't_vert', 3); p(7, 3, 'droite');
        p(1, 4, 'virage', 2); p(2, 4, 'droite'); p(3, 4, 'zigzag'); p(4, 4, 'bascule'); p(5, 4, 'discontinue'); p(6, 4, 'virage', 1);
        return g;
    })();
    // « Ma piste » : modifiable avec l'editeur, gardee dans ce navigateur et enregistree avec le programme (.py).
    const CLE_PERSO = 'mbot2_piste_perso';
    const perso = { grille: grilleVide(), depart: [37.5, 112.5, 0] };
    function grilleValide(g) {
        return Array.isArray(g) && g.length === RANGEES && g.every(r => Array.isArray(r) && r.length === COLONNES &&
            r.every(cell => cell === null || (cell && DALLES[cell.type] && [0, 1, 2, 3].includes(cell.rot || 0))));
    }
    try {
        const m = JSON.parse(localStorage.getItem(CLE_PERSO));
        if (m && grilleValide(m.grille)) { perso.grille = copieGrille(m.grille); if (Array.isArray(m.depart) && m.depart.length === 3) perso.depart = m.depart.map(Number); }
    } catch (e) { /* rien de memorise */ }
    function sauverPerso() { try { localStorage.setItem(CLE_PERSO, JSON.stringify(perso)); } catch (e) { /* navigation privee */ } }

    // ---------- Relief des dalles ----------
    const relief = { tombe: false, z: 0, tangage: 0 };
    let basculesEtat = {};   // « colonne,rangee » -> +1 (cote u = 0 en bas) ... -1 (cote u = 25 en bas)
    /** Dalle sous le point (x, y) et coordonnees du point dans le repere de la dalle, ou null. */
    function lieu(x, y) {
        const p = PISTES[piste];
        if (!p || !p.grille) return null;
        const c = Math.floor(x / DALLE), r = Math.floor(y / DALLE);
        if (c < 0 || r < 0 || c >= COLONNES || r >= RANGEES) return null;
        const cell = p.grille()[r][c];
        if (!cell) return null;
        const th = (cell.rot || 0) * Math.PI / 2, dx = x - c * DALLE - 12.5, dy = y - r * DALLE - 12.5;
        return { c, r, cell, d: DALLES[cell.type], u: 12.5 + dx * Math.cos(th) + dy * Math.sin(th), v: 12.5 - dx * Math.sin(th) + dy * Math.cos(th) };
    }
    /** Hauteur du sol fixe, sans les bascules ni le tablier des ponts (sol de la vue 3D), en cm. */
    function hauteurFixe(x, y) {
        const l = lieu(x, y);
        return l && l.d && l.d.h && !l.d.pont ? l.d.h(l.u, l.v) : 0;
    }
    /** Hauteur sous le robot, bascules et ponts compris, en cm. Sur un pont, le robot reste a son niveau :
     *  sur le tablier s'il y arrive d'en haut (zRef au-dessus de 6 cm), au sol dessous sinon. */
    function hauteur(x, y, zRef = relief.z) {
        const l = lieu(x, y);
        if (l && l.d && l.d.pont) return zRef > 6 ? l.d.h(l.u, l.v) : 0;
        if (l && l.d && l.d.bascule) {
            const t = basculesEtat[l.c + ',' + l.r] ?? 1;
            return PIVOT_BASCULE + t * PIVOT_BASCULE * (l.u - 12.5) / 12.5;
        }
        return hauteurFixe(x, y);
    }
    /** Bascule : elle penche du cote ou se trouve le centre du robot (environ 0,4 s pour basculer). */
    // Une fois le robot passe, elle revient a sa position de depart (cote d'entree u = 0 en bas) en environ 1 s.
    function majBascule(dt) {
        const l = lieu(robot.x, robot.y);
        const ici = l && l.d && l.d.bascule ? l.c + ',' + l.r : null;
        for (const cle of Object.keys(basculesEtat)) {
            if (cle === ici) continue;
            const t = basculesEtat[cle] + Math.min(dt * 2, 1 - basculesEtat[cle]);
            if (t >= 1) delete basculesEtat[cle]; else basculesEtat[cle] = t;
        }
        if (!ici) return;
        const t = basculesEtat[ici] ?? 1, cible = l.u > 12.5 ? -1 : 1;
        basculesEtat[ici] = t + Math.max(-dt * 5, Math.min(dt * 5, cible - t));
    }
    /** Bascules de la piste, pour la vue 3D. */
    function listeBascules() {
        const p = PISTES[piste], liste = [];
        if (p && p.grille) p.grille().forEach((rangee, r) => rangee.forEach((cell, c) => {
            if (cell && DALLES[cell.type] && DALLES[cell.type].bascule) liste.push({ c, r, rot: cell.rot || 0, t: basculesEtat[c + ',' + r] ?? 1 });
        }));
        return liste;
    }

    let bloque = false;
    function avancer(dt) {
        const k = 1 - Math.exp(-dt / TAU_MOTEUR);
        robot.rpmG += (robot.cibleG - robot.rpmG) * k;
        robot.rpmD += (robot.cibleD - robot.rpmD) * k;
        const ancien = { x: robot.x, y: robot.y, a: robot.a };
        const vG = robot.rpmG / 60 * Math.PI * ROUE_D, vD = robot.rpmD / 60 * Math.PI * ROUE_D;   // cm/s
        robot.a += (vG - vD) / ENTRAXE * dt;   // repere ecran (y vers le bas) : roue gauche plus rapide = virage a droite
        // En pente, les moteurs regules perdent un peu de vitesse en montee et en gagnent en descente.
        const facteurPente = Math.max(0.5, Math.min(1.5, 1 - 0.3 * Math.sin(relief.tangage)));
        robot.x += Math.cos(robot.a) * (vG + vD) / 2 * dt * facteurPente;
        robot.y += Math.sin(robot.a) * (vG + vD) / 2 * dt * facteurPente;
        bloque = collision();
        const zNouveau = hauteur(robot.x, robot.y);
        if (!bloque && zNouveau - relief.z > 3) bloque = true;   // bord d'un etage pris de cote : infranchissable
        if (bloque) Object.assign(robot, ancien);   // contre un mur : le robot reste en place, ses roues patinent
        else {
            if (relief.z - zNouveau > 3 && !relief.tombe) {   // sortie par le bord d'un etage : chute
                relief.tombe = true;
                relief.tangage = 0;
                Object.assign(robot, { cibleG: 0, cibleD: 0, rpmG: 0, rpmD: 0 });
                console_('Le robot est tombé de l\'étage (chute de ' + Math.round(relief.z - zNouveau) + ' cm). « Replacer » le remet au départ.', 'err');
            }
            relief.z = zNouveau;
        }
        majBascule(dt);
        if (!relief.tombe) {   // tangage : difference de hauteur entre l'avant et l'arriere du robot
            const [xa, ya] = avant(6, 0), [xr, yr] = avant(-6, 0);
            relief.tangage = Math.atan2(hauteur(xa, ya) - hauteur(xr, yr), 12);
            relief.z = hauteur(robot.x, robot.y);
        }
        const dG = robot.rpmG / 60 * 360 * dt, dD = robot.rpmD / 60 * 360 * dt;
        robot.angleG += dG;
        robot.angleD += dD;
        // « avancer de … cm » / « tourner de … ° » : arret exact quand les encodeurs ont parcouru l'angle de roue voulu,
        // verifie a chaque petit pas de calcul (le resultat ne depend pas de la fluidite de l'affichage).
        if (robot.but) {
            robot.but.fait += (Math.abs(dG) + Math.abs(dD)) / 2;
            if (robot.but.fait >= robot.but.cible) {
                Object.assign(robot, { cibleG: 0, cibleD: 0, rpmG: 0, rpmD: 0 });
                const fin = robot.but.fin; robot.but = null; fin();
            }
        }
    }
    /** Mouvement mesure par les encodeurs : resolu quand les roues ont tourne de « degresRoue » (moyenne des deux). */
    function mouvementMesure(g, d, degresRoue) {
        if (robot.but) robot.but.fin();
        return new Promise(fin => {
            if (degresRoue <= 0) { fin(); return; }
            robot.but = { fait: 0, cible: degresRoue, fin };
            robot.cibleG = g; robot.cibleD = d;
        });
    }

    // ---------- Dessin ----------
    let voirCapteurs = true;
    const ledsRobot = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
    // Robot : photo du vrai mBot2 vu de dessus (images/mbot2_dessus.png, fond transparent, robot tourne vers la gauche).
    // Echelle tiree des roues : 135 px sur la photo pour 6,5 cm ; axe des roues en x = 237 px, milieu en y = 149 px.
    // Sur une photo, les LED ne changent pas de couleur : les LED allumees sont superposees, avec leur halo.
    const PHOTO = { pxParCm: 135 / ROUE_D, axeX: 237, axeY: 149 };
    const photo = new Image();
    photo.src = 'images/mbot2_dessus.png';
    function dessinerRobotPhoto() {
        const s = PHOTO.pxParCm;
        ctx.save();
        ctx.rotate(Math.PI);   // repere de la photo : x vers l'arriere, y vers la gauche du robot
        ctx.drawImage(photo, -PHOTO.axeX / s, -PHOTO.axeY / s, photo.naturalWidth / s, photo.naturalHeight / s);
        ctx.restore();
        ledsRobot.forEach(([r, g, b], i) => {   // 5 LED du CyberPi, de la gauche (LED 1) vers la droite du robot
            if (!(r || g || b)) return;
            const f = -4.5, l = -2.4 + i * 1.2, c = r + ',' + g + ',' + b;   // bord du CyberPi, a cote de l'ecran (x ≈ 330 px)
            const halo = ctx.createRadialGradient(f, l, 0, f, l, 1.1);
            halo.addColorStop(0, 'rgba(' + c + ',0.95)'); halo.addColorStop(1, 'rgba(' + c + ',0)');
            ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(f, l, 1.1, 0, 2 * Math.PI); ctx.fill();
            ctx.fillStyle = 'rgb(' + c + ')'; ctx.beginPath(); ctx.arc(f, l, 0.4, 0, 2 * Math.PI); ctx.fill();
        });
        if (bloque) { ctx.strokeStyle = '#e03131'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.roundRect(CORPS.arriere, -5.5, CORPS.avant - CORPS.arriere, 11, 0.9); ctx.stroke(); }
    }
    /** Dessin de secours (photo pas encore chargee ou introuvable). */
    function dessinerRobotVectoriel() {
        // Repere : f vers l'avant, l vers la droite, en cm. Plaque bleue percee, roues noires en arriere du centre,
        // ultrasons a l'avant, carte d'extension au milieu, batterie grise, CyberPi a l'arriere (ecran et 5 LED).
        const rect = (f0, f1, l0, l1, couleur, rayon) => {
            ctx.fillStyle = couleur; ctx.beginPath(); ctx.roundRect(f0, l0, f1 - f0, l1 - l0, rayon || 0); ctx.fill();
        };
        // roues (pneus a crampons) : de part et d'autre de la plaque
        for (const cote of [-1, 1]) {
            const l0 = cote < 0 ? -CORPS.demiLargeur : CORPS.demiLargeur - 1.7;
            rect(-ROUE_D / 2, ROUE_D / 2, l0, l0 + 1.7, '#141414', 0.6);
            ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 0.18;
            for (let f = -ROUE_D / 2 + 0.6; f < ROUE_D / 2; f += 0.75) { ctx.beginPath(); ctx.moveTo(f, l0 + 0.2); ctx.lineTo(f, l0 + 1.5); ctx.stroke(); }
        }
        // plaque du chassis (bleu clair anodise), trous de fixation
        rect(CORPS.arriere, CORPS.avant - 0.8, -4.8, 4.8, '#2ea7dc', 0.9);
        ctx.fillStyle = '#1b6e94';
        for (let f = CORPS.arriere + 0.8; f < CORPS.avant - 1.2; f += 1.6) for (const l of [-4.2, 4.2]) { ctx.beginPath(); ctx.arc(f, l, 0.22, 0, 2 * Math.PI); ctx.fill(); }
        if (bloque) { ctx.strokeStyle = '#e03131'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.roundRect(CORPS.arriere, -4.8, CORPS.avant - 0.8 - CORPS.arriere, 9.6, 0.9); ctx.stroke(); }
        // carte d'extension mBot2 (circuit sombre, connecteurs blancs, composants)
        rect(2.2, 9.2, -3.9, 3.9, '#2b3035', 0.3);
        ctx.fillStyle = '#e9ecef';
        for (let f = 2.8; f < 8.8; f += 1.2) { ctx.fillRect(f, -3.7, 0.8, 0.6); ctx.fillRect(f, 3.1, 0.8, 0.6); }
        ctx.fillStyle = '#495057';
        for (const [f, l] of [[4.2, -1.2], [4.2, 1.2], [6.4, -1.2], [6.4, 1.2]]) { ctx.beginPath(); ctx.arc(f, l, 0.75, 0, 2 * Math.PI); ctx.fill(); }
        // batterie (cylindre gris)
        rect(-1.8, 2.0, -3.6, 3.6, '#a5abb1', 0.6);
        rect(-1.8, 2.0, -0.6, 0.6, '#c3c8cd');
        // CyberPi : boitier sombre, ecran, 5 LED (1 a gauche, 5 a droite)
        rect(CORPS.arriere + 0.4, -2.0, -3.9, 3.9, '#2d3136', 0.6);
        rect(-5.9, -3.0, -1.6, 1.6, '#16213a', 0.2);
        ledsRobot.forEach(([r, g, b], i) => {
            ctx.fillStyle = (r || g || b) ? 'rgb(' + r + ',' + g + ',' + b + ')' : '#5c636a';
            ctx.beginPath(); ctx.arc(-2.5, -2.6 + i * 1.3, 0.4, 0, 2 * Math.PI); ctx.fill();
        });
        // capteur a ultrasons a l'avant : module sombre et ses deux transducteurs
        rect(CORPS.avant - 1.6, CORPS.avant - 0.2, -4.1, 4.1, '#22262a', 0.3);
        for (const l of [-2.2, 2.2]) rect(CORPS.avant - 0.9, CORPS.avant + 0.5, l - 1.25, l + 1.25, '#c9ced4', 0.4);
    }
    function dessiner() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(fond, 0, 0);
        ctx.setTransform(ECH, 0, 0, ECH, 0, 0);
        ctx.strokeStyle = '#495057'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, LARGEUR - 1, HAUTEUR - 1);
        if (edition.actif) dessinerEdition();
        for (const o of obstacles) {
            ctx.fillStyle = '#b07a46'; ctx.fillRect(o.x, o.y, o.w, o.h);
            ctx.strokeStyle = '#7a4f26'; ctx.lineWidth = 0.6; ctx.strokeRect(o.x, o.y, o.w, o.h);
            ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + o.w, o.y + o.h); ctx.moveTo(o.x + o.w, o.y); ctx.lineTo(o.x, o.y + o.h); ctx.stroke();
        }
        if (voirCapteurs) {
            const [x, y] = avant(ULTRASONS_F, 0), d = mesureUltrasons();
            ctx.strokeStyle = 'rgba(28, 126, 214, 0.75)'; ctx.lineWidth = 0.5; ctx.setLineDash([2, 1.5]);
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(robot.a) * d, y + Math.sin(robot.a) * d); ctx.stroke();
            ctx.setLineDash([]);
        }
        ctx.save();
        ctx.translate(robot.x, robot.y); ctx.rotate(robot.a);
        ctx.save();
        ctx.scale(ECHELLE_ROBOT, ECHELLE_ROBOT);   // echelle visuelle seulement : les capteurs restent a leur vraie place
        if (photo.complete && photo.naturalWidth) dessinerRobotPhoto(); else dessinerRobotVectoriel();
        ctx.restore();
        // capteurs de ligne
        for (const [nom, l] of Object.entries(QUAD_L)) {
            ctx.fillStyle = voirCapteurs && voitLigne(nom) ? '#40c057' : '#adb5bd';
            ctx.beginPath(); ctx.arc(QUAD_F, l, 0.55, 0, 2 * Math.PI); ctx.fill();
        }
        ctx.restore();
        // Robot au sol sous un pont : le tablier passe par-dessus lui, redessine en transparence.
        if (avecPont && relief.z < 6) {
            const D = DALLE * ECH;
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.globalAlpha = 0.55;
            PISTES[piste].grille().forEach((rangee, r) => rangee.forEach((cell, c) => {
                if (cell && DALLES[cell.type] && DALLES[cell.type].pont) ctx.drawImage(fondDessus, c * D, r * D, D, D, c * D, r * D, D, D);
            }));
            ctx.restore();
        }
    }
    function majMesures() {
        $('m-distance').textContent = mesureUltrasons().toLocaleString('fr-FR') + ' cm';
        $('m-ligne').textContent = ['L2', 'L1', 'R1', 'R2'].map(c => voitLigne(c) ? '●' : '○').join(' ');
        $('m-gauche').textContent = Math.round(robot.rpmG) + ' tr/min';
        $('m-droite').textContent = Math.round(robot.rpmD) + ' tr/min';
    }

    // ---------- Ecran du CyberPi (128 × 128) ----------
    const ecranCtx = $('cyberpi-ecran').getContext('2d');
    const ecran = {
        lignes: [{ texte: '', couleur: '#ffffff' }], etiquettes: {}, couleur: '#ffffff',
        reinitialiser() { this.lignes = [{ texte: '', couleur: '#ffffff' }]; this.etiquettes = {}; this.couleur = '#ffffff'; this.dessiner(); },
        ecrire(t) {
            for (const morceau of String(t).split('\n').entries()) {
                if (morceau[0] > 0) this.lignes.push({ texte: '', couleur: this.couleur });
                const ligne = this.lignes[this.lignes.length - 1];
                ligne.couleur = this.couleur;
                for (const car of morceau[1]) {   // retour a la ligne automatique en bout d'ecran
                    ecranCtx.font = '14px "Segoe UI", Arial, sans-serif';
                    const courante = this.lignes[this.lignes.length - 1];
                    if (ecranCtx.measureText(courante.texte + car).width > 124) this.lignes.push({ texte: car, couleur: this.couleur });
                    else courante.texte += car;
                }
            }
            this.lignes = this.lignes.slice(-8);
            this.dessiner();
        },
        ligne(t) { this.ecrire(t); this.lignes.push({ texte: '', couleur: this.couleur }); this.lignes = this.lignes.slice(-8); this.dessiner(); },
        label(t, taille, pos) { this.etiquettes[pos] = { texte: String(t), taille, couleur: this.couleur }; this.dessiner(); },
        pinceau(c) { this.couleur = c; },
        effacer() { this.lignes = [{ texte: '', couleur: this.couleur }]; this.etiquettes = {}; this.dessiner(); },
        dessiner() {
            const c = ecranCtx;
            c.fillStyle = '#000'; c.fillRect(0, 0, 128, 128);
            c.textBaseline = 'top'; c.textAlign = 'left';
            c.font = '14px "Segoe UI", Arial, sans-serif';
            this.lignes.forEach((l, i) => { c.fillStyle = l.couleur; c.fillText(l.texte, 2, 2 + i * 16); });
            for (const [pos, e] of Object.entries(this.etiquettes)) {
                c.font = Math.round(e.taille * 0.85) + 'px "Segoe UI", Arial, sans-serif';
                c.fillStyle = e.couleur;
                const [h, v] = { center: ['c', 'm'], top_left: ['g', 'h'], top_mid: ['c', 'h'], top_right: ['d', 'h'], mid_left: ['g', 'm'],
                                 mid_right: ['d', 'm'], bottom_left: ['g', 'b'], bottom_mid: ['c', 'b'], bottom_right: ['d', 'b'] }[pos] || ['c', 'm'];
                c.textAlign = { g: 'left', c: 'center', d: 'right' }[h];
                c.textBaseline = { h: 'top', m: 'middle', b: 'bottom' }[v];
                c.fillText(e.texte, { g: 3, c: 64, d: 125 }[h], { h: 3, m: 64, b: 125 }[v]);
            }
        },
    };
    ecran.dessiner();

    // ---------- LED du CyberPi ----------
    let luminositeLed = 100;
    const ledsDom = Array.from(document.querySelectorAll('#cyberpi-leds .cp-led'));
    function majLeds() {
        ledsDom.forEach((el, i) => {
            const [r, g, b] = ledsRobot[i].map(c => Math.round(c * luminositeLed / 100));
            const allumee = r || g || b;
            el.style.background = allumee ? 'rgb(' + r + ',' + g + ',' + b + ')' : '';
            el.style.boxShadow = allumee ? '0 0 10px 3px rgba(' + r + ',' + g + ',' + b + ',0.8)' : '';
        });
    }
    function poserLed(id, r, g, b) {
        const c = [r, g, b].map(x => Math.max(0, Math.min(255, Math.round(Number(x) || 0))));
        if (id === 'all') ledsRobot.forEach((_, i) => { ledsRobot[i] = c.slice(); });
        else { const i = Number(id) - 1; if (i >= 0 && i < 5) ledsRobot[i] = c; }
        majLeds();
    }

    // ---------- Son (Web Audio) ----------
    let audio = null, volume = 50, oscillateur = null;
    function jouerFrequence(f, duree) {
        try {
            audio = audio || new (window.AudioContext || window.webkitAudioContext)();
            arreterSon();
            const o = audio.createOscillator(), g = audio.createGain();
            o.type = 'square'; o.frequency.value = Math.max(20, Math.min(5000, f));
            g.gain.value = 0.15 * volume / 100;
            o.connect(g).connect(audio.destination);
            o.start(); o.stop(audio.currentTime + duree);
            oscillateur = o;
        } catch (e) { /* pas de son disponible : la simulation continue */ }
        $('v-son').textContent = 'Son : ' + Math.round(f) + ' Hz';
    }
    function arreterSon() { if (oscillateur) { try { oscillateur.stop(); } catch (e) { /* deja arrete */ } oscillateur = null; } $('v-son').textContent = 'Son : —'; }
    // Evocation des sons enregistres du CyberPi (les vrais sont des enregistrements) ; inconnu : simple « ding ».
    const MELODIES = { hello: [[72, 0.12], [76, 0.12], [79, 0.2]], yeah: [[67, 0.1], [79, 0.3]], wow: [[64, 0.15], [71, 0.15], [76, 0.3]],
                       laugh: [[76, 0.08], [74, 0.08], [76, 0.08], [74, 0.08], [76, 0.08]], right: [[76, 0.1], [84, 0.25]], wrong: [[52, 0.15], [48, 0.35]],
                       'level-up': [[72, 0.1], [76, 0.1], [79, 0.1], [84, 0.35]], score: [[84, 0.08], [88, 0.2]], laser: [[96, 0.05], [90, 0.05], [84, 0.05], [78, 0.1]],
                       beeps: [[81, 0.08], [0, 0.06], [81, 0.08], [0, 0.06], [81, 0.08]], ding: [[88, 0.3]] };
    const freqMidi = m => 440 * Math.pow(2, (m - 69) / 12);

    // ---------- Capteurs du CyberPi (curseurs) et boutons ----------
    const curseurs = { lumiere: 'r-lumiere', bruit: 'r-bruit', batterie: 'r-batterie' };
    for (const [cle, id] of Object.entries(curseurs)) {
        const maj = () => { $('v-' + cle).textContent = $(id).value + ' %'; };
        $(id).addEventListener('input', maj); maj();
    }
    let secousse = 0;
    $('btn-secouer').addEventListener('click', () => { secousse = performance.now(); });
    const enfonces = new Set();
    document.querySelectorAll('[data-bouton]').forEach(el => {
        const nom = el.dataset.bouton;
        const appuyer = (e) => { e.preventDefault(); enfonces.add(nom); el.classList.add('appuye'); if (execution) execution.declencher('bouton', nom); };
        const relacher = () => { enfonces.delete(nom); el.classList.remove('appuye'); };
        el.addEventListener('pointerdown', appuyer);
        el.addEventListener('pointerup', relacher);
        el.addEventListener('pointerleave', relacher);
    });

    // ---------- Execution d'un programme ----------
    const ARRET = { arret: true };
    let execution = null;
    function console_(texte, classe) { if (window.consoleAjouterLigne) window.consoleAjouterLigne(texte, classe); }

    function texte(x) {   // conversion en texte a la maniere de Python (str)
        if (x === true) return 'True';
        if (x === false) return 'False';
        if (x === null || x === undefined) return 'None';
        if (Array.isArray(x)) return '[' + x.map(e => typeof e === 'string' ? "'" + e + "'" : texte(e)).join(', ') + ']';
        if (typeof x === 'number' && !Number.isInteger(x)) return String(Math.round(x * 1e6) / 1e6);
        return String(x);
    }
    function index(liste, ou, at, insertion) {
        const n = liste.length;
        switch (ou) {
            case 'FIRST': return 0;
            case 'LAST': return insertion ? n : n - 1;
            case 'FROM_END': return n - Number(at);
            case 'RANDOM': return Math.floor(Math.random() * (insertion ? n + 1 : n));
            default: return Number(at) - 1;
        }
    }

    function creerExecution(code) {
        const run = { actif: true, gestionnaires: [], enCours: new Set(), attentes: new Set(), debut: horloge.t };
        // Attentes sur l'horloge de simulation (pas sur setTimeout) : voir la boucle d'animation.
        const dormir = (ms) => new Promise(res => {
            const a = { t: horloge.t + Math.max(0, Number(ms) || 0) / 1000 };
            a.fin = () => { run.attentes.delete(a.fin); const i = horloge.attentes.indexOf(a); if (i >= 0) horloge.attentes.splice(i, 1); res(); };
            horloge.attentes.push(a);
            run.attentes.add(a.fin);
        }).then(() => { if (!run.actif) throw ARRET; });
        const verifier = () => { if (!run.actif) throw ARRET; };
        const fixer = (g, d) => {
            if (robot.but) { const fin = robot.but.fin; robot.but = null; fin(); }   // un nouvel ordre interrompt « avancer de … cm »
            robot.cibleG = Math.max(-RPM_MAX, Math.min(RPM_MAX, Number(g) || 0)); robot.cibleD = Math.max(-RPM_MAX, Math.min(RPM_MAX, Number(d) || 0)); };

        // Scène à lutins (extension « Scène », scene.js) : un tour de boucle qui a changé un lutin dure une image (1/30 s,
        // comme Scratch) ; sinon, « avancer de 10 pas » dans « répéter indéfiniment » traverserait la scène en un instant.
        let imageScene = false;
        const scene = window.EB_scene ? window.EB_scene.moteur({
            dormir,
            image: () => { imageScene = true; },
            declencher: (cle) => api.declencher('scene', cle),
            contacts: () => run.gestionnaires.filter(g => g.evenement === 'scene' && g.cle.startsWith('contact_')).map(g => g.cle),
        }) : null;

        const R = {
            sur(evenement, cle, fn) { run.gestionnaires.push({ evenement, cle, fn }); },
            pas: () => { if (imageScene) { imageScene = false; return dormir(1000 / 30); } return dormir(0); },
            scene,
            attendre: (s) => dormir(Number(s) * 1000),
            vrai: (x) => Array.isArray(x) ? x.length > 0 : !!x,
            texte,
            modulo: (a, b) => { a = Number(a); b = Number(b); return ((a % b) + b) % b; },
            hasard: (a, b) => { a = Math.ceil(Number(a)); b = Math.floor(Number(b)); if (a > b) [a, b] = [b, a]; return a + Math.floor(Math.random() * (b - a + 1)); },
            listeLire(liste, mode, ou, at) {
                if (!Array.isArray(liste)) return null;
                const i = index(liste, ou, at, false);
                const valeurLue = liste[i];
                if (mode !== 'GET') liste.splice(i, 1);
                return valeurLue === undefined ? null : valeurLue;
            },
            listeEcrire(liste, mode, ou, at, val) {
                if (!Array.isArray(liste)) return;
                const i = index(liste, ou, at, mode === 'INSERT');
                if (mode === 'INSERT') liste.splice(i, 0, val); else liste[i] = val;
            },
            diffuser(msg) { setTimeout(() => execution === api && api.declencher('message', msg), 0); },

            // --- deplacements ---
            async mbot2(sens, v, t) {
                verifier();
                v = Number(v) || 0;
                const roues = { forward: [v, v], backward: [-v, -v], turn_left: [-v, v], turn_right: [v, -v] }[sens];
                fixer(roues[0], roues[1]);
                if (t !== null && t !== undefined) { await dormir(Number(t) * 1000); fixer(0, 0); }
            },
            // straight(cm) et turn(°) a 50 tr/min (vitesse par defaut de l'API mbot2), mesures par les encodeurs.
            async droit(d) {
                verifier();
                d = Number(d) || 0;
                await mouvementMesure(Math.sign(d) * 50, Math.sign(d) * 50, Math.abs(d) / (Math.PI * ROUE_D) * 360);
                verifier();
            },
            async tourner(a) {
                verifier();
                a = Number(a) || 0;   // pivot sur place : chaque roue parcourt un arc de rayon ENTRAXE / 2
                await mouvementMesure(Math.sign(a) * 50, -Math.sign(a) * 50, Math.abs(a) * ENTRAXE / ROUE_D);
                verifier();
            },
            puissance: (g, d) => { verifier(); fixer(Number(g) * 2, Number(d) * 2); },
            vitesses: (g, d) => { verifier(); fixer(g, d); },
            stop(port) { verifier(); if (port !== 'EM2') robot.cibleG = 0; if (port !== 'EM1') robot.cibleD = 0; },
            vitesseMoteur(port, v) { verifier(); if (port === 'EM1') fixer(v, robot.cibleD); else fixer(robot.cibleG, v); },
            razAngle(port) { if (port !== 'EM2') robot.angleG = 0; if (port !== 'EM1') robot.angleD = 0; },
            angleMoteur: (port) => Math.round(port === 'EM1' ? robot.angleG : robot.angleD),
            vitesseLue: (port) => Math.round(port === 'EM1' ? robot.rpmG : robot.rpmD),

            // --- capteurs mBuild ---
            distance: mesureUltrasons,
            ligne: (c) => c === 'any' ? Object.keys(QUAD_L).some(voitLigne) : voitLigne(c),
            ecartLigne,
            gris,
            couleurSol: (c) => { const [x, y] = avant(QUAD_F, QUAD_L[c] || 0); return nomCouleur(couleurSolEn(x, y)); },

            // --- ecran, LED, son ---
            ecran,
            print: (t) => console_('[simulation] ' + t, 'robot'),
            led: poserLed,
            luminositeLed: (l) => { luminositeLed = Math.max(0, Math.min(100, Number(l) || 0)); majLeds(); },
            async animation(nom) {
                const COUL = { rainbow: null, spoondrift: [0, 120, 255], meteor_blue: [0, 60, 255], meteor_green: [0, 220, 60],
                               flash_red: [255, 0, 0], flash_orange: [255, 120, 0], firefly: [200, 255, 0] }[nom];
                const ARC = [[255, 0, 0], [255, 150, 0], [255, 255, 0], [0, 200, 0], [0, 80, 255]];
                for (let pas = 0; pas < 15; pas++) {
                    for (let i = 0; i < 5; i++) {
                        const c = COUL ? ((i + pas) % 5 === 0 || nom.startsWith('flash') && pas % 2 === 0 ? COUL : [0, 0, 0]) : ARC[(i + pas) % 5];
                        ledsRobot[i] = c.slice();
                    }
                    majLeds();
                    await dormir(100);
                }
                ledsRobot.forEach((_, i) => { ledsRobot[i] = [0, 0, 0]; }); majLeds();
            },
            async note(midi, temps) { verifier(); jouerFrequence(freqMidi(midi), temps); await dormir(temps * 1000); },
            async son(f, t) { verifier(); jouerFrequence(Number(f), Number(t)); await dormir(Number(t) * 1000); },
            async sonEnregistre(nom) {
                for (const [m, d] of MELODIES[nom] || MELODIES.ding) { if (m) jouerFrequence(freqMidi(m), d); else arreterSon(); await dormir(d * 1000); }
            },
            volume: (v) => { volume = Math.max(0, Math.min(100, Number(v) || 0)); },
            arreterSon,

            // --- capteurs du CyberPi ---
            bouton: (nom) => enfonces.has(nom),
            capteur: (cle) => Number($(curseurs[cle]).value),
            inclinaison(axe) {
                if (axe === 'pitch') return Math.round(relief.tangage * 180 / Math.PI);   // nez vers le haut : positif
                if (axe !== 'yaw') return 0;
                let cap = (robot.a - robot.cap0) * 180 / Math.PI;
                cap = ((cap + 180) % 360 + 360) % 360 - 180;
                return Math.round(cap);
            },
            razCap() { robot.cap0 = robot.a; },
            secoue: () => performance.now() - secousse < 500,
            chrono: () => Math.round((horloge.t - run.debut) * 100) / 100,
            razChrono() { run.debut = horloge.t; },
        };

        const api = {
            run,
            demarrer() {
                let preparer;
                try {
                    preparer = new Function('R', 'V', 'FN', '"use strict";\n' + code);
                } catch (e) {
                    console_('Le programme n\'a pas pu être préparé : ' + e.message, 'err');
                    return false;
                }
                try { preparer(R, {}, {}); } catch (e) { console_('Erreur au démarrage : ' + e.message, 'err'); return false; }
                api.declencher('start', '');
                return true;
            },
            declencher(evenement, cle) {
                if (!run.actif) return;
                for (const g of run.gestionnaires) {
                    if (g.evenement !== evenement || (evenement !== 'start' && g.cle !== cle) || run.enCours.has(g)) continue;
                    run.enCours.add(g);   // un evenement deja en cours n'est pas relance (comme sur le CyberPi)
                    g.fn().catch(e => {
                        if (e === ARRET) return;
                        console_('Erreur dans le programme : ' + (e && e.message ? e.message : e), 'err');
                    }).finally(() => run.enCours.delete(g));
                }
            },
            arreter() {
                run.actif = false;
                if (robot.but) { const fin = robot.but.fin; robot.but = null; fin(); }
                for (const fin of Array.from(run.attentes)) fin();
                fixer(0, 0);
                arreterSon();
                if (scene) scene.arreter();
            },
        };
        return api;
    }

    function lancer(code) {
        arreter();
        robot.angleG = 0; robot.angleD = 0; robot.cap0 = robot.a;
        ecran.reinitialiser();
        ledsRobot.forEach((_, i) => { ledsRobot[i] = [0, 0, 0]; }); luminositeLed = 100; majLeds();
        volume = 50;
        if (window.EB_scene) window.EB_scene.reinitialiser();
        if (window.EB_ia) window.EB_ia.reinitialiser();   // blocs IA : aucun resultat d'une simulation precedente   // lutins a leur place de depart, arriere-plan d'origine
        execution = creerExecution(code);
        window.simuEnCours = true;
        if (!execution.demarrer()) arreter();
        else console_('Simulation lancée.', 'info');
    }
    function arreter() {
        if (execution) { execution.arreter(); execution = null; console_('Simulation arrêtée.', 'info'); }
        window.simuEnCours = false;
    }

    // ---------- Boucle d'animation et horloge de simulation ----------
    // Le temps avance par pas de 5 ms (temps reel, une seconde au plus par image). Apres chaque pas, les attentes
    // du programme arrivees a echeance sont reveillees, et le programme s'execute jusqu'a sa prochaine attente avant
    // le pas suivant (une « macro-tache » laisse se terminer tout ce qui a ete reveille). Le programme voit donc ses
    // capteurs toutes les 5 ms, meme si l'affichage ralentit (onglet en arriere-plan, ordinateur charge) :
    // la simulation reste juste, elle va seulement moins vite a l'ecran.
    const canal = new MessageChannel(), suites = [];
    canal.port1.onmessage = () => { const s = suites.shift(); if (s) s(); };
    const macrotache = () => new Promise(r => { suites.push(r); canal.port2.postMessage(0); });
    let precedent = performance.now(), compteurMesures = 0;
    async function boucle(t) {
        let reste = Math.min(1, Math.max(0, (t - precedent) / 1000));
        precedent = t;
        while (reste > 1e-6) {
            const pas = Math.min(0.005, reste);
            avancer(pas);
            horloge.t += pas; reste -= pas;
            const prets = horloge.attentes.filter(a => a.t <= horloge.t + 1e-9);
            for (const a of prets) a.fin();
            if (execution) await macrotache();
        }
        precedent = Math.max(precedent, performance.now() - 50);   // le temps passe a executer le programme n'est pas rattrape
        dessiner();
        if (++compteurMesures % 6 === 0) majMesures();
        requestAnimationFrame(boucle);
    }

    // ---------- Manipulation a la souris ----------
    let prise = null;
    const versCm = (e) => {
        const r = canevas.getBoundingClientRect();
        return [(e.clientX - r.left) / r.width * LARGEUR, (e.clientY - r.top) / r.height * HAUTEUR];
    };
    const obstacleSous = (x, y) => obstacles.slice().reverse().find(o => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h);
    canevas.addEventListener('pointerdown', (e) => {
        const [x, y] = versCm(e);
        if (edition.actif) { if (e.button === 0) poserDalle(x, y); return; }
        if (Math.hypot(x - robot.x, y - robot.y) < 10 * ECHELLE_ROBOT) prise = { cible: robot, dx: robot.x - x, dy: robot.y - y };
        else { const o = obstacleSous(x, y); if (o) prise = { cible: o, dx: o.x - x, dy: o.y - y }; }
        if (prise) { canevas.setPointerCapture(e.pointerId); canevas.classList.add('glisse'); }
    });
    canevas.addEventListener('pointermove', (e) => {
        if (edition.actif) { const [x, y] = versCm(e); edition.survol = [Math.floor(x / DALLE), Math.floor(y / DALLE)]; return; }
        if (!prise) return;
        const [x, y] = versCm(e);
        prise.cible.x = Math.max(0, Math.min(LARGEUR - (prise.cible.w || 0), x + prise.dx));
        prise.cible.y = Math.max(0, Math.min(HAUTEUR - (prise.cible.h || 0), y + prise.dy));
        if (prise.cible === robot) Object.assign(relief, { z: hauteur(robot.x, robot.y), tombe: false });   // pose a la main : a la hauteur du sol
    });
    const lacher = () => { prise = null; canevas.classList.remove('glisse'); };
    canevas.addEventListener('pointerup', lacher);
    canevas.addEventListener('pointercancel', lacher);
    canevas.addEventListener('wheel', (e) => {
        const [x, y] = versCm(e);
        if (Math.hypot(x - robot.x, y - robot.y) > 12 * ECHELLE_ROBOT) return;
        e.preventDefault();
        robot.a += (e.deltaY > 0 ? 15 : -15) * Math.PI / 180;
    }, { passive: false });
    canevas.addEventListener('pointerleave', () => { edition.survol = null; });
    canevas.addEventListener('contextmenu', (e) => {   // edition : clic droit sur une dalle posee = la tourner d'un quart de tour
        if (!edition.actif) return;
        e.preventDefault();
        const [x, y] = versCm(e), c = Math.floor(x / DALLE), r = Math.floor(y / DALLE), cell = perso.grille[r] && perso.grille[r][c];
        if (cell) { cell.rot = ((cell.rot || 0) + 1) % 4; sauverPerso(); dessinerSol(); }
    });
    canevas.addEventListener('dblclick', (e) => {
        if (edition.actif) return;
        const [x, y] = versCm(e), o = obstacleSous(x, y);
        if (o) obstacles.splice(obstacles.indexOf(o), 1);
    });
    $('btn-obstacle').addEventListener('click', () => {
        const o = { x: 90, y: 20, w: 20, h: 20 };
        if (Math.hypot(robot.x - 100, robot.y - 30) < 25) o.y = 105;
        obstacles.push(o);
    });
    $('btn-replacer').addEventListener('click', replacer);

    // ---------- Editeur de piste en dalles (« Ma piste ») ----------
    // « Modifier la piste » : grille sur la vue de dessus et palette des dalles en dessous. Choisir une dalle, cliquer une
    // case pour la poser (elle remplace celle qui s'y trouve) ; « Pivoter » tourne la dalle choisie, clic droit sur une
    // dalle posee la tourne ; « Gomme » retire ; « Départ ici » prend la position actuelle du robot comme depart.
    const edition = { actif: false, type: 'droite', rot: 0, gomme: false, survol: null };
    const palette = $('palette-dalles');
    function vignettes() {
        palette.textContent = '';
        for (const [cle, d] of Object.entries(DALLES)) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'vignette-dalle' + (cle === edition.type && !edition.gomme ? ' choisie' : '');
            b.title = d.nom; b.setAttribute('aria-label', d.nom);
            b.setAttribute('aria-pressed', String(cle === edition.type && !edition.gomme));
            const cv = document.createElement('canvas');
            cv.width = cv.height = 50;
            const c = cv.getContext('2d');
            c.scale(2, 2); c.fillStyle = FOND_PISTE; c.fillRect(0, 0, DALLE, DALLE);
            dessinerDalle(c, { type: cle, rot: edition.rot });
            b.appendChild(cv);
            b.addEventListener('click', () => { edition.type = cle; edition.gomme = false; vignettes(); });
            palette.appendChild(b);
        }
        $('outil-gomme').classList.toggle('choisi', edition.gomme);
        $('outil-gomme').setAttribute('aria-pressed', String(edition.gomme));
    }
    function poserDalle(x, y) {
        const c = Math.floor(x / DALLE), r = Math.floor(y / DALLE);
        if (c < 0 || r < 0 || c >= COLONNES || r >= RANGEES) return;
        perso.grille[r][c] = edition.gomme ? null : { type: edition.type, rot: edition.rot };
        sauverPerso(); dessinerSol();
    }
    function dessinerEdition() {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 85, 1, 0.7)'; ctx.lineWidth = 0.3; ctx.setLineDash([1, 1]);
        for (let x = DALLE; x < LARGEUR; x += DALLE) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HAUTEUR); ctx.stroke(); }
        for (let y = DALLE; y < HAUTEUR; y += DALLE) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(LARGEUR, y); ctx.stroke(); }
        ctx.setLineDash([]);
        if (edition.survol) {
            const [c, r] = edition.survol;
            ctx.translate(c * DALLE, r * DALLE);
            if (edition.gomme) { ctx.fillStyle = 'rgba(224, 49, 49, 0.25)'; ctx.fillRect(0, 0, DALLE, DALLE); }
            else { ctx.globalAlpha = 0.55; ctx.fillStyle = FOND_PISTE; ctx.fillRect(0, 0, DALLE, DALLE); dessinerDalle(ctx, { type: edition.type, rot: edition.rot }); ctx.globalAlpha = 1; }
            ctx.strokeStyle = '#ff5501'; ctx.lineWidth = 0.6; ctx.strokeRect(0, 0, DALLE, DALLE);
        }
        ctx.restore();
    }
    function entrerEdition() {
        if (window.vue3dTest && window.vue3dTest.etat().actif) $('btn-vue3d').click();   // l'edition se fait vue de dessus
        if (piste !== 'perso') {
            if (!perso.grille.some(r => r.some(Boolean))) {   // premiere fois : on part de la piste du concours
                perso.grille = copieGrille(GRILLE_CONCOURS); perso.depart = PISTES.puzzle.depart.slice(); sauverPerso();
            }
            chargerPiste('perso'); choix.value = 'perso';
        }
        edition.actif = true;
        $('editeur-piste').hidden = false; $('btn-editer-piste').hidden = true;
        vignettes();
    }
    function sortirEdition() {
        edition.actif = false; edition.survol = null;
        $('editeur-piste').hidden = true; $('btn-editer-piste').hidden = false;
    }
    $('btn-editer-piste').addEventListener('click', entrerEdition);
    $('outil-terminer').addEventListener('click', sortirEdition);
    $('outil-pivoter').addEventListener('click', () => { edition.rot = (edition.rot + 1) % 4; vignettes(); });
    $('outil-gomme').addEventListener('click', () => { edition.gomme = !edition.gomme; vignettes(); });
    $('outil-depart').addEventListener('click', () => {
        perso.depart = [Math.round(robot.x * 10) / 10, Math.round(robot.y * 10) / 10, Math.round(robot.a * 180 / Math.PI)];
        sauverPerso();
        console_('Départ de « Ma piste » : position actuelle du robot.', 'info');
    });
    $('outil-vide').addEventListener('click', () => {
        if (!confirm('Retirer toutes les dalles de « Ma piste » ?')) return;
        perso.grille = grilleVide(); sauverPerso(); dessinerSol();
    });
    $('outil-concours').addEventListener('click', () => {
        if (!confirm('Remplacer « Ma piste » par la piste du concours ?')) return;
        perso.grille = copieGrille(GRILLE_CONCOURS); perso.depart = PISTES.puzzle.depart.slice(); sauverPerso(); dessinerSol(); replacer();
    });

    // Curseurs « Largeur de la piste » et « Échelle du robot »
    function curseur(id, cle, valeur, format, appliquer) {
        const champ = $(id), affichage = $(id + '-val');
        champ.value = valeur;
        const maj = () => { affichage.textContent = format(Number(champ.value)); };
        champ.addEventListener('input', () => {
            maj(); appliquer(Number(champ.value));
            try { localStorage.setItem(cle, champ.value); } catch (e) { /* navigation privee */ }
        });
        maj();
    }
    curseur('largeur-piste', 'mbot2_largeur_ligne', LARGEUR_LIGNE, v => v.toLocaleString('fr-FR'), v => { LARGEUR_LIGNE = v; dessinerSol(); });
    curseur('echelle-robot', 'mbot2_echelle_robot', ECHELLE_ROBOT, v => '×' + v.toLocaleString('fr-FR'), v => { ECHELLE_ROBOT = v; });
    $('voir-capteurs').addEventListener('change', (e) => { voirCapteurs = e.target.checked; });

    const choix = $('choix-piste');
    for (const [cle, p] of Object.entries(PISTES)) {
        const o = document.createElement('option'); o.value = cle; o.textContent = p.nom; choix.appendChild(o);
    }
    let pisteMemo = 'ovale';
    try { pisteMemo = localStorage.getItem('mbot2_piste') || 'ovale'; } catch (e) { /* navigation privee */ }
    chargerPiste(pisteMemo);
    choix.value = piste;
    choix.addEventListener('change', () => { if (edition.actif && choix.value !== 'perso') sortirEdition(); chargerPiste(choix.value); });
    requestAnimationFrame(boucle);

    window.Simulateur = {
        lancer, arreter, chargerPiste,
        // « Ma piste » enregistree avec le programme (app.js) : null si une autre piste est choisie
        exporterPiste: () => (piste === 'perso' ? { grille: copieGrille(perso.grille), depart: perso.depart.slice() } : null),
        importerPiste(m) {
            if (!m || !grilleValide(m.grille)) return false;
            perso.grille = copieGrille(m.grille);
            if (Array.isArray(m.depart) && m.depart.length === 3) perso.depart = m.depart.map(Number);
            sauverPerso(); chargerPiste('perso'); choix.value = 'perso';
            return true;
        },
        enCours: () => !!execution,
        // Clic sur un lutin ou touche du clavier (scene.js). Simulation arretee : app.js la lance si le programme attend
        // cet evenement (comme un clic sur un lutin dans Scratch).
        // Evenement venu de l'exterieur pendant la simulation (blocs IA : blocs_ia.js)
        declencher(evenement, cle) { if (execution) execution.declencher(evenement, cle); },
        evenementScene(ev) {
            if (execution) { execution.declencher('scene', ev); return; }
            if (typeof window.mbot2EvenementSceneArrete === 'function') window.mbot2EvenementSceneArrete(ev);
        },
        // pour les tests (console du navigateur) : etat du robot et des capteurs
        etat: () => ({ x: robot.x, y: robot.y, angle: robot.a * 180 / Math.PI, rpmG: robot.rpmG, rpmD: robot.rpmD,
                       distance: mesureUltrasons(), ligne: Object.keys(QUAD_L).map(voitLigne), ecart: ecartLigne(), leds: ledsRobot.map(l => l.slice()),
                       // exercices.js : temps de simulation (s) et couleur vue par chaque capteur (L2, L1, R1, R2)
                       t: horloge.t, couleurs: Object.keys(QUAD_L).map(c => { const [x, y] = avant(QUAD_F, QUAD_L[c]); return nomCouleur(couleurSolEn(x, y)); }) }),
        placer: (x, y, a) => { Object.assign(robot, { x, y, a: a * Math.PI / 180 }); Object.assign(relief, { z: hauteur(x, y), tombe: false }); },
        // Pour la vue 3D (vue3d.js) : sol dessine, relief et etat du robot, en cm (x vers la droite, y vers le bas, z vers le haut).
        vue3d: {
            fond, LARGEUR, HAUTEUR, ECH, CORPS, ROUE_D, ENTRAXE, photo, PHOTO,
            version: () => versionSol,
            piste: () => piste,
            bascules: listeBascules,
            fondSol: () => (avecPont ? fondDessous : fond),     // sol vu en 3D : sans les tabliers des ponts
            fondPont: () => (avecPont ? fondDessus : fond),     // dessus des tabliers
            ponts() {
                const p = PISTES[piste], liste = [];
                if (p && p.grille) p.grille().forEach((rangee, r) => rangee.forEach((cell, c) => {
                    if (cell && DALLES[cell.type] && DALLES[cell.type].pont) liste.push({ c, r, rot: cell.rot || 0, h: DALLES[cell.type].h() });
                }));
                return liste;
            },
            PIVOT_BASCULE, DALLE,
            hauteurFixe,
            obstacles: () => obstacles,
            leds: () => ledsRobot,
            echelle: () => ECHELLE_ROBOT,
            robot: () => ({ x: robot.x, y: robot.y, a: robot.a, z: relief.z, tangage: relief.tangage, tombe: relief.tombe }),
        },
    };
})();
