import { fr as messages } from '../lang/messages/fr'
import { note } from '../lang/source'

const s = (n: number) => (n > 1 ? 's' : '')
const edits = (n: number) => `${n} retouche${s(n)}`
const floor = (name: string, subject: string) => ({ name, subject })
const lesson = (error: string, spot: string) => ({ error, spot })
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
    floor('La glacière', 'Appeler, répondre, partager'),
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
    swapped: room('Le grand balayage',
      'Pavé doit passer sur chaque case, rangée par rangée. Dans la salle carrée, tout va bien. Dans les autres, il se perd.',
      'Dans la salle carrée, Pavé avance-t-il vraiment rangée par rangée ?',
      'Les valeurs vont aux paramètres dans l’ordre où on les écrit. Leur nom n’y change rien.',
      '`tile` attend la rangée, puis la colonne. Que lui donne `go(tile(column, row))` ?'),
    hasty: room('La réponse trop rapide',
      'Le programme doit désigner la plus haute stèle, celle qu’aucune autre ne dépasse. Il réussit la première épreuve, mais ailleurs il se contente toujours de la première venue.',
      'Pour juger une stèle, à combien d’autres `tallest` la compare-t-elle ?',
      '`return` quitte la fonction tout de suite, même au milieu d’une boucle.',
      'Une seule stèle plus haute suffit à dire non. Pour dire oui, il faut les avoir toutes vues : enlève le `else`.'),
    shared: room('Le fil et la mémoire',
      'Pavé retient les cases déjà vues, et garde un fil pour revenir sur ses pas. Tout va bien jusqu’à la première impasse.',
      'Dans l’onglet Variables, compare `seen` et `trail` après quelques pas.',
      'Donner un second nom à une liste ne la copie pas.',
      '`trail` et `seen` sont la même liste. Donne à `trail` la sienne, qui commence aussi par `start()`.'),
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

  /** Montré une fois la salle résolue : le nom de l'erreur, et comment la repérer ailleurs. */
  lessons: {
    fencepost: lesson('Erreur de borne',
      'Déroule la boucle à la main sur un cas minuscule, puis compte les tours.'),
    inverted: lesson('Condition inversée',
      'Lis la condition à voix haute, en français, avec « aussi longtemps que ».'),
    misplaced: lesson('Instruction mal placée',
      'Compte combien de fois chaque ligne s’exécute, pas seulement si elle s’exécute.'),
    endless: lesson('Boucle infinie',
      'Cherche ce qui change à chaque tour. Si rien de la condition ne bouge, la boucle est sans fin.'),
    shadowed: lesson('Masquage de variable',
      'Deux déclarations du même nom dans des blocs emboîtés sont toujours suspectes.'),
    greedy: lesson('Cas général avant le cas particulier',
      'Range les conditions de la plus précise à la plus large, ou rends-les exclusives.'),
    zero: lesson('Mauvaise valeur de départ',
      'Teste des nombres négatifs, et une liste d’un seul élément.'),
    overflow: lesson('Dépassement d’indice',
      'Pour chaque indice calculé, demande-toi sa plus grande valeur possible.'),
    bisect: lesson('Intervalle qui ne rétrécit plus',
      'Déroule la recherche sur deux éléments. Chaque tour doit en éliminer au moins un.'),
    swapped: lesson('Arguments inversés',
      'À chaque appel, relis les paramètres dans l’ordre. Et teste une salle qui n’est pas carrée.'),
    hasty: lesson('Réponse trop tôt',
      'Dans une boucle, demande-toi si un seul élément suffit pour répondre. Sinon, réponds après la boucle.'),
    shared: lesson('Liste partagée',
      'Quand une liste change toute seule, cherche qui d’autre la tient sous un autre nom.'),
    abyss: lesson('Récursion sans fond',
      'Le cas d’arrêt vient avant l’appel récursif, et chaque appel doit s’en rapprocher.'),
    detour: lesson('Mauvaise structure de données',
      'Une file explore en cercles, une pile fonce tout droit. Regarde l’ordre de visite.'),
    queen: lesson('Trois bugs à la fois',
      'Isole chaque morceau et vérifie ses valeurs intermédiaires avant de passer au suivant.'),
  },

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
    home: 'Accueil', mute: 'Couper le son', unmute: 'Activer le son',
  },
  title: {
    pitch: 'Chaque salle est un programme. Regarde-le tourner, trouve où il se trompe et répare-le avec le moins de retouches possible.',
    start: 'Descendre', resume: (title: string) => `Reprendre : ${title}`, map: 'Voir la carte',
    demo: 'Ce programme tourne derrière ce texte. Pourquoi ne s’arrête-t-il jamais ?',
    version: 'Version',
  },
  map: {
    floors: 'Étages',
    openAll: 'Ouvrir tous les étages', closeAll: 'Refermer les étages',
    unsolved: 'À résoudre', locked: 'Résous deux salles à l’étage du dessus',
    solved: 'Résolue',
    progress: (n: number, total: number) => `${n} salle${s(n)} résolue${s(n)} sur ${total}`,
  },
  /** La fenêtre qui liste toutes les salles. */
  roomList: { open: 'Salles', title: 'Choisir une salle', here: 'Tu es ici', close: 'Fermer' },
  room: {
    map: 'Carte', place: (floor: string, n: number, total: number) => `${floor}, salle ${n} sur ${total}`,
    trials: 'Épreuves', trial: (n: number) => `Épreuve ${n}`, passed: ', réussie', failed: ', échouée',
    hint: 'Demander un indice', nextHint: 'Un indice plus précis',
    hideHints: 'Masquer les indices', showHints: (n: number) => `Revoir les indices (${n})`,
    lesson: 'Relire la leçon', hideLesson: 'Masquer la leçon',
    crystals: 'Cristaux', oil: 'Huile', target: 'Nombre cherché', reads: 'Lectures restantes',
    notAll: (passed: number, failing: number) => `Épreuve ${passed} réussie, mais pas l’épreuve ${failing}.`,
    sameProgram: 'Le même programme doit convenir à toutes les salles.', seeTrial: (n: number) => `Voir l’épreuve ${n}`,
    tooHeavy: 'Trop de retouches.',
    lighten: (n: number, limit: number) => `Le programme marche, mais avec ${edits(n)}. Il en faut ${limit} au plus pour résoudre la salle.`,
    run: 'Lancer', rerun: 'Relancer', pause: 'Pause', resume: 'Continuer',
    back: 'Reculer d’un pas', backKey: 'Reculer d’un pas (flèche gauche)', forward: 'Avancer d’un pas', forwardKey: 'Avancer d’un pas (flèche droite)',
    timeline: 'Remonter le temps', step: (n: number, last: number) => `Pas ${n} sur ${last}`, speed: 'Vitesse',
  },
  editor: {
    label: 'Programme de la salle',
    patch: (n: number, limit: number) => (n === 0 ? `${edits(limit)} au maximum` : `${edits(n)}, ${limit} au maximum`),
    patchHelp: 'Mots et symboles ajoutés, enlevés ou remplacés. Au-delà du maximum, le programme se lance quand même, mais la salle n’est pas résolue.',
    keys: 'Signes du langage', undo: 'Annuler la dernière modification',
    reset: 'Tout annuler', line: (n: number) => `Ligne ${n}`,
    typed: (name: string, type: string) => `${name} : ${type}`, returns: (type: string) => `Renvoie : ${type}.`,
    global: 'Variable du programme, visible partout.', local: 'Variable locale à ce bloc.',
  },
  /** La doc du langage, dont le contenu est dans docs/. */
  guide: { open: 'Doc', about: 'Tout ce que l’on peut écrire en Elytra', close: 'Fermer' },
  inspector: {
    label: 'Inspecteur', variables: 'Variables', spells: 'Sorts', compiler: 'Compilateur',
    idle: 'Lance le programme : la valeur de chaque variable s’affichera ici, pas après pas.',
    program: 'programme', call: (n: number) => `appel ${n}`, noVariable: 'aucune variable', said: 'Pavé a dit',
    standard: 'Listes et nombres', memoTitle: 'Aide-mémoire d’Elytra',
    memo: `let x = 3               # créer une variable
x = x + 1               # la modifier (ou x += 1, ou x++)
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
    title: 'Salle résolue',
    stats: (n: number, cycles: number) => `${edits(n)}, ${cycles} instructions exécutées à l’épreuve la plus longue.`,
    next: 'Salle suivante', map: 'Voir la carte', stay: 'Rester ici',
    floorDone: 'Étage terminé ! Un lien met ta partie à l’abri si ce navigateur l’efface.',
  },
  /** La sortie du donjon, après la dernière salle. */
  ending: {
    leave: 'Sortir du donjon', again: 'Revoir la fin',
    title: 'À l’air libre',
    text: 'La reine est vaincue. Pavé remonte tout le donjon, sa lanterne à la main, et retrouve le jour.',
    program: 'Le dernier programme de Pavé. Il n’y a rien à réparer.',
    learned: 'Les bugs que tu sais repérer',
    all: (total: number) => `Tu as résolu les ${total} salles. Il ne reste plus un seul bug.`,
    missing: (n: number) => (n > 1 ? `Il reste ${n} salles à résoudre.` : 'Il reste une salle à résoudre.'),
  },
  /** La fenêtre qui donne le lien d'une partie. */
  share: {
    open: 'Sauvegarder ma partie', openShort: 'Sauver',
    title: 'Sauvegarder ma partie',
    about: 'Ce navigateur garde déjà ta partie. Pour la continuer ailleurs, copie ce lien ou scanne ce code avec un autre appareil.',
    contents: (rooms: number, programs: number) =>
      `Le lien contient ${[rooms > 0 && `${rooms} salle${s(rooms)} résolue${s(rooms)}`, programs > 0 && `${programs} programme${s(programs)}`].filter(Boolean).join(' et ')}.`,
    snapshot: 'Il garde ta partie telle qu’elle est maintenant. Si tu avances encore, refais-en un.',
    kept: 'Partie enregistrée dans ce navigateur.',
    notKept: 'Ce navigateur n’enregistre pas ta partie. Garde son lien pour ne pas la perdre.',
    link: 'Lien de ta partie', copy: 'Copier le lien', copied: 'Lien copié',
    copyFailed: 'Le navigateur a refusé la copie. Le lien est sélectionné, copie-le toi-même.',
    qr: 'QR code de ta partie',
    qrPartial: 'Tes programmes sont trop longs pour le code, qui n’emporte que tes salles résolues. Le lien, lui, contient tout.',
    linkPartial: 'Tes programmes sont trop longs pour un lien, qui n’emporte que tes salles résolues.',
    close: 'Fermer',
  },
  /** La fenêtre où l'on colle le lien d'une partie. */
  import: {
    open: 'J’ai déjà une partie', title: 'Retrouver ma partie',
    about: 'Colle ici le lien obtenu avec « Sauvegarder ma partie » sur l’autre appareil.',
    accept: 'Continuer', wrong: 'Ce n’est pas le lien d’une partie, ou il en manque un morceau.',
  },
  /** À l'ouverture d'un lien. */
  restore: {
    title: 'Reprendre cette partie ?', nothingNew: 'Rien de nouveau',
    joins: 'Elle s’ajoute à la tienne. Tes salles résolues le restent.',
    replaces: (rooms: string) => `Un meilleur programme remplacera le tien dans : ${rooms}.`,
    already: 'Ta partie contient déjà tout ce qu’il y a dans ce lien.',
    accept: 'Reprendre la partie', add: 'Ajouter à ma partie', refuse: 'Non merci', close: 'Continuer',
    unreadable: 'Lien illisible', retry: 'Il en manque sûrement un morceau. Copie-le en entier, ou refais-en un depuis l’autre appareil.',
  },
}
