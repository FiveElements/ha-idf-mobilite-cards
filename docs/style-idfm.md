# Le style IDFM

Les cartes reprennent les codes de la signalétique d'Île-de-France
Mobilités : le bleu nuit des écrans en station, le jaune des temps
d'attente, et des indices de ligne dont la **forme** dit le mode.

## Pictogrammes

![Les quatre formes d'indice de ligne](assets/pictogrammes.svg)

*Illustration synthétique ; les couleurs sont des exemples.*

Chaque ligne est précédée d'un **pictogramme de mode**, carré bleu nuit
`#141B4D` (rond pour le métro) : « M », « RER », « T », ou une icône pour le
train, le bus et le transport par câble.

| Mode | Indice de ligne |
| --- | --- |
| Métro | Rond, couleur de la ligne |
| RER, train | Carré arrondi ; le préfixe « RER » est retiré de l'indice |
| Tramway | Fond blanc, barres de la couleur de la ligne en haut et en bas |
| Bus, autres | Rectangle |

La couleur et la couleur de texte de chaque ligne viennent de l'intégration
(référentiel IDFM). Une valeur qui n'est pas un hexadécimal strict est
remplacée par un gris neutre.

## Thèmes

| `theme` | Rendu |
| --- | --- |
| `dark` (défaut) | Écran en station : fond bleu nuit, temps en jaune `#FFCD00` |
| `light` | Application : fond blanc, textes bleu nuit |
| `ha` | Suit le thème de Home Assistant (variables CSS du thème actif) |

Les couleurs d'état sont communes aux trois thèmes : vert pour le trafic
normal, bleu pour l'information, orange pour la perturbation et le retard,
rouge pour l'interruption.

## Animation

« À quai » et « À l'approche » clignotent, comme sur les écrans. Le
clignotement est désactivé quand le système demande de réduire les
animations (`prefers-reduced-motion`).
