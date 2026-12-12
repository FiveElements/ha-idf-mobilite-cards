# Politique de sécurité

## Versions suivies

Seule la dernière version publiée reçoit des correctifs. Les cartes sont un
seul fichier JavaScript installé par HACS : mettre à jour, c'est la correction.

## Signaler une vulnérabilité

**N'ouvrez pas de ticket public.** Utilisez le signalement privé de GitHub :
onglet **Security** du dépôt, puis **Report a vulnerability**
(<https://github.com/FiveElements/ha-idf-mobilite-cards/security/advisories/new>).
Le rapport n'est visible que des mainteneurs.

Indiquez la version concernée, la carte, et de quoi reproduire — avec des
**valeurs synthétiques uniquement** : ni jeton d'API PRIM, ni adresse
d'instance, ni arrêt qui permettrait de vous localiser.

Un accusé de réception est donné sous une semaine. Le projet est maintenu
bénévolement : aucun délai de correction n'est garanti.

## Ce qui relève de ce dépôt

Les cartes Lovelace : ce qu'elles affichent et ce qu'elles injectent dans la
page. Elles n'appellent aucun service et n'ont accès à aucun jeton ; tout
texte venu de l'intégration (destinations, messages trafic) est échappé par
Lit, et la couleur de ligne n'atteint un attribut `style` qu'après un filtre
hexadécimal strict.

L'interrogation de l'API PRIM, le jeton et le stockage des données relèvent
de l'intégration `idf_mobilite`, et se signalent sur son dépôt.
