import { fragments } from '../lang/source'

/** Phrase où le code cité, entre accents graves, s'affiche comme du code. */
export const Prose = ({ children }: { children: string }) =>
  fragments(children).map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part))
