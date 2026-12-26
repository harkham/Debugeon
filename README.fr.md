<img src="assets/icon.svg" width="72" height="72" alt="">

# Debugeon

**[Jouer dans le navigateur](https://harkham.github.io/Debugeon/)** · [Read in English](README.md)

Un jeu de réflexion où chaque salle est un programme buggé. Pavé, un petit golem, exécute le programme sous tes yeux. À toi de voir où il se trompe, et de le réparer avec le moins de retouches possible.

Les programmes sont écrits en **Elytra**, un langage créé pour le jeu, avec son propre compilateur et sa propre machine virtuelle. La [doc du langage](docs/elytra.fr.md) le décrit en entier.

```
let turns = 0
while turns < 4 {
  forward()
  if crystal() { grab() }
  if wall(ahead) {
    turn(right)       # il manque quelque chose ici
  }
}
```

Le jeu parle français et anglais. Il suit la langue du navigateur, et un bouton la change à tout moment. Le code, lui, reste en anglais.

## Lancer le jeu

```sh
pnpm install
pnpm dev        # serveur de développement
pnpm test       # langage, salles, lecteur et traductions
pnpm build      # version statique dans dist/
```

Il faut un navigateur récent avec WebGL 2. La progression est gardée dans le navigateur. Pour l'emporter sur un autre appareil, « Sauvegarder ma partie », sur la carte, donne un lien et un QR code : ni compte, ni serveur. Ouvre-le là-bas, ou colle-le dans « J'ai déjà une partie », sur l'accueil.

## Le jeu

Quinze salles sur cinq étages, une famille de bugs par salle : borne fausse, condition inversée, boucle infinie, masquage de variable, recherche dichotomique qui ne rétrécit plus, arguments inversés, pile prise pour une file… La dernière en cache trois.

- **Plusieurs épreuves par salle.** Le même programme doit réussir dans des salles différentes : écrire la réponse en dur ne marche pas.
- **Peu de retouches, sinon ça ne compte pas.** Le jeu compte les jetons modifiés, et chaque salle fixe un maximum. Au-delà, le programme se lance quand même, pour enquêter, mais la salle n'est pas résolue.
- **Deux salles résolues ouvrent l'étage suivant**, pour ne jamais rester bloqué sur une salle.

Raccourcis : `Cmd/Ctrl + Entrée` lance, `Espace` met en pause, `←` et `→` avancent pas à pas. Un clic sur un numéro de ligne pose un point d'arrêt.

## Sous le capot

```
source ─ lexer ─ parser ─ types ─ bytecode ─ VM ─ trace ─ lecteur ─ scène 3D
```

| Dossier | Rôle |
| --- | --- |
| `src/lang` | Elytra. Aucune dépendance, ne sait rien du jeu. |
| `src/game` | Monde, salles, exécution, limite de retouches, progression. |
| `src/scene` | Rendu Three.js, entièrement procédural : aucun modèle ni texture importés. |
| `src/ui` | React et CodeMirror : éditeur, débogueur, carte. |
| `src/i18n` | Tous les textes du jeu, un fichier par langue. |

Quelques points qui valent le détour :

- **Parser** (`parser.ts`) : algorithme de Pratt, reprise après erreur, et messages qui reconnaissent les réflexes d'autres langages (`elif`, `&&`, `=` dans une condition).
- **Types** (`checker.ts`) : inférence par unification. On n'écrit jamais un type, mais `add([1], true)` est refusé avant l'exécution.
- **Boucles infinies prouvées** (`vm.ts`) : la VM et la salle sont déterministes. Si l'état complet se répète à l'identique au même endroit, la boucle ne peut pas finir. Le jeu l'annonce comme une preuve, avec la période. Les boucles qui divergent sans se répéter sont arrêtées par une limite d'instructions.
- **Voyage dans le temps** (`runner.ts`, `player.ts`) : l'exécution est calculée d'un coup et enregistrée. La scène se déduit de deux nombres, le pas et son avancement, ce qui permet de défiler dans les deux sens.
- **Retouches** (`patch.ts`) : distance d'édition entre deux suites de jetons. Espaces et commentaires ne comptent pas, et `x = x + 1` pèse autant que `x += 1` ou `x++`.
- **Une partie dans un lien** (`save.ts`) : seules les lignes modifiées sont écrites, puis compressées. Une partie terminée, programmes compris, tient en 640 caractères environ. Elle se place après le `#`, donc n'arrive jamais au serveur. Un lien peut venir de n'importe qui : il est vérifié, sa taille est limitée, et rien n'est ajouté sans accord.
- **Inspecteur** : l'onglet Compilateur montre les jetons, l'arbre et le bytecode. Survoler un élément éclaire le code dont il vient.

## Ajouter une salle ou une langue

Une salle est un objet dans `src/game/rooms.ts` : des plans en texte, un programme buggé et sa réparation, qui fixe le nombre maximal de retouches. Son titre, sa consigne, ses indices et sa leçon s'écrivent dans chaque fichier de `src/i18n`. Les tests vérifient que le programme livré échoue, que la réparation réussit toutes les épreuves, que le compilateur ne trahit pas le bug et que les textes ne citent que du code qui existe.

Une langue, c'est un fichier dans `src/i18n` pour le jeu et un dans `src/lang/messages` pour le compilateur. TypeScript signale tout texte manquant.

[CONTRIBUTING.md](CONTRIBUTING.md) décrit les messages de commit et la sortie des versions.
