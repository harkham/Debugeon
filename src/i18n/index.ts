import { speak } from '../lang/messages'
import { en } from './en'
import { fr } from './fr'

export type Texts = typeof fr
export const TEXTS = { en, fr } satisfies Record<string, Texts>
export type Locale = keyof typeof TEXTS
export const LOCALES = Object.keys(TEXTS) as Locale[]

/** Textes de la langue en cours. Un composant passe par `useTexts`, pour être redessiné quand elle change. */
export let t: Texts = en

/** Change la langue du jeu et celle du compilateur, qui vont toujours ensemble. */
export function setTexts(locale: Locale) {
  t = TEXTS[locale]
  speak(t.messages)
}

/** Première langue connue parmi celles du navigateur, l'anglais sinon. */
export function preferred(languages: readonly string[]): Locale {
  const known = languages.map((language) => language.toLowerCase().split('-')[0])
  return known.find((language): language is Locale => LOCALES.includes(language as Locale)) ?? 'en'
}

/** Ce que fait une fonction du langage ou un sort. */
export const docOf = (name: string): string => ({ ...t.messages.builtins, ...t.spells } as Record<string, string>)[name] ?? ''
