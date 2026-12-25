import { fr as messages } from '../lang/messages/fr'
import { note } from '../lang/source'

const s = (n: number) => (n > 1 ? 's' : '')
const edits = (n: number) => `${n} retouche${s(n)}`
const lower = (text: string) => text[0].toLowerCase() + text.slice(1)
/** Accord avec le nom de l'espèce : « Mante jalouse, ébréchée ». */
const feminine = (name: string) => (/^(La|Punaise|Mante|Fourmi|Luciole|Noctuelle) /.test(name) ? 'e' : '')
const floor = (name: string, subject: string) => ({ name, subject })
const species = (name: string, bug: string, about: string, spot: string) => ({ name, bug, about, spot })
/** Les trois indices vont du plus vague au plus précis. */
const room = (title: string, brief: string, ...hints: [string, string, string]) => ({ title, brief, hints })

/**
 * Tous les textes du jeu en français. Le code cité est entre accents graves et ne se traduit pas.
 * Une autre langue fournit les mêmes clés : le compilateur le vérifie.
 */
export const fr = {
  language: 'Français',
  /** Ce que dit le langage : erreurs, types, bytecode. */
  messages,

  floors: [
    floor('La citerne', 'Avancer, tourner, répéter'),
    floor('Le jardin rose', 'Retenir et décider'),
    floor('La carrière', 'Chercher et ranger'),
    floor('La nuit d’en bas', 'S’appeler soi-même, trouver son chemin'),
  ],

  rooms: {
    fencepost: room('Un pas de trop court',
      'Pavé avance tout seul, mais il s’arrête avant le glyphe. Lance le programme, regarde où il échoue, puis corrige-le.',
      'Compte les pas de Pavé, puis les cases jusqu’au glyphe.',
      'Un intervalle `a..b` s’arrête juste avant `b`.',
      '`0..4` donne 0, 1, 2, 3 : quatre pas. Il en faut cinq.'),
    inverted: room('Le refus d’avancer',
      'Le même programme doit marcher dans les trois couloirs, quelle que soit leur longueur. Pour l’instant, Pavé ne bouge pas.',
      'Dans quel cas Pavé a-t-il le droit d’avancer ?',
      '`while` continue aussi longtemps que sa condition est vraie.',
      'Ici, Pavé n’avance que s’il y a un mur devant. Il faut le contraire : `not`.'),
    misplaced: room('L’escalier aux cristaux',
      'Quatre marches, quatre cristaux. Pavé monte bien l’escalier, mais il ne se baisse qu’une seule fois.',
      'Combien de fois `grab()` est-il exécuté ?',
      'Seul ce qui est entre les accolades est répété.',
      'Fais entrer `grab()` dans la boucle.'),
    endless: room('La ronde sans fin',
      'Pavé doit faire un tour complet, ramasser les cristaux et s’arrêter sur le glyphe de départ. Il ne s’arrête jamais.',
      'Regarde la valeur de `turns` dans l’onglet Variables pendant la ronde.',
      'Une boucle s’arrête quand sa condition devient fausse. Qu’est-ce qui change `turns` ?',
      'Après chaque `turn(right)`, ajoute 1 à `turns`.'),
    shadowed: room('Le compte oublié',
      'Pavé compte les cristaux du couloir pour ouvrir la porte. Il les ramasse tous et annonce pourtant zéro.',
      'Y a-t-il une seule variable `total`, ou deux ?',
      '`let` crée une nouvelle variable. Elle disparaît à la fin de son bloc.',
      'Dans le `if`, enlève `let` pour modifier le `total` du dehors.'),
    greedy: room('Le couloir hésitant',
      'Le couloir tourne à droite, puis à gauche. Pavé prend bien le premier virage et reste coincé au second.',
      'Quelle ligne n’est jamais exécutée ?',
      'Les conditions sont essayées dans l’ordre : la première vraie l’emporte.',
      'La première attrape tous les murs. Précise-la : devant et à gauche.'),
    zero: room('Sous le niveau du sol',
      'Le programme doit désigner la plus haute stèle. Il réussit la première épreuve, mais pas quand tout est sous terre.',
      'Lance la deuxième épreuve : combien de fois `best` change-t-il ?',
      'Aucune stèle ne dépasse 0 dans cette salle. La valeur de départ de `best` est inventée.',
      'Pars d’une vraie valeur : celle de la première stèle.'),
    overflow: room('La stèle de trop',
      'Range les stèles de la plus petite à la plus grande. Le tri commence bien, puis il lit dans le vide.',
      'Quand `i` vaut le dernier rang, que vaut `i + 1` ?',
      'On compare des paires. Avec `n` stèles, il y a `n - 1` paires voisines.',
      'Arrête la boucle intérieure un rang plus tôt.'),
    bisect: room('Les stèles voilées',
      'Les stèles sont triées, mais voilées, et tu n’as droit qu’à quatre lectures. Trouve celle qui porte le nombre cherché.',
      'Regarde `low` et `high` quand il ne reste que deux stèles.',
      'Entre 3 et 4, le milieu est 3. Si `low` prend la valeur 3, rien n’a changé.',
      'La stèle du milieu est trop petite : ce n’est pas elle. Repars juste après.'),
    abyss: room('Le fond du couloir',
      '`explore()` s’appelle elle-même pour compter les pas à ta place. Mais elle plonge avant de regarder où elle est.',
      'Dans l’onglet Variables, regarde la pile d’appels grandir.',
      'Une fonction récursive a besoin d’un cas d’arrêt, vérifié avant de se rappeler.',
      'Déplace `explore()` après le `if`.'),
    detour: room('Le détour',
      'Pavé a juste assez d’huile pour le plus court chemin. Le programme explore bien toute la salle, mais il en ressort par un détour.',
      'Regarde l’ordre dans lequel les cases s’allument. Est-ce de proche en proche ?',
      'Prendre le dernier arrivé, c’est foncer tout droit. Prendre le premier, c’est élargir le cercle.',
      'Il faut une file, pas une pile : retire l’élément de rang 0.'),
    queen: room('La chambre de la reine',
      'Chaque dalle brûle l’huile gravée dessus. Pavé en a juste assez pour le meilleur chemin, et la reine a pondu trois bugs. Tu les connais déjà.',
      'Un bug de borne, une condition à l’envers, une pile prise pour une file.',
      'La première case de la deuxième rangée porte le numéro `w`. Est-elle comptée ?',
      'On veut la plus petite dette, et suivre le chemin en partant de sa fin.'),
  },

  species: {
    fencepost: species('Scarabée du piquet', 'Erreur de borne',
      'Cinq piquets, quatre intervalles. Il se loge partout où l’on confond le nombre d’éléments et le nombre d’écarts.',
      'Déroule la boucle à la main sur un cas minuscule, puis compte les tours.'),
    inverted: species('Punaise à l’envers', 'Condition inversée',
      'Elle vit sur le dos et voit le monde à l’envers : ce qui devait continuer s’arrête, ce qui devait s’arrêter continue.',
      'Lis la condition à voix haute, en français, avec « aussi longtemps que ».'),
    misplaced: species('Bousier égaré', 'Instruction mal placée',
      'Il pousse une ligne juste de l’autre côté d’une accolade. Le code a l’air complet : tout y est, mais pas au bon endroit.',
      'Compte combien de fois chaque ligne s’exécute, pas seulement si elle s’exécute.'),
    endless: species('Iule perpétuel', 'Boucle infinie',
      'Il se mord la queue. Rien dans sa boucle ne rapproche la condition de sa fin.',
      'Cherche ce qui change à chaque tour. Si rien de la condition ne bouge, il est là.'),
    shadowed: species('Phasme homonyme', 'Masquage de variable',
      'Il prend le nom d’une autre et se tient juste devant elle. On croit modifier l’une, on modifie l’autre.',
      'Deux déclarations du même nom dans des blocs emboîtés sont toujours suspectes.'),
    greedy: species('Mante jalouse', 'Cas général avant le cas particulier',
      'Postée en tête des conditions, elle attrape tout ce qui passe. Les cas suivants attendent un tour qui ne vient jamais.',
      'Range les conditions de la plus précise à la plus large, ou rends-les exclusives.'),
    zero: species('Charançon du zéro', 'Mauvaise valeur de départ',
      'Il glisse un zéro inventé parmi de vraies données. Tant qu’elles sont positives, personne ne le remarque.',
      'Teste des nombres négatifs, et une liste d’un seul élément.'),
    overflow: species('Fourmi débordante', 'Dépassement d’indice',
      'Au bout de la file, elle fait un pas de plus. Dans certains langages elle tombe, dans d’autres elle lit la mémoire du voisin.',
      'Pour chaque indice calculé, demande-toi sa plus grande valeur possible.'),
    bisect: species('Capricorne dichotome', 'Intervalle qui ne rétrécit plus',
      'Il coupe tout en deux, jusqu’au moment où il ne reste que deux éléments. Là, il tourne en rond.',
      'Déroule la recherche sur deux éléments. Chaque tour doit en éliminer au moins un.'),
    abyss: species('Luciole abyssale', 'Récursion sans fond',
      'Elle s’appelle elle-même dans le noir, de plus en plus bas. Son cas d’arrêt existe, mais elle ne l’atteint pas.',
      'Le cas d’arrêt vient avant l’appel récursif, et chaque appel doit s’en rapprocher.'),
    detour: species('Noctuelle confuse', 'Mauvaise structure de données',
      'Elle prend une pile pour une file. Le programme trouve bien une réponse, mais pas la meilleure.',
      'Une file explore en cercles, une pile fonce tout droit. Regarde l’ordre de visite.'),
    queen: species('La reine', 'Trois bugs à la fois',
      'Corriger le premier ne change rien à l’écran, et c’est ainsi qu’elle décourage. Il faut avancer sans preuve visible.',
      'Isole chaque morceau et vérifie ses valeurs intermédiaires avant de passer au suivant.'),
  },
  quality: { intact: 'Spécimen intact', chipped: 'Spécimen ébréché', damaged: 'Spécimen abîmé' },

  spells: {
    forward: 'Pavé fait un pas. Contre un mur, il se cogne et reste sur place.',
    turn: 'Pavé pivote sur place : `left`, `right` ou `back`.',
    wall: 'Vaut `true` si un mur ou une porte fermée bloque ce côté : `ahead`, `left`, `right` ou `back`.',
    arrived: 'Vaut `true` si Pavé est sur le glyphe de sortie.',
    crystal: 'Vaut `true` s’il y a un cristal sous les pieds de Pavé.',
    grab: 'Prend le cristal de cette case.',
    open: 'Ouvre la porte juste devant si le nombre est celui gravé dessus.',
    count: 'Nombre de stèles dans la salle.',
    read: 'Lit le nombre gravé sur la stèle. La première porte le rang 0.',
    swap: 'Échange la place de deux stèles.',
    choose: 'Désigne la stèle à ce rang. C’est la réponse finale.',
    target: 'Le nombre que l’on cherche.',
    start: 'Numéro de la case où se tient Pavé au début.',
    goal: 'Numéro de la case de sortie.',
    tiles: 'Nombre total de cases. Elles sont numérotées rangée par rangée.',
    width: 'Nombre de cases dans une rangée.',
    cost: 'Huile brûlée pour entrer sur cette case.',
    neighbors: 'Liste des cases accessibles en un pas.',
    mark: 'Allume une lueur sur la case, pour suivre l’exploration.',
    go: 'Pavé marche jusqu’à une case voisine.',
    say: 'Pavé dit la valeur à voix haute. Pratique pour enquêter.',
  },

  /** Ce qui interrompt le programme dans une salle. */
  faults: {
    noStone: (index: string, n: number) => note(`Il n’y a pas de stèle ${index}.`, `Il y en a ${n}, numérotées de 0 à ${n - 1}.`),
    noTile: (index: string, n: number) => note(`La case ${index} n’existe pas.`, `Les cases sont numérotées de 0 à ${n - 1}.`),
    noOil: note('La lanterne s’éteint, Pavé n’a plus d’huile.', 'Ce chemin coûte trop cher : il en existe un meilleur.'),
    fell: note('Pavé est tombé dans le vide.'),
    noDoor: note('Il n’y a pas de porte fermée devant Pavé.'),
    wrongDoor: (number: string, door: number) => note(`La porte refuse ${number}.`, `Elle attend le nombre gravé : ${door}.`),
    noReads: (allowed: number) => note('Plus aucune lecture possible.', `Les voiles ne se lèvent que ${allowed} fois dans cette salle.`),
    tooFar: (from: number, to: number) => note(`Pavé ne peut pas aller de la case ${from} à la case ${to}.`, '`go` n’accepte qu’une case voisine, sans mur entre les deux.'),
  },
  /** Ce qui manque quand le programme va au bout sans réussir. */
  verdicts: {
    unsorted: (larger: string, smaller: string) => note('Les stèles ne sont pas rangées.', `${larger} est encore avant ${smaller}.`),
    noChoice: note('Aucune stèle n’a été choisie.'),
    wrongStone: (index: number, found: string, wanted: string) => note('Ce n’est pas la bonne stèle.', `La stèle ${index} porte ${found}, il fallait trouver ${wanted}.`),
    notThere: (steps: number) => note('Pavé n’est pas sur le glyphe.', steps > 0 ? `Il s’est arrêté à ${steps} case${s(steps)} de la sortie.` : undefined),
    crystalsLeft: (n: number) => note(n > 1 ? `Il reste ${n} cristaux.` : 'Il reste un cristal.', 'Pavé est sorti sans tout ramasser.'),
  },

  app: {
    noWebGL: 'Le donjon a besoin de WebGL 2 pour s’afficher. Active l’accélération matérielle du navigateur, puis recharge la page.',
    mute: 'Couper le son', unmute: 'Activer le son',
  },
  title: {
    pitch: 'Chaque salle est un programme. Chaque programme cache un insecte. Observe-le à l’œuvre, corrige la bonne ligne et épingle-le dans ta collection.',
    start: 'Descendre', resume: (title: string) => `Reprendre : ${title}`, map: 'Voir le donjon', collection: 'Voir ma collection complète',
    demo: 'Ce programme tourne derrière ce texte. Pourquoi ne s’arrête-t-il jamais ?',
    version: 'Version',
  },
  map: {
    floors: 'Étages', collection: 'Collection',
    openAll: 'Ouvrir tous les étages', closeAll: 'Refermer les étages', openShort: 'Tout ouvrir', closeShort: 'Refermer',
    atLarge: 'Bug en liberté', locked: 'Capture deux bugs à l’étage du dessus',
    caught: {
      intact: (name: string) => `${name}, intact${feminine(name)}`,
      chipped: (name: string) => `${name}, ébréché${feminine(name)}`,
      damaged: (name: string) => `${name}, abîmé${feminine(name)}`,
    },
    progress: (n: number, total: number) => `${n} bug${s(n)} capturé${s(n)} sur ${total}`,
  },
  room: {
    leave: 'Remonter',
    trials: 'Épreuves', trial: (n: number) => `Épreuve ${n}`, passed: ', réussie', failed: ', échouée',
    hint: 'Demander un indice', nextHint: 'Un indice plus précis',
    hideHints: 'Masquer les indices', showHints: (n: number) => `Revoir les indices (${n})`,
    crystals: 'Cristaux', oil: 'Huile', target: 'Nombre cherché', reads: 'Lectures restantes',
    notAll: (passed: number, failing: number) => `Épreuve ${passed} réussie, mais pas l’épreuve ${failing}.`,
    sameProgram: 'Le même programme doit convenir à toutes les salles.', seeTrial: (n: number) => `Voir l’épreuve ${n}`,
    run: 'Lancer', rerun: 'Relancer', pause: 'Pause', resume: 'Continuer',
    back: 'Reculer d’un pas', backKey: 'Reculer d’un pas (flèche gauche)', forward: 'Avancer d’un pas', forwardKey: 'Avancer d’un pas (flèche droite)',
    timeline: 'Remonter le temps', step: (n: number, last: number) => `Pas ${n} sur ${last}`, speed: 'Vitesse',
  },
  editor: {
    label: 'Programme de la salle',
    fixable: (par: number) => `Réparable en ${edits(par)}`,
    patch: (n: number, par: number) => `${edits(n)}, ${par} ${par > 1 ? 'suffisent' : 'suffit'}`,
    patchHelp: 'Mots et symboles ajoutés, enlevés ou remplacés. Moins il y en a, mieux l’insecte est conservé.',
    reset: 'Tout annuler', line: (n: number) => `Ligne ${n}`,
    typed: (name: string, type: string) => `${name} : ${type}`, returns: (type: string) => `Renvoie : ${type}.`,
    global: 'Variable du programme, visible partout.', local: 'Variable locale à ce bloc.',
  },
  inspector: {
    label: 'Inspecteur', variables: 'Variables', spells: 'Sorts', compiler: 'Compilateur',
    idle: 'Lance le programme : la valeur de chaque variable s’affichera ici, pas après pas.',
    program: 'programme', call: (n: number) => `appel ${n}`, noVariable: 'aucune variable', said: 'Pavé a dit',
    standard: 'Listes et nombres', memoTitle: 'Aide-mémoire d’Elytra',
    memo: `let x = 3               # créer une variable
x = x + 1               # la modifier (ou x += 1)
if x > 3 { … } else { … }
while x < 9 { … }
for i in 0..5 { … }     # 0, 1, 2, 3, 4
for v in list { … }
function double(n) { return n * 2 }
and  or  not  ==  !=
break                   # quitter la boucle
continue                # passer au tour suivant`,
    stages: 'Étapes de compilation', tokens: 'Jetons', tree: 'Arbre', bytecode: 'Bytecode',
    noBytecode: 'Le bytecode apparaît quand le programme n’a plus d’erreur.',
    stack: 'Pile', empty: 'vide', cycles: (n: number) => `${n} instructions exécutées`, bytes: (n: number) => `${n} octets`,
  },
  victory: {
    intact: (n: number) => `${edits(n)}, on ne peut guère faire plus léger.`,
    heavy: (n: number, par: number) => `${edits(n)}, alors que ${par} ${par > 1 ? 'suffisaient' : 'suffisait'}. Recommence avec une main plus légère pour l’avoir intact.`,
    cycles: (n: number) => `${n} instructions exécutées à l’épreuve la plus longue.`,
    next: 'Salle suivante', collection: 'Voir la collection complète', stay: 'Rester ici',
  },
  /** La fenêtre qui donne le lien d'une partie. */
  share: {
    open: 'Sauvegarder ma partie', openShort: 'Sauver',
    title: 'Sauvegarder ma partie',
    about: 'Ce navigateur garde déjà ta partie. Pour la continuer ailleurs, copie ce lien ou scanne ce code avec un autre appareil.',
    contents: (bugs: number, programs: number) =>
      `Le lien contient ${[bugs > 0 && `${bugs} bug${s(bugs)} capturé${s(bugs)}`, programs > 0 && `${programs} programme${s(programs)}`].filter(Boolean).join(' et ')}.`,
    snapshot: 'Il garde ta partie telle qu’elle est maintenant. Si tu avances encore, refais-en un.',
    link: 'Lien de ta partie', copy: 'Copier le lien', copied: 'Lien copié',
    copyFailed: 'Le navigateur a refusé la copie. Le lien est sélectionné, copie-le toi-même.',
    qr: 'QR code de ta partie',
    qrPartial: 'Tes programmes sont trop longs pour le code, qui n’emporte que tes bugs. Le lien, lui, contient tout.',
    linkPartial: 'Tes programmes sont trop longs pour un lien, qui n’emporte que tes bugs.',
    close: 'Fermer',
  },
  /** À l'ouverture d'un lien. */
  restore: {
    title: 'Reprendre cette partie ?', nothingNew: 'Rien de nouveau',
    joins: 'Elle s’ajoute à la tienne. Dans chaque salle, le meilleur résultat est gardé.',
    replaces: (rooms: string) => `Un meilleur programme remplacera le tien dans : ${rooms}.`,
    already: 'Ta partie contient déjà tout ce qu’il y a dans ce lien.',
    accept: 'Reprendre la partie', add: 'Ajouter à ma partie', refuse: 'Non merci', close: 'Continuer',
    unreadable: 'Lien illisible', retry: 'Il en manque sûrement un morceau. Copie-le en entier, ou refais-en un depuis l’autre appareil.',
  },
  collection: {
    title: 'Collection',
    count: (n: number, total: number) =>
      n === 0 ? 'Le cadre est vide. Répare une salle pour y épingler ton premier bug.'
      : n === total ? 'Les douze espèces du donjon sont là.' : `${n} espèce${s(n)} sur ${total}.`,
    leave: 'Retour au donjon',
    emptySlot: (title: string) => `Emplacement vide, salle ${title}`, empty: 'Emplacement vide',
    lives: (title: string, floor: string) => `Cette espèce vit dans la salle « ${title} », étage « ${floor} ».`,
    spot: 'Pour le repérer',
    /** `par` est absent quand le spécimen est intact : il n'y a rien à améliorer. */
    caught: (n: number, par: number | null, floor: string, title: string) =>
      `${edits(n)}${par === null ? '.' : `, ${par} ${par > 1 ? 'suffisent' : 'suffit'}.`} Capturé dans ${lower(floor)}, salle « ${title} ».`,
    again: 'Retourner dans cette salle', hunt: 'Aller la chercher', locked: 'Étage encore fermé',
  },
}
