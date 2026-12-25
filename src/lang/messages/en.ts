import type { Messages } from '.'
import { code as c, note } from '../source'

const s = (n: number) => (n === 1 ? '' : 's')
const type = (name: string, plural: string, phrase: string) => ({ name, plural, phrase })

export const en: Messages = {
  types: {
    number: type('number', 'numbers', 'a number'),
    boolean: type('boolean', 'booleans', 'a boolean'),
    text: type('text', 'texts', 'text'),
    direction: type('direction', 'directions', 'a direction'),
    list: type('list', 'lists', 'a list'),
    nothing: type('nothing', 'nothing', 'nothing'),
    unknown: type('unknown', 'values', 'a value'),
  },
  of: 'of',

  builtins: {
    size: 'Number of items in the list.',
    add: 'Adds the value to the end of the list.',
    remove: 'Takes out the item at this index and returns it. Index 0 is the start of the list.',
    list: 'Makes a list of `n` copies of the same value.',
    contains: '`true` if the value is in the list.',
    min: 'The smaller of the two numbers.',
    max: 'The larger of the two numbers.',
  },

  tokens: { end: 'the end of the program', line: 'the end of the line', text: 'text', lineBreak: 'a line break' },
  names: { variable: 'the variable’s name', counter: 'the counter’s name', function: 'the function’s name', param: 'a parameter name' },
  places: { cell: 'this item', expression: 'This expression' },

  syntax: {
    numberTooBig: note('This number is too big.'),
    unclosedText: note('This text is never closed.', 'Add a quotation mark `"` at the end of the text.'),
    unknownSymbol: (symbol, instead) => note(`${c(symbol)} doesn’t exist in Elytra.`, instead && `Here, you write ${instead}.`),
    foreignWord: (word, native) => note(`${c(word)} isn’t an Elytra word.`, `Here, you write ${c(native)}.`),

    unexpected: (found) => note(`I wasn’t expecting ${found} here.`, 'One statement per line.'),
    missingName: (name, found, reserved) => note(`I was expecting ${name}, not ${found}.`, reserved && `${c(reserved)} is a reserved word of the language.`),
    missingExpression: (found) => note(`I was expecting a value, not ${found}.`),
    missingValue: (name) => note(`${c(name)} needs a starting value.`, 'For example: `let step = 0`'),
    missingIn: (found) => note(`I was expecting ${c('in')}, not ${found}.`, 'For example: `for i in 0..5 { … }`'),
    missingBlock: (found) => note(`I was expecting an opening brace ${c('{')}, not ${found}.`),
    missingParams: (name) => note('The parameters need parentheses.', `You write: ${c(`function ${name}() { … }`)}`),

    unclosedParams: note('The list of parameters is never closed.'),
    unclosedBlock: note('This brace is never closed.', 'Add a closing brace `}` at the end of the block.'),
    unclosedIndex: note('A closing bracket `]` is missing.'),
    unclosedCall: (name) => note(`${c(`${name}(…)`)} is missing its closing parenthesis.`),
    unclosedList: note('This list is never closed.'),
    unclosedParen: note('A closing parenthesis is missing.'),

    strayBrace: note('This closing brace doesn’t close anything.', 'There is one `}` too many.'),
    strayElse: note('This `else` doesn’t belong to any `if`.', '`else` goes right after the closing brace of an `if`.'),
    nestedFunction: note('A function has to be defined outside any block.', 'Move it to the top level of the program.'),
    notAssignable: note('You can’t assign a value to this expression.', 'To compare, you write `==`.'),
    misplacedStep: (op) => note(`${c(op)} goes right after a variable, on its own line.`, `For example: ${c(`x${op}`)}. It changes the variable, but doesn’t give a value.`),
    singleEqual: note('A single `=` changes a variable, it doesn’t compare.', 'To compare, you write `==`.'),
  },

  checks: {
    alreadyFunction: (name) => note(`${c(name)} is already a function.`, 'Pick another name.'),
    alreadyDeclared: (name) => note(`${c(name)} already exists in this block.`, `To change its value, remove ${c('let')}: ${c(`${name} = …`)}`),
    reservedHere: (name) => note(`${c(name)} is a word reserved by the room.`, 'Pick another name.'),
    unreachable: note('This line is never reached.', 'The statement right above always leaves this block.'),
    forgotten: (comparison) => note('This value is computed, then forgotten.', comparison ? 'To change a variable, you write a single `=`.' : undefined),

    returnOutside: note('`return` only makes sense inside a function.'),
    outsideLoop: (word) => note(`${c(word)} only makes sense inside a loop.`),
    missingReturn: (name) => note(`${c(name)} has to return a value here too.`),
    incompleteReturn: (name) => note(`${c(name)} doesn’t return on every path.`, 'When no condition is true, it ends without a value.'),
    noValue: (what) => note(`${what} doesn’t return anything.`, 'It’s an action, not a value.'),

    unknownName: (name, suggestion) => note(`${c(name)} doesn’t exist here.`, suggestion),
    unknownFunction: (name, suggestion) => note(`There is no function called ${c(name)}.`, suggestion),
    isFunction: (name) => note(`${c(name)} is a function.`, `To call it: ${c(`${name}(…)`)}`),
    foreign: (native) => `In Elytra, you write ${c(native)}.`,
    didYouMean: (name) => `Did you mean ${c(name)}?`,

    arguments: (name, expected, found, usage) =>
      note(`${c(name)} takes ${expected === 0 ? 'no arguments' : `${expected} argument${s(expected)}`}, not ${found}.`, usage && `You write: ${c(usage)}`),
    assign: (place, held, found) => note(`These types don’t match: ${place} holds ${held}, not ${found}.`),
    returns: (name, elsewhere, here) => note(`${c(name)} returns ${elsewhere} elsewhere, but ${here} here.`),
    mixedList: (first, other) => note(`A list can’t mix types: ${first}, then ${other}.`),
    incomparable: (left, right) => note(`You can’t compare ${left} with ${right}.`),
    mismatch: (rule, found, tip) => note(`${rule}, not ${found}.`, tip),
  },
  rules: {
    compound: (op) => `${c(op)} only works on a number`,
    arithmetic: (op) => `${c(op)} works on two numbers`,
    unary: (op, expected) => `${c(op)} works on ${expected}`,
    logical: (op) => `${c(op)} joins two conditions`,
    condition: 'A condition has to be true or false',
    from: 'The start of the range has to be a number',
    to: 'The end of the range has to be a number',
    each: '`for … in` goes through a list or a range',
    eachTip: 'To count from 0 to 4, you write `0..5`.',
    brackets: 'Brackets read from a list',
    index: 'An index is a number',
    argument: (name, expected) => `${c(name)} takes ${expected} here`,
  },

  faults: {
    emptyList: (index) => note(`Index ${index}: this list is empty.`),
    outOfList: (index, n) => note(`Index ${index} is outside the list.`, n === 1 ? 'It holds a single item, at index 0.' : `It holds ${n} items, numbered 0 to ${n - 1}.`),
    listOverflow: (max) => note('This list is overflowing.', `It has gone past ${max} items.`),
    badListSize: (n) => note(`Can’t make a list of ${n} items.`),
    unset: (name) => note(`${c(name)} has no value yet.`, 'The function is called before this variable is declared.'),
    divisionByZero: note('Division by zero.'),
    numberOverflow: note('This calculation goes past the largest possible number.'),
    stackOverflow: (name) => note('The call stack is overflowing.', `${c(name)} keeps calling itself and never reaches its stopping case.`),
    tooLong: note('The program is still running after 60,000 instructions.', 'One of its loops probably never ends.'),
    infinite: (period) => note('Infinite loop, and that’s proven.', `Everything is back exactly as it was ${period} instructions earlier, so it will never stop.`),
  },

  nodes: {
    program: 'Program', block: 'Block', let: 'Declaration', assign: 'Assignment', if: 'Condition',
    while: 'while loop', range: 'for loop', each: 'for loop', function: 'Function',
    return: 'Return', break: 'Break', continue: 'Continue',
    number: 'Number', bool: 'Boolean', text: 'Text', name: 'Name', list: 'List',
    unary: 'Operation', binary: 'Operation', logical: 'Logic', call: 'Call', index: 'Index',
  },

  bytecode: {
    temporary: (slot) => `temporary ${slot}`,
    target: (offset) => `to ${offset}`,
    call: (name, n) => `${name}, ${n} arg${s(n)}`,
    values: (n) => `${n} value${s(n)}`,
  },
  ops: {
    CONST: 'pushes a constant', LIST: 'gathers the top n values into a list', POP: 'drops the top value',
    LOAD: 'pushes a local variable', STORE: 'stores the top value in a local variable',
    LOADG: 'pushes a global variable', STOREG: 'stores the top value in a global variable',
    ADD: 'adds', SUB: 'subtracts', MUL: 'multiplies', DIV: 'divides, rounding down', MOD: 'remainder of the division',
    NEG: 'flips the sign', NOT: 'swaps true and false',
    EQ: 'equal?', NE: 'different?', LT: 'smaller?', LE: 'smaller or equal?', GT: 'larger?', GE: 'larger or equal?',
    INDEX: 'reads a list item', SETINDEX: 'writes a list item', DUP2: 'duplicates the top two values',
    LEN: 'size of the list', INC: 'adds 1 to a local variable',
    JUMP: 'jumps forward', JUMPF: 'jumps if false', ANDJ: 'jumps if false, otherwise pops (and)', ORJ: 'jumps if true, otherwise pops (or)',
    LOOP: 'goes back to the start of the loop',
    CALL: 'calls a function of the program', HOST: 'calls a spell', RET: 'hands control back to the caller', HALT: 'end of the program',
  },
}
