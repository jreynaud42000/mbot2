// blocs_ia.js — blocs « IA » de l'éditeur mBot2 (20/12/2026, repris de l'éditeur micro:bit à la demande de l'utilisateur).
//
// La reconnaissance tourne dans le NAVIGATEUR (fenêtre IA : ia.js, ia-immediat.js, ia-son-immediat.js, copiés de
// l'éditeur micro:bit). Le programme ne reçoit que le RÉSULTAT, une ligne de texte :
//     IA:<vision|son|qr>:<classe>:<confiance 0-100>
// <classe> passe par slugIA() (« Chat noir ! » devient « chat_noir »). Le navigateur envoie une ligne à chaque
// changement de classe, puis la RENVOIE toutes les 500 ms ; un résultat qui n'a pas été revu depuis 1,5 s est oublié.
//
//   - Simulation : window.simu_uartPousser (ci-dessous) met à jour l'état EB_ia et déclenche les blocs « lorsque ».
//   - Robot (câble USB) : televersement.js envoie la ligne au CyberPi pendant que le programme tourne, par une trame
//     « exec » (comme celles du téléversement) qui l'ajoute à la liste builtins._ia_file ; le pilote Python ci-dessous
//     la lit toutes les 50 ms. CE CHEMIN N'A PAS ENCORE ÉTÉ ESSAYÉ SUR UN VRAI ROBOT (déc. 2026) : Makeblock ne
//     documente pas la lecture de l'USB par un programme téléversé.
//   - Caméra et micro pilotés par le programme : simulateur → window.iaCommandeProgramme ; robot → le programme écrit
//     « #IA|camera|1 » (print), la console de televersement.js reconnaît la ligne et appelle iaCommandeProgramme.
(function () {
    'use strict';
    const P = Blockly.Python, S = window.BLOCS_MBOT2.SIMU, CHAPEAUX = window.BLOCS_MBOT2.CHAPEAUX;
    const COULEUR_IA = '#607610';   // vert olive de la catégorie IA (comme l'éditeur micro:bit)

    // Traduction : l'éditeur mBot2 est en français seulement ; ia.js et ia-immediat.js appellent window.tr.
    if (!window.tr) window.tr = (t, vars) => String(t).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? vars[k] : m));

    /** Nom de classe -> identifiant sûr : « Chat noir ! » devient « chat_noir ». */
    function slugIA(texte) {
        const s = String(texte == null ? '' : texte).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
            .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
        return s || 'x';
    }
    window.slugIA = slugIA;
    const TYPES_IA = [['vision', 'vision'], ['son', 'son']];

    // Choix de la classe : classes connues de la fenêtre IA, plus « ✎ autre nom… » ; la valeur reste un texte libre.
    const AUTRE = '__autre__';
    class ChampClasseIA extends Blockly.FieldDropdown {
        constructor(valeur) {
            super(function () {
                const actuelle = this.getValue() || valeur;
                const bloc = this.getSourceBlock();
                const genre = bloc ? bloc.getFieldValue('TYPE') : 'vision';
                const noms = typeof window.iaClassesConnues === 'function' ? window.iaClassesConnues(genre) : [];
                const options = noms.map(n => [n, n]);
                if (!noms.some(n => slugIA(n) === slugIA(actuelle))) options.unshift([actuelle, actuelle]);
                options.push(['✎ autre nom…', AUTRE]);
                return options;
            }, function (nouvelle) {
                if (nouvelle !== AUTRE) return nouvelle;
                Blockly.dialog.prompt('Nom de la classe (comme dans la fenêtre IA) :', this.getValue() || '', reponse => {
                    if (reponse && reponse.trim()) this.setValue(reponse.trim());
                });
                return null;
            });
            this.setValue(valeur);
        }
        doClassValidation_(nouvelle) { return typeof nouvelle === 'string' && nouvelle.trim() ? nouvelle : null; }
        doValueUpdate_(nouvelle) {
            super.doValueUpdate_(nouvelle);
            this.selectedOption = this.getOptions(false).find(o => o[1] === nouvelle) || [nouvelle, nouvelle];
        }
    }

    // ---------------------------------------------------------------- blocs
    function definir(type, construire, aide, forme) {
        Blockly.Blocks[type] = { init: function () {
            construire.call(this);
            if (forme === 'chapeau') { this.setNextStatement(true, null); this.hat = 'cap'; }
            else if (forme) this.setOutput(true, forme);
            else { this.setPreviousStatement(true, null); this.setNextStatement(true, null); }
            this.setColour(COULEUR_IA);
            this.setTooltip(aide);
        } };
        if (forme === 'chapeau') CHAPEAUX.push(type);
    }
    const typeEtClasse = function (debut) {
        this.appendDummyInput().appendField(debut).appendField(new Blockly.FieldDropdown(TYPES_IA), 'TYPE')
            .appendField('reconnaît').appendField(new ChampClasseIA('classe'), 'CLASSE');
    };
    definir('ia_lorsque_reconnu', function () { typeEtClasse.call(this, 'lorsque l\'IA'); },
        'S\'exécute quand l\'IA passe à cette classe. Choisissez la classe dans la liste (classes de la fenêtre IA) ou « ✎ autre nom… ».', 'chapeau');
    definir('ia_classe_est', function () { typeEtClasse.call(this, 'l\'IA'); },
        'Vrai tant que la classe reconnue par l\'IA est celle-ci.', 'Boolean');
    definir('ia_derniere_classe', function () {
        this.appendDummyInput().appendField('classe reconnue par l\'IA').appendField(new Blockly.FieldDropdown(TYPES_IA), 'TYPE');
    }, 'Nom de la classe sans accents ni majuscules (« chat_noir »), ou texte vide si rien n\'est reconnu.', 'String');
    definir('ia_confiance', function () {
        this.appendDummyInput().appendField('confiance de l\'IA').appendField(new Blockly.FieldDropdown(TYPES_IA), 'TYPE').appendField('(%)');
    }, 'De 0 à 100 : certitude de la dernière classe reconnue.', 'Number');
    definir('ia_qr_lorsque_lu', function () { this.appendDummyInput().appendField('lorsqu\'un QR code est lu'); },
        'S\'exécute à chaque nouveau QR code ou code-barres lu par la caméra (fenêtre IA, « Lire les codes »).', 'chapeau');
    definir('ia_qr_visible', function () { this.appendDummyInput().appendField('un QR code ou code-barres est lu'); },
        'Vrai tant que la caméra voit un QR code ou un code-barres.', 'Boolean');
    definir('ia_qr_texte', function () { this.appendDummyInput().appendField('texte du code lu'); },
        'Texte du dernier QR code ou code-barres lu, sans accents (texte vide si aucun).', 'String');
    [['ia_camera', 'la caméra', 'Allume la caméra de l\'ordinateur et lance la reconnaissance de la fenêtre IA (objets, signes de la main, positions des bras), ou l\'arrête. Avec le robot, la console doit être connectée (« Écouter le robot »).'],
     ['ia_micro', 'le micro', 'Allume le micro de l\'ordinateur et lance la reconnaissance des sons de la fenêtre IA, ou l\'arrête. Avec le robot, la console doit être connectée (« Écouter le robot »).']]
        .forEach(([type, nom, aide]) => definir(type, function () {
            this.appendDummyInput().appendField(new Blockly.FieldDropdown([['allumer', '1'], ['éteindre', '0']]), 'ETAT').appendField(nom);
        }, aide));

    // ---------------------------------------------------------------- générateur Python (CyberPi)
    // Pilote ajouté une fois en tête du programme. builtins est commun à tout le MicroPython du CyberPi : c'est là que
    // la trame « exec » envoyée par le PC dépose les lignes (televersement.js), quel que soit l'espace de noms du programme.
    const PILOTE = [
        'import builtins, event, time',
        '_ia_dernier = {"vision": "", "son": "", "qr": ""}',
        '_ia_proba = {"vision": 0, "son": 0, "qr": 0}',
        '_ia_vu = {"vision": 0, "son": 0, "qr": 0}',
        '_ia_qr_texte = ""',
        '_IA_G = {}',
        '',
        'def _ia_traiter():',
        '    global _ia_qr_texte',
        '    f = getattr(builtins, "_ia_file", None)',
        '    if f is None:',
        '        f = globals().get("_ia_file") or []',
        '    while f:',
        '        p = str(f.pop(0)).strip().split(":")',
        '        if len(p) < 4 or p[0] != "IA" or p[1] not in _ia_dernier:',
        '            continue',
        '        g = p[1]',
        '        c = ":".join(p[2:-1])',
        '        try:',
        '            _ia_proba[g] = int(p[-1])',
        '        except ValueError:',
        '            _ia_proba[g] = 0',
        '        _ia_vu[g] = time.ticks_ms()',
        '        if c != _ia_dernier[g]:',
        '            _ia_dernier[g] = c',
        '            h = None',
        '            if g == "qr" and c:',
        '                _ia_qr_texte = c',
        '                h = _IA_G.get("qr:lu")',
        '            elif c:',
        '                h = _IA_G.get(g + ":" + c)',
        '            if h:',
        '                h()',
        '    for g in _ia_vu:',
        '        if _ia_dernier[g] and time.ticks_diff(time.ticks_ms(), _ia_vu[g]) > 1500:',
        '            _ia_dernier[g] = ""',
        '            _ia_proba[g] = 0',
        '',
        '@event.start',
        'def _ia_boucle():',
        '    while True:',
        '        _ia_traiter()',
        '        time.sleep(0.05)',
    ].join('\n');
    const pilote = () => { P.definitions_['ia_pilote'] = PILOTE; };
    const Fpy = P.forBlock;
    /** Corps d'un chapeau IA : les blocs accrochés dessous, avec les variables globales du programme. */
    function corps(b) {
        const suite = b.getNextBlock();
        const brut = suite ? P.blockToCode(suite) : '';   // Blockly 13 : prefixLines('') renverrait l'indentation seule
        const code = brut ? P.prefixLines(brut, P.INDENT) : '';
        const noms = b.workspace.getVariableMap().getAllVariables().map(x => P.nameDB_.getName(x.getId(), Blockly.Names.NameType.VARIABLE));
        return (noms.length ? P.INDENT + 'global ' + noms.join(', ') + '\n' : '') + (code || P.INDENT + 'pass\n');
    }
    function gestionnaire(b, base, cle) {
        pilote();
        const nom = P.nameDB_.getDistinctName(base, Blockly.Names.NameType.PROCEDURE);
        return 'def ' + nom + '():\n' + corps(b) + '_IA_G["' + cle + '"] = ' + nom + '\n';
    }
    Fpy['ia_lorsque_reconnu'] = b => {
        const g = b.getFieldValue('TYPE'), c = slugIA(b.getFieldValue('CLASSE'));
        return gestionnaire(b, 'on_ia_' + g + '_' + c, g + ':' + c);
    };
    Fpy['ia_qr_lorsque_lu'] = b => gestionnaire(b, 'on_ia_qr_lu', 'qr:lu');
    Fpy['ia_classe_est'] = b => { pilote(); return ['(_ia_dernier["' + b.getFieldValue('TYPE') + '"] == "' + slugIA(b.getFieldValue('CLASSE')) + '")', P.ORDER_RELATIONAL]; };
    Fpy['ia_derniere_classe'] = b => { pilote(); return ['_ia_dernier["' + b.getFieldValue('TYPE') + '"]', P.ORDER_MEMBER]; };
    Fpy['ia_confiance'] = b => { pilote(); return ['_ia_proba["' + b.getFieldValue('TYPE') + '"]', P.ORDER_MEMBER]; };
    Fpy['ia_qr_visible'] = () => { pilote(); return ['(_ia_dernier["qr"] != "")', P.ORDER_RELATIONAL]; };
    Fpy['ia_qr_texte'] = () => { pilote(); return ['_ia_qr_texte', P.ORDER_ATOMIC]; };
    Fpy['ia_camera'] = b => 'print("#IA|camera|' + b.getFieldValue('ETAT') + '")\n';
    Fpy['ia_micro'] = b => 'print("#IA|micro|' + b.getFieldValue('ETAT') + '")\n';

    // ---------------------------------------------------------------- simulateur
    // État du dernier résultat reçu pendant la simulation (remis à zéro à chaque lancement, simulateur.js).
    const etat = { dernier: {}, proba: {}, vu: {}, qrTexte: '' };
    function reinitialiser() {
        for (const g of ['vision', 'son', 'qr']) { etat.dernier[g] = ''; etat.proba[g] = 0; etat.vu[g] = 0; }
        etat.qrTexte = '';
    }
    reinitialiser();
    const frais = g => { if (etat.dernier[g] && performance.now() - etat.vu[g] > 1500) { etat.dernier[g] = ''; etat.proba[g] = 0; } };
    window.EB_ia = {
        reinitialiser,
        classe: g => { frais(g); return etat.dernier[g]; },
        proba: g => { frais(g); return etat.proba[g]; },
        qrTexte: () => etat.qrTexte,
        async commande(capteur, allumer) {
            if (typeof window.iaCommandeProgramme !== 'function') return;
            const erreur = await window.iaCommandeProgramme(capteur, allumer);
            if (erreur && window.consoleAjouterLigne) window.consoleAjouterLigne('IA : ' + erreur, 'err');
        },
        etat: () => JSON.parse(JSON.stringify(etat)),
    };
    // Ligne envoyée par la fenêtre IA (ia.js) : prise en compte seulement pendant une simulation.
    window.simu_uartPousser = function (ligne) {
        const S_ = window.Simulateur;
        if (!S_ || !S_.enCours()) return;
        const p = String(ligne).trim().split(':');
        if (p.length < 4 || p[0] !== 'IA' || !(p[1] in etat.dernier)) return;
        const g = p[1], c = p.slice(2, -1).join(':');
        etat.proba[g] = Number(p[p.length - 1]) || 0;
        etat.vu[g] = performance.now();
        if (c === etat.dernier[g]) return;
        etat.dernier[g] = c;
        if (g === 'qr' && c) { etat.qrTexte = c; S_.declencher('ia', 'qr:lu'); }
        else if (c) S_.declencher('ia', g + ':' + c);
    };
    const G = S.forBlock;
    const r = code => ['(' + code + ')', 0];
    function chapeauSimu(cle, b) {
        const suite = b.getNextBlock();
        return 'R.sur("ia", ' + JSON.stringify(cle) + ', async () => {\n' + (suite ? S.prefixLines(S.blockToCode(suite), S.INDENT) : '') + '});\n';
    }
    G['ia_lorsque_reconnu'] = b => chapeauSimu(b.getFieldValue('TYPE') + ':' + slugIA(b.getFieldValue('CLASSE')), b);
    G['ia_qr_lorsque_lu'] = b => chapeauSimu('qr:lu', b);
    G['ia_classe_est'] = b => r('EB_ia.classe(' + JSON.stringify(b.getFieldValue('TYPE')) + ') === ' + JSON.stringify(slugIA(b.getFieldValue('CLASSE'))));
    G['ia_derniere_classe'] = b => r('EB_ia.classe(' + JSON.stringify(b.getFieldValue('TYPE')) + ')');
    G['ia_confiance'] = b => r('EB_ia.proba(' + JSON.stringify(b.getFieldValue('TYPE')) + ')');
    G['ia_qr_visible'] = () => r('EB_ia.classe("qr") !== ""');
    G['ia_qr_texte'] = () => r('EB_ia.qrTexte()');
    G['ia_camera'] = b => 'await EB_ia.commande("camera", ' + (b.getFieldValue('ETAT') === '1') + ');\n';
    G['ia_micro'] = b => 'await EB_ia.commande("micro", ' + (b.getFieldValue('ETAT') === '1') + ');\n';

    // ---------------------------------------------------------------- fenêtre IA (bouton « IA » du bandeau)
    function installerFenetre() {
        const panneau = document.getElementById('ia-panneau'), bouton = document.getElementById('btn-vue-ia');
        if (!panneau || !bouton) return;
        const basculer = (ouvrir) => {
            const ouvert = ouvrir === undefined ? panneau.classList.contains('replie') : ouvrir;
            panneau.classList.toggle('replie', !ouvert);
            bouton.classList.toggle('actif', ouvert);
            bouton.setAttribute('aria-pressed', String(ouvert));
        };
        bouton.addEventListener('click', () => basculer());
        const fermer = document.getElementById('btn-ia-fermer');
        if (fermer) fermer.addEventListener('click', () => basculer(false));
        window.ouvrirPanneauIA = () => basculer(true);
        window.fermerPanneauIA = () => basculer(false);
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installerFenetre); else installerFenetre();
})();
