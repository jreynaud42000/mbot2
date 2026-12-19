// exercices_mbot2.js — exercices pas à pas de l'éditeur mBot2 (déc. 2026, maquette validée par l'utilisateur).
// Progression du projet d'aménagement des programmes de technologie du cycle 4 (CSP, juin 2025), parties « La
// programmation d'une nouvelle fonctionnalité » et « La programmation des OST » :
//   5e : lire un programme fourni, retrouver ses entrées / sorties, modifier ses paramètres, tester ;
//   4e : compléter un programme pour un nouveau besoin (événement, ET / OU / NON, liste de mesures) ;
//   3e : décomposer en fonctions, programme principal, interface humain-machine, lien blocs / Python.
//
// Chaque exercice : id (ne plus le changer : la progression s'y rattache), titre, type (blocs, question, simulation),
// consigne, indices (3, du plus vague au plus précis), piste (chargée à l'ouverture, facultatif), depart (blocs posés
// à l'ouverture), solution (blocs), et soit « question » { choix: [...], bonne: n° à partir de 0 }, soit « regle ».
// Règle (exercices.js) : bloc (type ou liste), champ {NOM: valeur}, entrees {ENTREE: nombre}, dans [types du bloc
// racine], ancetre (type d'un bloc parent), contient (bloc(s) à trouver dessous), min ; tous: [...] / ou: [...] ;
// simu: { piste, retour_cm, eloigne_cm, tour_deg } (revenir au départ), { sur_ligne, duree_s, parcours_cm } (suivre
// la ligne), { arret_couleur } (s'arrêter sur une couleur) : vérifié pendant la simulation.
(function () {
    'use strict';
    const N = v => ({ shadow: { type: 'math_number', fields: { NUM: v } } });
    const T = t => ({ shadow: { type: 'text', fields: { TEXT: t } } });
    const bloc = (type, fields, inputs, extra) => Object.assign({ type }, fields ? { fields } : {}, inputs ? { inputs } : {}, extra || {});
    const val = b => ({ block: b });
    /** Enchaîne des blocs (next) et renvoie le premier. */
    function suite(...blocs) {
        for (let i = blocs.length - 2; i >= 0; i--) blocs[i].next = { block: blocs[i + 1] };
        return blocs[0];
    }
    const depart = (...corps) => [Object.assign(bloc('mb_demarrage', null, null, { x: 40, y: 40 }), corps.length ? { next: { block: suite(...corps) } } : {})];
    const toujours = (...corps) => bloc('mb_toujours', null, corps.length ? { DO: val(suite(...corps)) } : null);
    const si = (cond, alors, sinon) => bloc('controls_if', null, Object.assign({ IF0: val(cond), DO0: val(alors) }, sinon ? { ELSE: val(sinon) } : {}),
        sinon ? { extraState: { hasElse: true } } : {});
    const compare = (op, a, b) => bloc('logic_compare', { OP: op }, { A: val(a), B: b });
    const distance = () => bloc('mb_distance');
    const rouler = (v) => bloc('mb_mouvement', { SENS: 'forward' }, { V: N(v) });
    const stop = () => bloc('mb_stop');
    const avancerCm = (d, sens) => bloc('mb_distance_cm', { SENS: sens || '1' }, { D: N(d) });
    const tourner = (a, sens) => bloc('mb_tourner_angle', { SENS: sens || '1' }, { A: N(a) });
    const ligne = c => bloc('mb_ligne', { CAPTEUR: c });
    const led = c => bloc('mb_led_couleur', { LED: 'all', COULEUR: c });
    const afficher = t => bloc('mb_ecran_ligne', null, { TEXTE: T(t) });
    const variable = (nom) => ({ id: 'v_' + nom });

    // Programme « éviter l'obstacle » : point de départ de la 5e
    const obstacle = (seuil = 15, vitesse = 50, alors, sinon) => depart(toujours(
        si(compare('LT', distance(), N(seuil)), alors || stop(), sinon || rouler(vitesse))));

    // Suivi de ligne à compléter (4.4)
    const suiviLigne = (complet) => depart(toujours(si(
        bloc('logic_operation', { OP: 'AND' }, { A: val(ligne('L1')), B: val(ligne('R1')) }),
        rouler(40),
        complet
            ? si(ligne('L1'), bloc('mb_mouvement', { SENS: 'turn_left' }, { V: N(30) }), bloc('mb_mouvement', { SENS: 'turn_right' }, { V: N(30) }))
            : si(ligne('L1'), bloc('mb_mouvement', { SENS: 'turn_left' }, { V: N(30) })))));

    const VARS_MESURES = [{ name: 'mesures', id: 'v_mesures' }];
    const VARS_TOTAL = [{ name: 'total', id: 'v_total' }, { name: 'i', id: 'v_i' }];
    const mesures = (complet) => depart(
        bloc('variables_set', { VAR: variable('mesures') }, { VALUE: val(bloc('lists_create_with', null, null, { extraState: { itemCount: 0 } })) }),
        bloc('controls_repeat_ext', null, { TIMES: N(10), DO: val(complet
            ? suite(bloc('lists_setIndex', { MODE: 'INSERT', WHERE: 'LAST' }, { LIST: val(bloc('variables_get', { VAR: variable('mesures') })), TO: val(distance()) }),
                    bloc('mb_attendre', null, { S: N(0.5) }))
            : bloc('mb_attendre', null, { S: N(0.5) })) }),
        bloc('mb_ecran_ligne', null, { TEXTE: val(bloc('lists_length', null, { VALUE: val(bloc('variables_get', { VAR: variable('mesures') })) })) }));
    const moyenne = (complet) => depart(
        bloc('variables_set', { VAR: variable('total') }, { VALUE: N(0) }),
        bloc('controls_repeat_ext', null, { TIMES: N(10), DO: val(suite(
            bloc('math_change', { VAR: variable('total') }, { DELTA: val(distance()) }),
            bloc('mb_attendre', null, { S: N(0.5) }))) }),
        complet
            ? bloc('mb_ecran_ligne', null, { TEXTE: val(bloc('math_arithmetic', { OP: 'DIVIDE' }, { A: val(bloc('variables_get', { VAR: variable('total') })), B: N(10) })) })
            : bloc('mb_ecran_ligne', null, { TEXTE: val(bloc('variables_get', { VAR: variable('total') })) }));

    const demiTour = (x, y) => bloc('procedures_defnoreturn', { NAME: 'demi_tour' }, { STACK: val(suite(avancerCm(10, '-1'), tourner(180))) }, { x, y });
    const appelDemiTour = () => bloc('procedures_callnoreturn', null, null, { extraState: { name: 'demi_tour' } });

    window.EXERCICES_MBOT2 = { niveaux: [
        { id: 'n5', titre: '5e · Lire et modifier un programme', exercices: [
            { id: '5.1', titre: 'Que fait ce programme ?', type: 'question', piste: 'obstacles',
              consigne: 'Le programme est déjà posé. Lance la simulation, observe le robot, puis choisis la bonne description.',
              indices: ['Lis les blocs de haut en bas : que se passe-t-il au démarrage, puis à chaque tour de la boucle ?',
                        'Le bloc « si … sinon » choisit entre deux actions selon la distance mesurée par les ultrasons.',
                        'Si l\'obstacle est à moins de 15 cm, le robot s\'arrête ; sinon, il avance à 50 tr/min.'],
              question: { choix: ['Le robot tourne en rond sans s\'arrêter.', 'Le robot avance et s\'arrête à moins de 15 cm d\'un obstacle.',
                                  'Le robot recule quand il voit la ligne noire.'], bonne: 1 },
              depart: obstacle() },
            { id: '5.2', titre: 'Entrées et sorties', type: 'question', piste: 'obstacles',
              consigne: 'Dans ce programme, quelle est l\'entrée, c\'est-à-dire ce que le robot mesure pour décider ?',
              indices: ['Une entrée donne une information au programme ; une sortie agit (moteurs, écran, LED, son).',
                        'Cherche le bloc arrondi placé dans la condition du « si ».',
                        'La « distance mesurée par les ultrasons » vient du capteur à ultrasons : c\'est l\'entrée.'],
              question: { choix: ['Les deux moteurs des roues.', 'Le capteur à ultrasons.', 'L\'écran du CyberPi.'], bonne: 1 },
              depart: obstacle() },
            { id: '5.3', titre: 'Moins vite !', type: 'blocs', piste: 'obstacles',
              consigne: 'Le robot va trop vite : règle sa vitesse à 30 tr/min, puis teste le programme dans le simulateur.',
              indices: ['La vitesse est un nombre écrit dans un des blocs de déplacement.',
                        'C\'est le bloc « avancer à … tr/min », dans la partie « sinon ».',
                        'Clique sur le 50 du bloc « avancer à 50 tr/min » et remplace-le par 30.'],
              regle: { bloc: 'mb_mouvement', champ: { SENS: 'forward' }, entrees: { V: 30 }, dans: ['mb_demarrage'] },
              depart: obstacle(), solution: obstacle(15, 30) },
            { id: '5.4', titre: 'Plus prudent : 25 cm', type: 'blocs', piste: 'obstacles',
              consigne: 'Le robot s\'arrête trop près de l\'obstacle. Modifie le programme pour qu\'il s\'arrête à moins de 25 cm.',
              indices: ['Le seuil de détection est le nombre auquel on compare la distance.',
                        'Il est dans le bloc vert de comparaison « distance < 15 ».',
                        'Remplace 15 par 25 dans « distance mesurée par les ultrasons < 15 ».'],
              regle: { bloc: 'logic_compare', entrees: { B: 25 }, contient: 'mb_distance', dans: ['mb_demarrage'] },
              depart: obstacle(), solution: obstacle(25) },
            { id: '5.5', titre: 'Tracer un carré', type: 'simulation', piste: 'libre',
              consigne: 'Fais tracer au robot un carré de 30 cm de côté avec le bloc « répéter » : il doit revenir à son point de départ. Lance la simulation pour valider.',
              indices: ['Un carré : 4 côtés identiques et 4 virages identiques.',
                        'Le bloc « répéter 10 fois » (catégorie Boucles) évite de recopier les mêmes blocs : il faut 4 répétitions.',
                        'Mets « avancer de 30 cm » et « tourner à droite de 90 degrés » dans « répéter 4 fois », sous « quand le programme démarre ».'],
              regle: { tous: [{ bloc: 'controls_repeat_ext', entrees: { TIMES: 4 }, contient: ['mb_distance_cm', { bloc: 'mb_tourner_angle', entrees: { A: 90 } }] },
                              { simu: { piste: 'libre', retour_cm: 10, eloigne_cm: 20, tour_deg: 300 } }] },
              depart: depart(avancerCm(30), tourner(90)),
              solution: depart(bloc('controls_repeat_ext', null, { TIMES: N(4), DO: val(suite(avancerCm(30), tourner(90))) })) },
            { id: '5.6', titre: 'Rouge devant l\'obstacle', type: 'blocs', piste: 'obstacles',
              consigne: 'Ajoute un signal lumineux : les LED s\'allument en rouge quand le robot s\'arrête devant l\'obstacle, en vert quand il roule.',
              indices: ['Les blocs de lumière sont dans la catégorie « LED ».',
                        'Il faut un bloc « allumer toutes les LED » dans chaque partie du « si … sinon ».',
                        'Mets « allumer toutes les LED en rouge » sous « arrêter le robot », et « allumer toutes les LED en vert » sous « avancer ».'],
              regle: { bloc: ['mb_led_couleur', 'mb_led_rvb'], ancetre: 'controls_if', min: 2 },
              depart: obstacle(), solution: obstacle(15, 50, suite(stop(), led('#ff0000')), suite(rouler(50), led('#00ff00'))) },
        ] },
        { id: 'n4', titre: '4e · Compléter et faire évoluer', exercices: [
            { id: '4.1', titre: 'Départ au bouton A', type: 'blocs', piste: 'libre',
              consigne: 'Nouveau besoin : le robot ne doit partir que lorsqu\'on appuie sur le bouton A du CyberPi (un événement).',
              indices: ['Un événement déclenche une suite de blocs : regarde la catégorie « Événements ».',
                        'Remplace « quand le programme démarre » par « quand le bouton A est pressé ».',
                        'Glisse « avancer de 50 cm » sous « quand le bouton A est pressé ». Clique ensuite sur A dans le simulateur.'],
              regle: { bloc: 'mb_quand_bouton', champ: { BOUTON: 'a' }, contient: 'mb_distance_cm' },
              depart: depart(avancerCm(50)),
              solution: [Object.assign(bloc('mb_quand_bouton', { BOUTON: 'a' }, null, { x: 40, y: 40 }), { next: { block: avancerCm(50) } })] },
            { id: '4.2', titre: 'Arrêt d\'urgence', type: 'blocs', piste: 'obstacles',
              consigne: 'Le robot doit aussi s\'arrêter quand on maintient le bouton B appuyé : utilise l\'opérateur OU dans la condition.',
              indices: ['La condition doit être vraie dans deux cas : obstacle proche, ou bouton B appuyé.',
                        'Le bloc « … ou … » est dans la catégorie « Logique » ; « le bouton … est appuyé ? » est dans « Capteurs CyberPi ».',
                        'Construis « (distance < 15) ou (le bouton B est appuyé ?) » et mets-le dans le « si ».'],
              regle: { bloc: 'logic_operation', champ: { OP: 'OR' }, contient: ['mb_distance', { bloc: 'mb_bouton', champ: { BOUTON: 'b' } }], dans: ['mb_demarrage'] },
              depart: obstacle(),
              solution: depart(toujours(si(bloc('logic_operation', { OP: 'OR' }, {
                  A: val(compare('LT', distance(), N(15))), B: val(bloc('mb_bouton', { BOUTON: 'b' })) }), stop(), rouler(50)))) },
            { id: '4.3', titre: 'Rester dans l\'ovale', type: 'blocs', piste: 'ovale',
              consigne: 'Le robot avance seulement tant que son capteur ne voit PAS la ligne noire ; sinon il s\'arrête. Utilise l\'opérateur NON.',
              indices: ['« NON » inverse une condition : vraie devient fausse, fausse devient vraie.',
                        'Le bloc « non … » est dans « Logique » ; « le capteur … voit la ligne ? » est dans « Capteurs mBuild ».',
                        'Dans « répéter indéfiniment » : si « non (le capteur n\'importe lequel voit la ligne ?) » alors avancer, sinon arrêter le robot.'],
              regle: { bloc: 'logic_negate', contient: 'mb_ligne', ancetre: 'controls_if', dans: ['mb_demarrage'] },
              depart: depart(toujours()),
              solution: depart(toujours(si(bloc('logic_negate', null, { BOOL: val(ligne('any')) }), rouler(40), stop()))) },
            { id: '4.4', titre: 'Suivre la ligne', type: 'simulation', piste: 'ovale',
              consigne: 'Complète le suivi de ligne : quand seul le capteur R1 voit la ligne, le robot tourne à droite. Il doit suivre l\'ovale pendant 15 secondes.',
              indices: ['Le programme gère déjà deux cas : les deux capteurs voient la ligne, ou seulement L1. Il manque le troisième.',
                        'Ajoute un « sinon » au deuxième « si » (roue dentée du bloc), pour le cas où seul R1 voit la ligne.',
                        'Dans ce « sinon », mets « tourner à droite à 30 tr/min ». Lance la simulation et laisse tourner 15 secondes.'],
              regle: { tous: [{ bloc: 'mb_mouvement', champ: { SENS: 'turn_right' }, ancetre: 'controls_if' },
                              { simu: { piste: 'ovale', sur_ligne: 0.8, duree_s: 15, parcours_cm: 150 } }] },
              depart: suiviLigne(false), solution: suiviLigne(true) },
            { id: '4.5', titre: 'Dix mesures', type: 'blocs', piste: 'obstacles',
              consigne: 'Complète le programme : à chaque tour de la boucle, ajoute la distance mesurée à la fin de la liste « mesures ». L\'écran affiche alors 10.',
              indices: ['Une liste range plusieurs valeurs les unes après les autres.',
                        'Le bloc « dans la liste … insérer en dernier … » est dans la catégorie « Listes ».',
                        'Dans « répéter 10 fois », avant « attendre », pose « dans la liste mesures insérer en dernier (distance mesurée par les ultrasons) ».'],
              regle: { bloc: 'lists_setIndex', champ: { MODE: 'INSERT' }, contient: 'mb_distance', ancetre: 'controls_repeat_ext' },
              depart: { blocks: mesures(false), variables: VARS_MESURES }, solution: { blocks: mesures(true), variables: VARS_MESURES } },
            { id: '4.6', titre: 'La moyenne', type: 'blocs', piste: 'obstacles',
              consigne: 'Le programme additionne 10 mesures dans « total ». Modifie l\'affichage pour montrer la moyenne des mesures.',
              indices: ['La moyenne de 10 valeurs, c\'est leur somme partagée en 10.',
                        'Le bloc de calcul « … ÷ … » est dans la catégorie « Maths » (choisis la division dans la liste).',
                        'Dans « afficher », remplace « total » par « total ÷ 10 ».'],
              regle: { bloc: 'math_arithmetic', champ: { OP: 'DIVIDE' }, entrees: { B: 10 }, contient: 'variables_get', ancetre: 'mb_ecran_ligne' },
              depart: { blocks: moyenne(false), variables: VARS_TOTAL }, solution: { blocks: moyenne(true), variables: VARS_TOTAL } },
        ] },
        { id: 'n3', titre: '3e · Concevoir et structurer', exercices: [
            { id: '3.1', titre: 'Ma première fonction', type: 'blocs', piste: 'libre',
              consigne: 'Crée une fonction « demi_tour » qui fait reculer le robot de 10 cm puis tourner de 180 degrés.',
              indices: ['Une fonction regroupe des blocs sous un nom : on peut ensuite l\'appeler autant de fois qu\'on veut.',
                        'Dans la catégorie « Fonctions », prends « pour faire quelque chose » et renomme-le « demi_tour ».',
                        'Mets dedans « reculer de 10 cm » puis « tourner à droite de 180 degrés ».'],
              regle: { bloc: 'procedures_defnoreturn', contient: ['mb_distance_cm', { bloc: 'mb_tourner_angle', entrees: { A: 180 } }] },
              depart: depart(), solution: depart().concat([demiTour(40, 160)]) },
            { id: '3.2', titre: 'Programme principal', type: 'blocs', piste: 'obstacles',
              consigne: 'La fonction « demi_tour » existe. Dans le programme principal, appelle-la au lieu d\'arrêter le robot devant un obstacle.',
              indices: ['Le programme principal décide quand faire le demi-tour ; la fonction dit comment le faire.',
                        'Le bloc d\'appel « demi_tour » apparaît dans la catégorie « Fonctions ».',
                        'Remplace « arrêter le robot » par « demi_tour » dans la partie « alors » du « si ».'],
              regle: { bloc: 'procedures_callnoreturn', ancetre: 'controls_if', dans: ['mb_demarrage'] },
              depart: obstacle().concat([demiTour(40, 260)]),
              solution: obstacle(15, 50, appelDemiTour()).concat([demiTour(40, 260)]) },
            { id: '3.3', titre: 'Menu au joystick', type: 'blocs', piste: 'libre',
              consigne: 'Crée une interface : l\'écran affiche « Prêt » au démarrage ; joystick vers le haut, le robot avance de 20 cm ; vers le bas, il recule de 20 cm.',
              indices: ['Chaque action de l\'utilisateur est un événement : un bloc « quand le bouton … est pressé » par direction.',
                        'Choisis « joystick vers le haut » et « joystick vers le bas » dans la liste du bloc.',
                        'Pose « afficher Prêt » sous « quand le programme démarre », puis « avancer de 20 cm » et « reculer de 20 cm » sous les deux événements.'],
              regle: { tous: [{ bloc: 'mb_quand_bouton', champ: { BOUTON: 'up' }, contient: { bloc: 'mb_distance_cm', champ: { SENS: '1' } } },
                              { bloc: 'mb_quand_bouton', champ: { BOUTON: 'down' }, contient: { bloc: 'mb_distance_cm', champ: { SENS: '-1' } } },
                              { bloc: ['mb_ecran_ligne', 'mb_ecran_label', 'mb_ecran_ecrire'], dans: ['mb_demarrage'] }] },
              depart: depart(),
              solution: depart(afficher('Prêt')).concat([
                  Object.assign(bloc('mb_quand_bouton', { BOUTON: 'up' }, null, { x: 40, y: 140 }), { next: { block: avancerCm(20) } }),
                  Object.assign(bloc('mb_quand_bouton', { BOUTON: 'down' }, null, { x: 40, y: 240 }), { next: { block: avancerCm(20, '-1') } })]) },
            { id: '3.4', titre: 'Du bloc au Python', type: 'question', piste: 'obstacles',
              consigne: 'Ouvre le panneau « Code ». Quelle ligne Python correspond au bloc « distance mesurée par les ultrasons » ?',
              indices: ['Le panneau « Code » (bouton du bandeau) montre le programme Python que reçoit le CyberPi.',
                        'Les capteurs branchés sur le mBot2 sont lus avec le module « mbuild ».',
                        'Le capteur à ultrasons s\'appelle « ultrasonic2 » en Python.'],
              question: { choix: ['cyberpi.get_bri()', 'mbuild.ultrasonic2.get(1)', 'mbot2.EM_get_angle("EM1")'], bonne: 1 },
              depart: obstacle() },
            { id: '3.5', titre: 'Projet livreur', type: 'simulation', piste: 'couleurs',
              consigne: 'Le robot livre un colis : il avance, s\'arrête sur la zone verte et affiche « Livré ! ». Lance la simulation pour valider.',
              indices: ['Décompose : avancer tant que le sol n\'est pas vert, puis s\'arrêter, puis afficher.',
                        'Le bloc « le capteur … voit la couleur … ? » est dans « Capteurs mBuild » ; « attendre jusqu\'à » est dans « Temps ».',
                        '« avancer à 30 tr/min », « attendre jusqu\'à (le capteur L1 voit la couleur vert ?) », « arrêter le robot », « afficher Livré ! ».'],
              regle: { tous: [{ bloc: 'mb_couleur_est', champ: { COULEUR: 'green' } }, { simu: { piste: 'couleurs', arret_couleur: 'green' } }] },
              depart: depart(),
              solution: depart(rouler(30), bloc('mb_attendre_jusqua', null, { COND: val(bloc('mb_couleur_est', { CAPTEUR: 'L1', COULEUR: 'green' })) }),
                               stop(), afficher('Livré !')) },
        ] },
    ] };
})();
