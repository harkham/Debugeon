# Contribuer

Il faut Node 22.18 ou plus récent, et [pnpm](https://pnpm.io).

```sh
pnpm install    # installe aussi le hook qui contrôle les messages de commit
pnpm dev        # le jeu, sur http://localhost:5173
pnpm test       # langage, salles, lecteur et traductions
pnpm build      # types, puis version statique dans dist/
```

## Messages de commit

Le prochain numéro de version se calcule à partir des messages de commit. Ils suivent donc [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/) :

```
type(portée): ce qui change, en minuscules
```

| Message | Après 0.4.2 | Après 1.4.2 |
| --- | --- | --- |
| `fix: corrige la porte du troisième étage` | 0.4.3 | 1.4.3 |
| `perf(scene): dessine moins d'ombres` | 0.4.3 | 1.4.3 |
| `feat(parser): accepte les listes vides` | 0.5.0 | 1.5.0 |
| `feat!: renomme le mot-clé let en var` | 0.5.0 | 2.0.0 |
| `docs:` `test:` `refactor:` `build:` `ci:` `chore:` | aucune version | aucune version |

Une ligne qui commence par `BREAKING CHANGE:` à la fin du message a le même effet que le point d'exclamation. Avant la 1.0.0, un changement cassant n'augmente que le numéro du milieu.

Un hook Git refuse les autres messages. Sur une PR, la CI contrôle chaque commit, et aussi le titre : « Squash and merge » en fait le message du commit.

## Sortir une version

Personne ne modifie un numéro ni ne crée un tag à la main. [release-please](https://github.com/googleapis/release-please) s'en charge.

1. Les changements arrivent sur `main`, et les tests passent.
2. S'ils réussissent, une PR « chore(main): release 0.11.0 » s'ouvre, ou se met à jour. Elle contient le nouveau numéro dans `package.json` et la nouvelle section de `CHANGELOG.md`.
3. Elle peut attendre. Chaque changement qui arrive sur `main` s'y ajoute.
4. La fusionner, c'est décider de publier. Les tests repassent, puis le tag `v0.11.0` et la release GitHub sont créés, et <https://harkham.github.io/Debugeon/> se met à jour.

Le numéro n'est écrit que dans `package.json`. Le build l'y lit et l'affiche en bas de l'écran titre, avec le début du commit.

Pour choisir la prochaine version, ajoute `Release-As: 0.11.0` dans le corps d'un commit.

Sur la PR de version, les contrôles attendent un clic sur « Approve workflows to run », car c'est un workflow qui l'a ouverte. Ils sont facultatifs : les mêmes passent sur `main` après la fusion, avant toute publication.

## Réglages GitHub, une fois pour toutes

- **Settings > Actions > General > Workflow permissions** : coche « Allow GitHub Actions to create and approve pull requests ». Sans cela, l'étape 2 échoue.
- Pour mettre chaque version en ligne avec GitHub Pages :
  - **Settings > Pages > Source** : choisis « GitHub Actions » ;
  - **Settings > Secrets and variables > Actions > Variables** : ajoute `DEPLOY_PAGES` avec la valeur `true`. Sans elle, rien n'est mis en ligne.
  - Pour publier `main` entre deux versions, lance le workflow « Version » à la main depuis l'onglet Actions.
