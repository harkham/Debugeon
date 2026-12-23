# Contribuer

## Messages de commit

Les messages suivent [Conventional Commits](https://www.conventionalcommits.org/fr/v1.0.0/). Ils décident du prochain numéro et remplissent le changelog.

| Message | Avant la 1.0 | Ensuite |
| --- | --- | --- |
| `fix: corrige la porte du troisième étage` | 0.2.0 → 0.2.1 | 1.4.2 → 1.4.3 |
| `feat(parser): accepte les listes vides` | 0.2.0 → 0.3.0 | 1.4.2 → 1.5.0 |
| `feat!: renomme le mot-clé let en var` | 0.2.0 → 0.3.0 | 1.4.2 → 2.0.0 |

- `perf` et `revert` comptent comme un correctif. `docs`, `style`, `refactor`, `test`, `build`, `ci` et `chore` ne sortent pas de version à eux seuls.
- Un changement cassant peut aussi s'annoncer à la fin du message, sur sa propre ligne : `BREAKING CHANGE: ce qui change`.
- `git revert` écrit `Revert "…"`. Remplace-le par `revert: …`.

Un hook Git refuse les messages mal formés. `pnpm install` l'active dans un clone neuf, `pnpm run prepare` dans un dépôt déjà installé. La CI refait le contrôle sur le titre et les commits de chaque PR, et y lance les tests.

La PR de version, elle, ne les déclenche pas : GitHub n'enchaîne pas les workflows. Les tests repassent donc avant chaque mise en ligne.

## Sortir une version

Le numéro vit dans `package.json`. release-please s'en occupe, ainsi que de `CHANGELOG.md` et des tags : rien ne se modifie à la main.

1. Fusionne tes PR dans `main` en « Squash and merge ».
2. release-please ouvre une PR « chore(main): release X.Y.Z », ou met à jour celle qui existe déjà.
3. Relis-la. Elle peut attendre, elle suivra `main`.
4. Fusionne-la quand tu veux publier : le tag `vX.Y.Z` et la release GitHub sont créés, puis les tests passent et <https://harkham.github.io/Debugeon/> se met à jour.

Si la mise en ligne échoue, relance-la depuis l'onglet Actions avec « Re-run failed jobs ». La version, elle, est déjà sortie.

Le passage en 1.0.0 n'est jamais automatique. Pour le demander, termine un message de commit par la ligne `Release-As: 1.0.0`.

Le jour où le projet reçoit un formateur ou un linter, exclus-en `CHANGELOG.md` et `.release-please-manifest.json`. release-please les écrit à sa façon : le contrôle échouerait sur la PR de version, puis sur `main`.

Le numéro et le commit du build s'affichent en bas de l'écran titre. Un `+` après le commit signale des modifications non commitées.
