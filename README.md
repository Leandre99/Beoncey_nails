# Beoncey_nails — site onglerie à domicile

Site vitrine + prise de rendez-vous en ligne. Aucune étape de build : HTML/CSS/JS + fonctions serverless Vercel (`/api`).

- `index.html` : le site public (prestations, palette, réservation)
- `admin.html` : l'espace gérante (rdv, semaine type, jours particuliers, ajout d'un rdv pris par téléphone)
- `js/core.js` : **le fichier à personnaliser** (nom, téléphone, Instagram, prestations, prix, durées, horaires des plages)
- Photos : gratuites (Unsplash), liées dans `css/style.css` (.arch-photo) et dans la section « En images » de `index.html`. À remplacer par les vraies photos de ses clientes et réalisations.

## Mode démo
Tant qu'aucune base n'est branchée, le site fonctionne en **mode démo** : les réservations restent dans le navigateur.
Mot de passe admin démo : `demo`. Parfait pour une première présentation.

## Mise en ligne sur Vercel
1. Mettre ce dossier sur un dépôt GitHub, puis sur vercel.com : **Add New → Project → Import** ce dépôt (aucun réglage, Framework : *Other*).
2. Dans le projet Vercel : **Storage → Create Database → Upstash (Redis)** (gratuit) → *Connect* au projet.
   Cela ajoute automatiquement `KV_REST_API_URL` et `KV_REST_API_TOKEN`.
3. **Settings → Environment Variables** : ajouter `ADMIN_PASSWORD` = un mot de passe solide pour la gérante.
4. **Deployments → Redeploy**. Le bandeau « mode démo » disparaît : les créneaux sont partagés en temps réel.

## Règles de réservation (modifiables dans `js/core.js`)
- Plages : Matin 9h–12h, Après-midi 13h–17h30, Soirée 18h–21h30
- Un créneau toutes les 30 min, 30 min de trajet bloquées entre deux clientes
- Réservation au moins 3h à l'avance, jusqu'à 45 jours
- Un créneau pris disparaît pour tout le monde (verrou côté serveur contre les doubles réservations)

## Hébergement sur Cloudflare Pages (gratuit, usage commercial autorisé)
Le dossier `functions/` contient la même API au format Cloudflare Pages Functions (`/api/state`, `/api/book`, `/api/admin`).
1. dash.cloudflare.com → **Workers & Pages → Create → Pages → Connect to Git** → dépôt `Beoncey_nails`.
2. Réglages de build : Framework **None**, Build command **vide**, Build output directory **`/`**.
3. **Settings → Variables and Secrets** (Production) : `KV_REST_API_URL`, `KV_REST_API_TOKEN` (depuis Upstash) et `ADMIN_PASSWORD`, puis redéployer.
Le site est alors sur `xxx.pages.dev` ; un domaine perso (ex. beonceynails.com) s'ajoute dans **Custom domains**.

## Boutique (produits + commandes)

- Les produits (nom, prix, stock, photo) se gèrent dans **Espace gérante → Produits**. Prix à 0 = « Bientôt » sur le site.
- Une commande réserve le stock tout de suite. La cliente paie par MoMo (numéro dans `CONFIG.momo`, `js/core.js`) et envoie la capture sur WhatsApp.
- **Espace gérante → Commandes** : marquer « Payée », « Livrée » ou « Annuler » (le stock est remis).
- Frais de livraison : `CONFIG.deliveryFee` (1 000 F). Option gratuite : « À mon rendez-vous ».
- La logique des routes `/api` est commune à Vercel (`api/`), Cloudflare (`functions/`) et au mode démo : `js/api.js`.

## Notifications Telegram (gratuit)

1. Dans Telegram, écrire à **@BotFather** → `/newbot` → choisir un nom et un identifiant finissant par `bot`. BotFather donne une **clé** (token).
2. Vercel → projet → **Settings → Environment Variables** → ajouter `TELEGRAM_BOT_TOKEN` = la clé → **Redeploy**.
3. Espace gérante → Accueil → **Notifications Telegram** → « Ouvrir Telegram » → Démarrer → « relier mon téléphone ».

Chaque réservation du site et chaque commande envoient alors un message. Jusqu'à 5 téléphones.
