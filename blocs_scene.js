// blocs_scene.js — extension « Scène » (déc. 2026, reprise de l'éditeur Maqueen, maquette validée par l'utilisateur) :
// 23 blocs pour animer des lutins sur la scène du simulateur (scene.js), comme dans Scratch.
// Simulateur : JavaScript qui appelle le moteur des lutins (await R.scene.avancer(...), simulateur.js).
// Robot : le CyberPi n'a pas de scène ; ces blocs ne produisent qu'un « pass » commenté, et les blocs « quand… » de la
// scène ne produisent rien (leurs blocs ne s'exécutent que dans le simulateur).
// Chargé après blocs.js (générateur SIMU, liste des chapeaux) et avant app.js.

(function () {
    'use strict';
    const P = Blockly.Python;
    const { SIMU: S, CHAPEAUX } = window.BLOCS_MBOT2;
    const COULEUR_SCENE = '#2563EB';
    const SCENE = () => window.EB_scene || { LUTINS: [{ id: 'TSBot', nom: 'TS-Bot', x: 0, y: 0, r: 45, costumes: [0, 0] }],
        FONDS: [{ id: 'Prairie', nom: 'Prairie' }], TOUCHES: [['espace', ' ']], idTouche: k => k, lutinChoisi: () => 'TSBot' };
    const SEUL_SIMU = ' Simulateur seulement : le CyberPi n\'a pas de scène, ce bloc n\'y fait rien.';

    // ---------- menus ----------
    const menuLutin = () => new Blockly.FieldDropdown(() => SCENE().LUTINS.map(l => [l.nom, l.id]));
    const menuAutre = (bord) => new Blockly.FieldDropdown(() => (bord ? [['le bord', 'bord']] : []).concat(SCENE().LUTINS.map(l => [l.nom, l.id])));
    const menuTouche = () => new Blockly.FieldDropdown(() => SCENE().TOUCHES.map(([nom, k]) => [nom, SCENE().idTouche(k)]));
    const menuDire = () => new Blockly.FieldDropdown([['dire', 'dire'], ['penser', 'penser']]);

    /** Bloc de la scène : « [lutin] texte… » ; le lutin choisi sur la scène est proposé par défaut. */
    function blocScene(type, construire, tooltip, opts) {
        opts = opts || {};
        Blockly.Blocks[type] = { init: function () {
            construire.call(this);
            if (this.getField('LUTIN')) { const choisi = SCENE().lutinChoisi(); if (SCENE().LUTINS.some(l => l.id === choisi)) this.setFieldValue(choisi, 'LUTIN'); }
            this.setInputsInline(true);
            if (opts.sortie) this.setOutput(true, opts.sortie);
            else if (opts.chapeau) { this.setNextStatement(true, null); this.hat = 'cap'; }
            else { this.setPreviousStatement(true, null); this.setNextStatement(true, null); }
            this.setColour(COULEUR_SCENE);
            this.setTooltip(tooltip + (opts.chapeau ? ' Simulateur seulement.' : SEUL_SIMU));
        } };
    }

    // ---------- générateurs ----------
    const F = P.forBlock, G = S.forBlock;
    const PASS = 'pass  # bloc Scène : simulateur seulement\n';
    const v = (b, nom, defaut) => S.valueToCode(b, nom, 0) || defaut;
    const id = (b, champ) => JSON.stringify(b.getFieldValue(champ || 'LUTIN'));
    const r = code => ['(' + code + ')', 0];
    /** Instruction : appel du moteur des lutins dans le simulateur, « pass » sur le robot. */
    function instruction(type, simu) { F[type] = () => PASS; G[type] = b => simu(b) + ';\n'; }
    function valeur(type, simu, python) { F[type] = () => [python, P.ORDER_ATOMIC]; G[type] = b => r(simu(b)); }

    // --- Mouvement
    blocScene('scene_avancer', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('N').setCheck('Number').appendField('avancer de');
        this.appendDummyInput().appendField('pas');
    }, 'Avance le lutin dans sa direction (90 = vers la droite, 0 = vers le haut).');
    instruction('scene_avancer', b => 'R.scene.avancer(' + id(b) + ', ' + v(b, 'N', '10') + ')');

    blocScene('scene_tourner', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('tourner')
            .appendField(new Blockly.FieldDropdown([['↻ à droite', '1'], ['↺ à gauche', '-1']]), 'SENS');
        this.appendValueInput('N').setCheck('Number').appendField('de');
        this.appendDummyInput().appendField('degrés');
    }, 'Fait tourner le lutin sur lui-même.');
    instruction('scene_tourner', b => 'R.scene.tourner(' + id(b) + ', ' + b.getFieldValue('SENS') + ' * ' + v(b, 'N', '15') + ')');

    blocScene('scene_aller_xy', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('X').setCheck('Number').appendField('aller à x :');
        this.appendValueInput('Y').setCheck('Number').appendField('y :');
    }, 'Place le lutin au point (x ; y) : x de -240 à 240, y de -180 à 180, le centre de la scène est (0 ; 0).');
    instruction('scene_aller_xy', b => 'R.scene.aller(' + id(b) + ', ' + v(b, 'X', '0') + ', ' + v(b, 'Y', '0') + ')');

    blocScene('scene_aller_vers', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('aller à')
            .appendField(new Blockly.FieldDropdown(() => [['position aléatoire', '_aleatoire'], ['centre de la scène', '_centre']]
                .concat(SCENE().LUTINS.map(l => [l.nom, l.id]))), 'CIBLE');
    }, 'Place le lutin au hasard sur la scène, au centre, ou sur un autre lutin.');
    instruction('scene_aller_vers', b => 'R.scene.allerVers(' + id(b) + ', ' + id(b, 'CIBLE') + ')');

    blocScene('scene_glisser', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('S').setCheck('Number').appendField('glisser en');
        this.appendValueInput('X').setCheck('Number').appendField('s à x :');
        this.appendValueInput('Y').setCheck('Number').appendField('y :');
    }, 'Déplace le lutin en douceur jusqu\'au point (x ; y), en autant de secondes ; le programme attend la fin.');
    instruction('scene_glisser', b => 'await R.scene.glisser(' + id(b) + ', ' + v(b, 'S', '1') + ', ' + v(b, 'X', '0') + ', ' + v(b, 'Y', '0') + ')');

    blocScene('scene_orienter', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('D').setCheck('Number').appendField("s'orienter à");
    }, 'Direction du lutin en degrés : 90 = droite, -90 = gauche, 0 = haut, 180 = bas.');
    instruction('scene_orienter', b => 'R.scene.orienter(' + id(b) + ', ' + v(b, 'D', '90') + ')');

    blocScene('scene_orienter_vers', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField("s'orienter vers").appendField(menuAutre(false), 'AUTRE');
    }, 'Tourne le lutin vers un autre lutin.');
    instruction('scene_orienter_vers', b => 'R.scene.orienterVers(' + id(b) + ', ' + id(b, 'AUTRE') + ')');

    blocScene('scene_ajouter_xy', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('N').setCheck('Number').appendField('ajouter');
        this.appendDummyInput().appendField('à').appendField(new Blockly.FieldDropdown([['x', 'x'], ['y', 'y']]), 'AXE');
    }, 'Déplace le lutin horizontalement (x) ou verticalement (y). Un nombre négatif va à gauche ou vers le bas.');
    instruction('scene_ajouter_xy', b => 'R.scene.ajouterXY(' + id(b) + ', ' + id(b, 'AXE') + ', ' + v(b, 'N', '10') + ')');

    blocScene('scene_mettre_xy', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('mettre')
            .appendField(new Blockly.FieldDropdown([['x', 'x'], ['y', 'y']]), 'AXE');
        this.appendValueInput('N').setCheck('Number').appendField('à');
    }, 'Change seulement x ou seulement y.');
    instruction('scene_mettre_xy', b => 'R.scene.mettreXY(' + id(b) + ', ' + id(b, 'AXE') + ', ' + v(b, 'N', '0') + ')');

    blocScene('scene_rebondir', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('rebondir si le bord est atteint');
    }, 'Si le lutin touche un bord de la scène, il repart dans l\'autre sens. À mettre dans « répéter indéfiniment » après « avancer ».');
    instruction('scene_rebondir', b => 'R.scene.rebondir(' + id(b) + ')');

    blocScene('scene_valeur', function () {
        this.appendDummyInput().appendField(new Blockly.FieldDropdown([['abscisse x', 'x'], ['ordonnée y', 'y'], ['direction', 'direction'], ['taille', 'taille']]), 'VALEUR')
            .appendField('de').appendField(menuLutin(), 'LUTIN');
    }, 'Position, direction ou taille (en %) du lutin.', { sortie: 'Number' });
    valeur('scene_valeur', b => 'R.scene.valeur(' + id(b) + ', ' + id(b, 'VALEUR') + ')', '0');

    // --- Apparence
    blocScene('scene_dire', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField(menuDire(), 'MODE');
        this.appendValueInput('TEXTE');
    }, 'Affiche une bulle au-dessus du lutin, jusqu\'à la prochaine bulle. Un texte vide efface la bulle.');
    instruction('scene_dire', b => 'R.scene.dire(' + id(b) + ', R.texte(' + v(b, 'TEXTE', '""') + '), ' + id(b, 'MODE') + ')');

    blocScene('scene_dire_duree', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField(menuDire(), 'MODE');
        this.appendValueInput('TEXTE');
        this.appendValueInput('S').setCheck('Number').appendField('pendant');
        this.appendDummyInput().appendField('secondes');
    }, 'Affiche une bulle au-dessus du lutin pendant quelques secondes ; le programme attend la fin.');
    instruction('scene_dire_duree', b => 'await R.scene.direPendant(' + id(b) + ', R.texte(' + v(b, 'TEXTE', '""') + '), ' + id(b, 'MODE') + ', ' + v(b, 'S', '2') + ')');

    // Costumes du lutin choisi dans le bloc : deux pour la plupart des lutins, 22 nommés pour TS-Bot.
    const optionsCostumes = idLutin => {
        const l = SCENE().LUTINS.find(x => x.id === idLutin) || SCENE().LUTINS[0];
        return [['le costume suivant', '0']].concat((l.costumes || [0, 0]).map((c, i) =>
            [l.nomsCostumes ? 'le costume ' + (i + 1) + ' : ' + l.nomsCostumes[i] : 'le costume ' + (i + 1), String(i + 1)]));
    };
    blocScene('scene_costume', function () {
        const bloc = this;
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('basculer sur')
            .appendField(new Blockly.FieldDropdown(function () {
                const b = (this && this.getSourceBlock && this.getSourceBlock()) || bloc;
                return optionsCostumes(b && b.getFieldValue('LUTIN'));
            }), 'COSTUME');
        // Lutin changé : un costume qu'il n'a pas (n° 15 pour la Balle) revient au « costume suivant ».
        this.getField('LUTIN').setValidator(function (idL) {
            const l = SCENE().LUTINS.find(x => x.id === idL);
            if (l && Number(bloc.getFieldValue('COSTUME')) > l.costumes.length) setTimeout(() => bloc.setFieldValue('0', 'COSTUME'));
            return idL;
        });
    }, 'Change le dessin du lutin. TS-Bot a 22 costumes (neutre, marche, course, saut, émotions, en clair et en sombre) ; les autres lutins en ont deux. « Le costume suivant » passe au costume d\'après, puis revient au premier : les alterner donne l\'impression qu\'il marche, nage ou vole.');
    instruction('scene_costume', b => 'R.scene.costume(' + id(b) + ', ' + Number(b.getFieldValue('COSTUME')) + ')');

    blocScene('scene_fond', function () {
        this.appendDummyInput().appendField("basculer sur l'arrière-plan")
            .appendField(new Blockly.FieldDropdown(() => SCENE().FONDS.map(f => [f.nom, f.id])), 'FOND');
    }, 'Change le décor de la scène.');
    instruction('scene_fond', b => 'R.scene.fond(' + id(b, 'FOND') + ')');

    blocScene('scene_taille_ajouter', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('N').setCheck('Number').appendField('ajouter');
        this.appendDummyInput().appendField('à la taille');
    }, 'Agrandit (nombre positif) ou rapetisse (négatif) le lutin. Taille de 10 à 300 %.');
    instruction('scene_taille_ajouter', b => 'R.scene.ajouterTaille(' + id(b) + ', ' + v(b, 'N', '10') + ')');

    blocScene('scene_taille_mettre', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN');
        this.appendValueInput('N').setCheck('Number').appendField('mettre la taille à');
        this.appendDummyInput().appendField('%');
    }, 'Taille du lutin en pour cent : 100 = taille normale, de 10 à 300.');
    instruction('scene_taille_mettre', b => 'R.scene.mettreTaille(' + id(b) + ', ' + v(b, 'N', '100') + ')');

    blocScene('scene_montrer', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN')
            .appendField(new Blockly.FieldDropdown([['montrer', 'True'], ['cacher', 'False']]), 'ACTION');
    }, 'Fait apparaître ou disparaître le lutin. Un lutin caché ne touche rien.');
    instruction('scene_montrer', b => 'R.scene.montrer(' + id(b) + ', ' + (b.getFieldValue('ACTION') === 'True') + ')');

    // --- Événements (chapeaux, comme « quand le bouton A est pressé » : les blocs se placent dessous)
    function chapeauScene(type, construire, tooltip, cle) {
        blocScene(type, construire, tooltip, { chapeau: true });
        CHAPEAUX.push(type);
        F[type] = () => '';   // rien sur le robot
        G[type] = b => {
            const suite = b.getNextBlock();
            return 'R.sur("scene", ' + JSON.stringify(cle(b)) + ', async () => {\n' + (suite ? S.prefixLines(S.blockToCode(suite), S.INDENT) : '') + '});\n';
        };
    }
    chapeauScene('scene_quand_clic', function () {
        this.appendDummyInput().appendField('quand le lutin').appendField(menuLutin(), 'LUTIN').appendField('est cliqué');
    }, 'Les blocs placés dessous s\'exécutent à chaque clic sur ce lutin, dans la scène du simulateur.', b => 'clic_' + b.getFieldValue('LUTIN'));
    chapeauScene('scene_quand_touche', function () {
        this.appendDummyInput().appendField('quand la touche').appendField(menuTouche(), 'TOUCHE').appendField('est pressée');
    }, 'Les blocs placés dessous s\'exécutent quand on appuie sur cette touche du clavier. Cliquez d\'abord sur la scène pour qu\'elle reçoive le clavier.',
    b => 'touche_' + b.getFieldValue('TOUCHE'));
    chapeauScene('scene_quand_contact', function () {
        this.appendDummyInput().appendField('quand le lutin').appendField(menuLutin(), 'LUTIN').appendField('touche').appendField(menuAutre(true), 'AUTRE');
    }, 'Les blocs placés dessous s\'exécutent une fois, au moment où le lutin touche le bord de la scène ou un autre lutin.',
    b => 'contact_' + b.getFieldValue('LUTIN') + '_' + b.getFieldValue('AUTRE'));

    // --- Capteurs
    blocScene('scene_touche_bool', function () {
        this.appendDummyInput().appendField(menuLutin(), 'LUTIN').appendField('touche').appendField(menuAutre(true), 'AUTRE').appendField('?');
    }, 'Vrai si le lutin touche le bord de la scène ou l\'autre lutin.', { sortie: 'Boolean' });
    valeur('scene_touche_bool', b => 'R.scene.touche(' + id(b) + ', ' + id(b, 'AUTRE') + ')', 'False');

    blocScene('scene_touche_pressee', function () {
        this.appendDummyInput().appendField('touche').appendField(menuTouche(), 'TOUCHE').appendField('pressée ?');
    }, 'Vrai tant que cette touche du clavier est enfoncée (la scène doit avoir été cliquée).', { sortie: 'Boolean' });
    valeur('scene_touche_pressee', b => 'R.scene.touchePressee(' + id(b, 'TOUCHE') + ')', 'False');

    // Lutins utilisés par le programme : ce sont eux que la scène montre (scene.js).
    window.sceneLutinsDuProgramme = function (ws) {
        const ids = [];
        ws.getAllBlocks(false).filter(b => b.type.startsWith('scene_') && !b.isInsertionMarker())
            .forEach(b => ['LUTIN', 'AUTRE', 'CIBLE'].forEach(c => { const x = b.getField(c) && b.getFieldValue(c); if (x) ids.push(x); }));
        return ids;
    };
})();
