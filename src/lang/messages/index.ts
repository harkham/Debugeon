import { en } from './en'
import type { fr } from './fr'

/**
 * Tout ce que le langage dit au joueur, dans une langue. Le code, lui, est le même partout :
 * mots réservés, fonctions et valeurs ne se traduisent pas.
 */
export type Messages = typeof fr

/** Messages de la langue en cours. Du lexer à la VM, tout le langage les lit ici. */
export let messages: Messages = en
export function speak(next: Messages) {
  messages = next
}
