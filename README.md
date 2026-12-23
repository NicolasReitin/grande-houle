# Grande Houle

Jeu de surf en 3D dans le navigateur. On prend de la vitesse dans la pente, on décolle sur les crêtes et on enchaîne saltos, vrilles et grabs sur une houle géante, en gardant un œil sur l'aileron qui rôde.

**[Jouer](https://nicolasreitin.github.io/grande-houle/)**

![Le surfeur en plein virage sur la face d'une vague](apercu.jpg)

## Commandes

| Touche | Action |
| --- | --- |
| ← → ou Q D | Tourner, vriller en l'air |
| ↑ ↓ ou Z S | Accélérer ou freiner, salto en l'air |
| Espace | Garder pour charger, relâcher pour sauter |
| E | Grab |
| F | Superman |
| Maj | Turbo, rechargé par les figures |
| P | Pause |
| R | Recommencer |

Le jeu accepte aussi une manette.

### Sur téléphone et tablette

Le jeu se tient à deux pouces, en portrait comme en paysage. Sur l'eau, le surfeur avance tout seul.

| Geste | Sur l'eau | En l'air |
| --- | --- | --- |
| Pouce gauche, posé n'importe où à gauche | Tourner, freiner vers le bas | Vrille sur les côtés, salto vers le haut ou le bas |
| Gros bouton | Saut : garder pour charger, relâcher sur la crête | Grab |
| Petit bouton | Turbo | Superman |

Sur Android, la partie passe en plein écran. Sur iPhone, il faut ajouter la page à l'écran d'accueil (Partager, puis « Sur l'écran d'accueil ») pour jouer sans la barre du navigateur. Une connexion reste nécessaire pour lancer le jeu.

## Le requin

Pendant une session, un requin revient toutes les 15 à 25 secondes.

1. **Alerte :** un bandeau indique le côté et la distance, une flèche suit l'aileron, un battement de cœur accélère.
2. **Signal :** l'aileron plonge et « Esquive ! » s'affiche.
3. **Bond :** il saute là où le surfeur serait en continuant sur sa lancée. Le temps ralentit.

Pour l'éviter : virer franchement, sauter ou lancer le turbo. Une esquive rapporte 400 points (800 de justesse), multipliés par le combo, et recharge le turbo. Se faire croquer coûte 10 secondes et le combo. Il devient plus rapide à chaque passage et attaque parfois deux fois de suite.

La « Balade sans requin » reste tranquille. Pour voir le requin tout de suite, ajouter `?requin` à l'adresse, puis lancer une session.

## Lancer le jeu chez soi

Aucune installation ni compilation : il suffit de servir le dossier.

```bash
python3 -m http.server 8000
```

Puis ouvrir <http://localhost:8000>. Il faut un navigateur récent avec WebGL2 et l'accélération graphique activée ; sur téléphone ou sans carte graphique, le jeu passe tout seul en qualité légère. La netteté s'ajuste ensuite à la puissance de l'appareil.

## Organisation du code

Tout est écrit en JavaScript et en WebGL2, sans bibliothèque. Les images, le surfeur et les sons sont calculés par le code.

| Fichier | Rôle |
| --- | --- |
| `js/maths.js` | Vecteurs et matrices |
| `js/vagues.js` | Formule de la houle, partagée par la physique et l'image |
| `js/surfeur.js` | Corps, planche, squelette et poses |
| `js/requin.js` | Requin : modèle, chasse, bond et alerte |
| `js/shaders.js` | Eau, ciel, peau, requin, embruns et effets de lumière |
| `js/rendu.js` | Dessin de chaque image |
| `js/son.js` | Vent, eau et effets sonores |
| `js/jeu.js` | Physique, figures, score, commandes et caméra |

## Mise en ligne

GitHub Pages publie la branche `main` : chaque `git push` met le site à jour en une minute environ.
