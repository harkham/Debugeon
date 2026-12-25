import type { Node } from '../ast'
import type { NATIVES } from '../builtins'
import type { OpName } from '../bytecode'
import { code as c, note } from '../source'

const s = (n: number) => (n > 1 ? 's' : '')
const type = (name: string, plural: string, phrase: string) => ({ name, plural, phrase })

export const fr = {
  types: {
    number: type('nombre', 'nombres', 'un nombre'),
    boolean: type('booléen', 'booléens', 'un booléen'),
    text: type('texte', 'textes', 'un texte'),
    direction: type('direction', 'directions', 'une direction'),
    list: type('liste', 'listes', 'une liste'),
    nothing: type('rien', 'rien', 'rien'),
    unknown: type('inconnu', 'valeurs', 'une valeur'),
  },
  /** « liste de nombres » */
  of: 'de',

  builtins: {
    size: 'Nombre d’éléments de la liste.',
    add: 'Ajoute la valeur à la fin de la liste.',
    remove: 'Enlève l’élément à ce rang et le renvoie. Le rang 0 est le début de la liste.',
    list: 'Crée une liste de `n` fois la même valeur.',
    contains: 'Vaut `true` si la valeur est dans la liste.',
    min: 'Le plus petit des deux nombres.',
    max: 'Le plus grand des deux nombres.',
  } satisfies Record<keyof typeof NATIVES, string>,

  /** Ce que le parseur a trouvé, quand ce n'est pas un morceau de code à citer. */
  tokens: { end: 'la fin du programme', line: 'une fin de ligne', text: 'un texte', lineBreak: 'un retour à la ligne' },
  /** Ce que le parseur attendait. */
  names: {
    variable: 'le nom de la variable', counter: 'le nom du compteur', function: 'le nom de la fonction', param: 'un nom de paramètre',
  },
  places: { cell: 'cette case', expression: 'Cette expression' },

  syntax: {
    numberTooBig: note('Ce nombre est trop grand.'),
    unclosedText: note('Ce texte n’est jamais refermé.', 'Ajoute un guillemet `"` à la fin du texte.'),
    unknownSymbol: (symbol: string, instead?: string) => note(`${c(symbol)} n’existe pas en Elytra.`, instead && `Ici, on écrit ${instead}.`),
    foreignWord: (word: string, native: string) => note(`${c(word)} n’est pas un mot d’Elytra.`, `Ici, on écrit ${c(native)}.`),

    unexpected: (found: string) => note(`Je n’attendais pas ${found} ici.`, 'Une instruction par ligne.'),
    missingName: (name: string, found: string, reserved?: string) =>
      note(`J’attendais ${name}, pas ${found}.`, reserved && `${c(reserved)} est un mot réservé du langage.`),
    missingExpression: (found: string) => note(`J’attendais une valeur, pas ${found}.`),
    missingValue: (name: string) => note(`Il manque une valeur de départ à ${c(name)}.`, 'On écrit par exemple : `let step = 0`'),
    missingIn: (found: string) => note(`J’attendais ${c('in')}, pas ${found}.`, 'On écrit par exemple : `for i in 0..5 { … }`'),
    missingBlock: (found: string) => note(`J’attendais une accolade ${c('{')}, pas ${found}.`),
    missingParams: (name: string) => note('Il manque les parenthèses des paramètres.', `On écrit : ${c(`function ${name}() { … }`)}`),

    unclosedParams: note('La liste des paramètres n’est pas refermée.'),
    unclosedBlock: note('Cette accolade n’est jamais refermée.', 'Ajoute une accolade `}` à la fin du bloc.'),
    unclosedIndex: note('Il manque un crochet `]`.'),
    unclosedCall: (name: string) => note(`Il manque la parenthèse fermante de ${c(`${name}(…)`)}.`),
    unclosedList: note('Cette liste n’est pas refermée.'),
    unclosedParen: note('Il manque une parenthèse fermante.'),

    strayBrace: note('Cette accolade fermante n’ouvre sur rien.', 'Il y a une accolade `}` de trop.'),
    strayElse: note('Ce `else` n’est rattaché à aucun `if`.', '`else` se place juste après l’accolade fermante d’un `if`.'),
    nestedFunction: note('Une fonction se définit hors de tout bloc.', 'Déplace-la au premier niveau du programme.'),
    notAssignable: note('On ne peut pas affecter une valeur à cette expression.', 'Pour comparer, on écrit `==`.'),
    misplacedStep: (op: string) => note(`${c(op)} s’écrit juste après une variable, seul sur sa ligne.`, `Par exemple : ${c(`x${op}`)}. Il change la variable, mais ne donne pas de valeur.`),
    singleEqual: note('Un seul `=` change une variable, il ne compare pas.', 'Pour comparer, on écrit `==`.'),
  },

  checks: {
    alreadyFunction: (name: string) => note(`${c(name)} est déjà une fonction.`, 'Choisis un autre nom.'),
    alreadyDeclared: (name: string) => note(`${c(name)} existe déjà dans ce bloc.`, `Pour changer sa valeur, enlève ${c('let')} : ${c(`${name} = …`)}`),
    reservedHere: (name: string) => note(`${c(name)} est un mot réservé de la salle.`, 'Choisis un autre nom.'),
    unreachable: note('Cette ligne n’est jamais atteinte.', 'L’instruction juste au-dessus quitte toujours ce bloc.'),
    forgotten: (comparison: boolean) =>
      note('Cette valeur est calculée puis oubliée.', comparison ? 'Pour changer une variable, on écrit un seul `=`.' : undefined),

    returnOutside: note('`return` n’a de sens que dans une fonction.'),
    outsideLoop: (word: string) => note(`${c(word)} n’a de sens que dans une boucle.`),
    missingReturn: (name: string) => note(`${c(name)} doit renvoyer une valeur ici aussi.`),
    incompleteReturn: (name: string) =>
      note(`${c(name)} n’a pas de ${c('return')} sur tous ses chemins.`, 'Quand aucune condition n’est vraie, elle se termine sans valeur.'),
    noValue: (what: string) => note(`${what} ne renvoie rien.`, 'C’est une action, pas une valeur.'),

    unknownName: (name: string, suggestion?: string) => note(`${c(name)} n’existe pas ici.`, suggestion),
    unknownFunction: (name: string, suggestion?: string) => note(`La fonction ${c(name)} n’existe pas.`, suggestion),
    isFunction: (name: string) => note(`${c(name)} est une fonction.`, `Pour l’appeler : ${c(`${name}(…)`)}`),
    foreign: (native: string) => `En Elytra, on écrit ${c(native)}.`,
    didYouMean: (name: string) => `Voulais-tu écrire ${c(name)} ?`,

    arguments: (name: string, expected: number, found: number, usage?: string) =>
      note(`${c(name)} attend ${expected === 0 ? 'aucun argument' : `${expected} argument${s(expected)}`}, pas ${found}.`, usage && `On écrit : ${c(usage)}`),
    assign: (place: string, held: string, found: string) => note(`Ce type ne correspond pas : ${place} contient ${held}, pas ${found}.`),
    returns: (name: string, elsewhere: string, here: string) => note(`${c(name)} renvoie ailleurs ${elsewhere}, ici ${here}.`),
    mixedList: (first: string, other: string) => note(`Une liste ne mélange pas les types : ${first} puis ${other}.`),
    incomparable: (left: string, right: string) => note(`On ne peut pas comparer ${left} et ${right}.`),
    mismatch: (rule: string, found: string, tip?: string) => note(`${rule}, pas ${found}.`, tip),
  },
  /** Débuts de phrase, complétés par `mismatch`. */
  rules: {
    compound: (op: string) => `${c(op)} ne s’applique qu’à un nombre`,
    arithmetic: (op: string) => `${c(op)} s’applique à deux nombres`,
    unary: (op: string, expected: string) => `${c(op)} s’applique à ${expected}`,
    logical: (op: string) => `${c(op)} relie deux conditions`,
    condition: 'Une condition doit être vraie ou fausse',
    from: 'Le début de l’intervalle doit être un nombre',
    to: 'La fin de l’intervalle doit être un nombre',
    each: '`for … in` parcourt une liste ou un intervalle',
    eachTip: 'Pour compter de 0 à 4, on écrit `0..5`.',
    brackets: 'Les crochets lisent une liste',
    index: 'Un indice est un nombre',
    argument: (name: string, expected: string) => `${c(name)} attend ici ${expected}`,
  },

  faults: {
    emptyList: (index: string) => note(`Indice ${index} : cette liste est vide.`),
    outOfList: (index: string, n: number) =>
      note(`Indice ${index} hors de la liste.`, n === 1 ? 'Elle ne contient qu’un élément, au rang 0.' : `Elle contient ${n} éléments, numérotés de 0 à ${n - 1}.`),
    listOverflow: (max: number) => note('Cette liste déborde.', `Elle a dépassé ${max} éléments.`),
    badListSize: (n: string) => note(`Impossible de créer une liste de ${n} éléments.`),
    unset: (name: string) => note(`${c(name)} n’a pas encore de valeur.`, 'La fonction est appelée avant la déclaration de cette variable.'),
    divisionByZero: note('Division par zéro.'),
    numberOverflow: note('Ce calcul dépasse la taille maximale d’un nombre.'),
    stackOverflow: (name: string) => note('La pile d’appels déborde.', `${c(name)} s’appelle encore et encore, sans jamais atteindre son cas d’arrêt.`),
    tooLong: note('Le programme tourne encore après 60 000 instructions.', 'Une boucle ne s’arrête probablement jamais.'),
    infinite: (period: number) =>
      note('Boucle infinie, et c’est prouvé.', `Tout est redevenu exactement comme ${period} instructions plus tôt : ça ne s’arrêtera jamais.`),
  },

  /** Libellés de l'arbre, un par sorte de nœud. */
  nodes: {
    program: 'Programme', block: 'Bloc', let: 'Déclaration', assign: 'Affectation', if: 'Condition',
    while: 'Boucle while', range: 'Boucle for', each: 'Boucle for', function: 'Fonction',
    return: 'Renvoi', break: 'Sortie de boucle', continue: 'Tour suivant',
    number: 'Nombre', bool: 'Booléen', text: 'Texte', name: 'Nom', list: 'Liste',
    unary: 'Opération', binary: 'Opération', logical: 'Logique', call: 'Appel', index: 'Indice',
  } satisfies Record<Exclude<Node['kind'], 'expr'>, string>,

  bytecode: {
    temporary: (slot: number) => `temporaire ${slot}`,
    target: (offset: number) => `vers ${offset}`,
    call: (name: string, n: number) => `${name}, ${n} arg.`,
    values: (n: number) => `${n} valeurs`,
  },
  ops: {
    CONST: 'empile une constante', LIST: 'assemble les n valeurs du sommet en liste', POP: 'jette le sommet',
    LOAD: 'empile une variable locale', STORE: 'range le sommet dans une variable locale',
    LOADG: 'empile une variable globale', STOREG: 'range le sommet dans une variable globale',
    ADD: 'additionne', SUB: 'soustrait', MUL: 'multiplie', DIV: 'divise, arrondi vers le bas', MOD: 'reste de la division',
    NEG: 'change le signe', NOT: 'inverse vrai et faux',
    EQ: 'égal ?', NE: 'différent ?', LT: 'plus petit ?', LE: 'plus petit ou égal ?', GT: 'plus grand ?', GE: 'plus grand ou égal ?',
    INDEX: 'lit une case de liste', SETINDEX: 'écrit une case de liste', DUP2: 'duplique les deux valeurs du sommet',
    LEN: 'taille de la liste', INC: 'ajoute 1 à une variable locale',
    JUMP: 'saute en avant', JUMPF: 'saute si faux', ANDJ: 'saute si faux, sinon dépile (and)', ORJ: 'saute si vrai, sinon dépile (or)',
    LOOP: 'remonte au début de la boucle',
    CALL: 'appelle une fonction du programme', HOST: 'appelle un sort', RET: 'rend la main à l’appelant', HALT: 'fin du programme',
  } satisfies Record<OpName, string>,
}
