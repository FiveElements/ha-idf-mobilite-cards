# Le style IDFM

Les cartes reprennent les codes de la signalétique d'Île-de-France
Mobilités : le bleu nuit des écrans en station, le jaune des temps
d'attente, et des indices de ligne dont la **forme** dit le mode.

## Pictogrammes

![Les quatre formes d'indice de ligne](assets/pictogrammes.svg)

*Illustration synthétique ; les couleurs sont des exemples.*

Chaque ligne est précédée d'un **pictogramme de mode**, carré (rond pour le
métro) : « M », « RER », « T », ou une icône pour le train, le bus et le
transport par câble. Il est bleu nuit `#141B4D` à lettres blanches sur fond
clair (thème `light`), et blanc à lettres bleu nuit sur l'écran en station
(thème `dark`), comme sur les écrans IDFM.

| Mode | Indice de ligne |
| --- | --- |
| Métro | Rond, couleur de la ligne |
| RER, train | Carré arrondi ; seule la lettre figure dans le cartouche (« RER B » et « Transilien L » deviennent « B » et « L ») |
| Tramway | Fond blanc, barres de la couleur de la ligne en haut et en bas |
| Bus, autres | Rectangle |

La couleur et la couleur de texte de chaque ligne viennent de l'intégration
(référentiel IDFM). Une valeur qui n'est pas un hexadécimal strict est
remplacée par un gris neutre. Sans couleur de texte valide, l'indice s'écrit
en noir ou en blanc, celui qui contraste le plus avec la couleur de la ligne.

Les couples officiels de certaines lignes (blanc sur orange ou sur vert
clair) restent sous le contraste de 4,5:1 : c'est l'identité de la ligne, que
les cartes reproduisent telle quelle. Chaque pictogramme porte aussi son nom
en clair pour les lecteurs d'écran (« Métro ligne 14 »).

## Thèmes

| `theme` | Rendu |
| --- | --- |
| `dark` (défaut) | Écran en station : fond bleu nuit, temps en jaune `#FFCD00` |
| `light` | Application : fond blanc, textes bleu nuit |
| `ha` | Suit le thème de Home Assistant (variables CSS du thème actif) |

Les couleurs d'état sont communes aux trois thèmes : vert pour le trafic
normal, bleu pour l'information, orange pour la perturbation et le retard,
rouge pour l'interruption. Le thème `light` prend un orange et un vert plus
sombres, qui atteignent 3:1 sur fond blanc. Le thème `ha` écrit les temps
d'attente et le contour de focus dans la couleur du texte du thème : le bleu
primaire par défaut de Home Assistant n'atteint pas 3:1 sur une carte
blanche.

## Lecteurs d'écran

Les cartes déclarent leur langue (`lang="fr"`), pour qu'une interface
anglaise ne lise pas « Trafic perturbé » avec la phonétique anglaise. Ce que
l'apparence seule dit est doublé d'un texte lu : « horaire théorique »,
« 3 min de retard, prévu à 08:05 », « Voie 2 », « horaire inconnu ». Une zone
d'annonce discrète lit l'état du trafic de chaque arrêt quand il change,
jamais les horaires.

## Animation

« À quai » et « À l'approche » pulsent, comme sur les écrans : l'opacité
descend à 40 % sans que le texte disparaisse, quatre fois (moins de cinq
secondes, critère WCAG 2.2.2), puis le texte reste fixe. Rien ne bouge quand
le système demande de réduire les animations (`prefers-reduced-motion`).
