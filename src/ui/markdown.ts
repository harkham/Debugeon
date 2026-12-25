/** Le peu de Markdown qu'emploie la doc du langage (docs/). */
export type Block =
  | { kind: 'text'; text: string }
  | { kind: 'code'; source: string }
  | { kind: 'list'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }

export interface Section {
  title: string
  blocks: Block[]
}

const cells = (row: string) => row.slice(1, -1).split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll('\\|', '|'))

function block(text: string): Block {
  const lines = text.split('\n')
  if (text.startsWith('```')) return { kind: 'code', source: lines.slice(1, -1).join('\n') }
  if (text.startsWith('- ')) return { kind: 'list', items: lines.map((line) => line.slice(2)) }
  if (text.startsWith('|')) {
    const [head, , ...rows] = lines.map(cells)
    return { kind: 'table', head, rows }
  }
  return { kind: 'text', text }
}

/** Découpe une page en sections. La première porte le titre de la page et son introduction. */
export function sections(page: string): Section[] {
  return page.trim().split(/^##? /m).slice(1).map((part) => {
    const [title, ...body] = part.split('\n')
    // Un bloc de code peut contenir des lignes vides ; ailleurs, elles séparent les blocs.
    const blocks = body.join('\n').match(/^```[^]*?^```$|^(?!```).+(?:\n.+)*/gm) ?? []
    return { title, blocks: blocks.map(block) }
  })
}
