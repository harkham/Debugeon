# Elytra

[Read in English](elytra.md)

Elytra est le langage des programmes de Debugeon. Il est petit : des nombres entiers, des listes, des conditions, des boucles et des fonctions. Cette page le décrit en entier.

Dans les exemples, `say(x)` fait dire une valeur à Pavé, et `# →` montre ce qu’il dit.

## Écrire un programme

- Une instruction par ligne, sans point-virgule.
- Un commentaire commence par `#` et va jusqu’à la fin de la ligne.
- Les blocs s’écrivent entre accolades. L’indentation est libre.
- Les conditions se passent de parenthèses : `if x > 3 { … }`.

## Variables

`let` crée une variable, toujours avec une valeur de départ. Ensuite, on la modifie sans `let`.

```elytra
let x = 3
x = x + 1
x += 10
x -= 2
x++
say(x)  # → 13
```

`x++` ajoute 1 et `x--` enlève 1. Ils s’écrivent seuls sur leur ligne : ce ne sont pas des valeurs, donc `say(x++)` est refusé. Pour les retouches, `x++`, `x += 1` et `x = x + 1` comptent pareil.

Une variable existe du `let` jusqu’à la fin de son bloc. Un `let` dans un bloc intérieur crée une **autre** variable, même si le nom est déjà pris : celle de l’extérieur ne change pas.

```elytra
let x = 1
if true {
  let x = 5
  say(x)  # → 5
}
say(x)  # → 1
```

Deux `let` du même nom dans le même bloc sont une erreur.

## Valeurs et types

| Type | Exemples | À savoir |
| --- | --- | --- |
| nombre | `0`, `-7`, `1_000` | Entiers seulement |
| booléen | `true`, `false` | |
| texte | `"ici"` | Se compare et s’affiche, mais ne se colle pas avec `+` |
| liste | `[1, 2, 3]`, `[]` | Tous les éléments ont le même type |
| direction | `ahead`, `right`, `back`, `left` | Pour `turn` et `wall` |

Les types ne s’écrivent jamais : le compilateur les déduit. Une variable garde le même type toute sa vie, et les erreurs de type sont signalées avant le lancement.

## Opérateurs

Du plus prioritaire au moins prioritaire :

| Opérateurs | Rôle |
| --- | --- |
| `-x` | Opposé |
| `*` `/` `%` | Multiplication, division entière, reste |
| `+` `-` | Addition, soustraction |
| `<` `<=` `>` `>=` | Comparaison de nombres |
| `==` `!=` | Égalité, différence |
| `not` | Contraire |
| `and` | Les deux |
| `or` | Au moins un des deux |

- La division arrondit vers le bas, même pour les négatifs. Le reste a le signe du diviseur.
- `not a == b` se lit `not (a == b)`.
- `and` et `or` ne calculent la partie droite que si elle peut changer le résultat.
- Un seul `=` modifie une variable. Pour comparer, il en faut deux.

```elytra
say(7 / 2)   # → 3
say(-7 / 2)  # → -4
say(-7 % 3)  # → 2
say([1, 2] == [1, 2])  # → true
```

## Conditions

```elytra
let x = 5
if x > 9 {
  say("grand")
} else if x > 3 {
  say("moyen")  # → moyen
} else {
  say("petit")
}
```

La condition doit être un booléen : `if 1 { … }` est refusé. Seule la première branche vraie s’exécute.

## Boucles

`while` recommence aussi longtemps que sa condition est vraie.

```elytra
let n = 3
while n > 0 {
  say(n)  # → 3, 2, 1
  n -= 1
}
```

`for … in a..b` compte de `a` à `b`, **sans atteindre `b`**. Si `b` n’est pas plus grand que `a`, la boucle ne fait aucun tour.

```elytra
for i in 0..4 {
  say(i)  # → 0, 1, 2, 3
}
```

Les deux bornes sont calculées une seule fois, au début. Modifier `i` dans la boucle ne change pas le nombre de tours.

`for … in liste` parcourt les éléments. La taille est relue à chaque tour : un élément ajouté en route est visité lui aussi.

```elytra
for v in [4, 8] {
  say(v)  # → 4, 8
}
```

`break` quitte la boucle, `continue` passe au tour suivant.

```elytra
for i in 0..9 {
  if i == 1 { continue }
  if i == 4 { break }
  say(i)  # → 0, 2, 3
}
```

## Fonctions

```elytra
function double(n) {
  return n * 2
}
say(double(21))  # → 42
```

- Une fonction se définit hors de tout bloc, et peut être appelée avant sa définition.
- Si elle renvoie une valeur, elle doit en renvoyer une sur tous ses chemins. `return` seul la quitte sans rien renvoyer.
- Elle voit ses paramètres et les variables du programme déclarées au-dessus d’elle.
- Elle peut s’appeler elle-même.

```elytra
function factorial(n) {
  if n <= 1 { return 1 }
  return n * factorial(n - 1)
}
say(factorial(5))  # → 120
```

## Listes

Le premier élément a le rang 0, le dernier le rang `size(l) - 1`. Un rang négatif ou trop grand arrête le programme.

```elytra
let l = [5, 6, 7]
l[0] = 1
l[1] += 10
add(l, 9)
say(l)             # → [1, 16, 7, 9]
say(remove(l, 0))  # → 1
say(size(l))       # → 3
```

Une liste n’est pas copiée quand on l’affecte ou qu’on la passe à une fonction : les deux noms désignent la même.

```elytra
let a = [1]
let b = a
add(b, 2)
say(a)  # → [1, 2]
```

Ces fonctions existent dans toutes les salles :

| Appel | Effet |
| --- | --- |
| `size(list)` | Nombre d’éléments de la liste. |
| `add(list, value)` | Ajoute la valeur à la fin de la liste. |
| `remove(list, index)` | Enlève l’élément à ce rang et le renvoie. Le rang 0 est le début de la liste. |
| `list(n, value)` | Crée une liste de `n` fois la même valeur. |
| `contains(list, value)` | Vaut `true` si la valeur est dans la liste. |
| `min(a, b)` | Le plus petit des deux nombres. |
| `max(a, b)` | Le plus grand des deux nombres. |

## Sorts

Les sorts agissent sur la salle. Chaque salle n’en ouvre que quelques-uns, listés dans l’onglet « Sorts ». `say` est disponible partout et accepte plusieurs valeurs.

| Appel | Effet |
| --- | --- |
| `forward()` | Pavé fait un pas. Contre un mur, il se cogne et reste sur place. |
| `turn(left)` | Pavé pivote sur place : `left`, `right` ou `back`. |
| `wall(ahead)` | Vaut `true` si un mur ou une porte fermée bloque ce côté : `ahead`, `left`, `right` ou `back`. |
| `arrived()` | Vaut `true` si Pavé est sur le glyphe de sortie. |
| `crystal()` | Vaut `true` s’il y a un cristal sous les pieds de Pavé. |
| `grab()` | Prend le cristal de cette case. |
| `open(number)` | Ouvre la porte juste devant si le nombre est celui gravé dessus. |
| `count()` | Nombre de stèles dans la salle. |
| `read(index)` | Lit le nombre gravé sur la stèle. La première porte le rang 0. |
| `swap(a, b)` | Échange la place de deux stèles. |
| `choose(index)` | Désigne la stèle à ce rang. C’est la réponse finale. |
| `target()` | Le nombre que l’on cherche. |
| `start()` | Numéro de la case où se tient Pavé au début. |
| `goal()` | Numéro de la case de sortie. |
| `tiles()` | Nombre total de cases. Elles sont numérotées rangée par rangée. |
| `width()` | Nombre de cases dans une rangée. |
| `cost(tile)` | Huile brûlée pour entrer sur cette case. |
| `neighbors(tile)` | Liste des cases accessibles en un pas. |
| `mark(tile)` | Allume une lueur sur la case, pour suivre l’exploration. |
| `go(tile)` | Pavé marche jusqu’à une case voisine. |
| `say(value)` | Pavé dit la valeur à voix haute. Pratique pour enquêter. |

## Ce qui arrête un programme

- Un rang hors d’une liste, ou une division par zéro.
- Une boucle infinie. Si tout redevient exactement comme avant, le jeu la prouve. Sinon, il s’arrête après 60 000 instructions.
- Trop d’appels emboîtés : 48 niveaux, programme compris.
- Une liste de plus de 2 048 éléments.
- Une faute dans la salle, comme tomber dans le vide.

## Mots réservés

`let` `if` `else` `while` `for` `in` `function` `return` `break` `continue` `true` `false` `and` `or` `not`

## Si tu viens d’un autre langage

| Ailleurs | En Elytra |
| --- | --- |
| `var`, `const` | `let` |
| `elif`, `elsif` | `else if` |
| `def`, `fn`, `func` | `function` |
| `foreach` | `for` |
| `&&`, `\|\|`, `!` | `and`, `or`, `not` |
| `True`, `False` | `true`, `false` |
| `;` | un retour à la ligne |
