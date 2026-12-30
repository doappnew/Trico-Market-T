# MÉTIERS-COMMERCE ET FOURNITURES DE PAGNES TISSÉS-TRICOTÉS/ B-B : atelier de tissage, de tricotage et d'apprentissage sur Pi Network

Application web (React + Vite + TypeScript + Tailwind) et API (Node.js + Express + PostgreSQL) conçue pour le **Pi Browser**.
Le nom affiché (« MÉTIERS-COMMERCE ET FOURNITURES DE PAGNES TISSÉS-TRICOTÉS/ B-B ») se change dans *Administration → Paramètres* (aucune modification de code).

## Ce que contient l'application
- **Accueil** : carrousel défilant en haut (diapositives gérées depuis l'administration), présentation des activités, esplanade marketing (offres et actualités), formations récentes, créations, prestations.
- **Atelier (formations)** : modules par catégorie et niveau, inscription, paiement en π, suivi du statut.
- **Boutique** : catalogue avec photos et prix, recherche, filtres, panier, favoris. Au clic sur « Acheter » : coordonnées du destinataire, **localisation de livraison au Bénin** (département, commune, quartier, adresse, repère, position GPS facultative), puis **paiement unique en π**. L'atelier reçoit la commande avec ces informations (appel, WhatsApp, carte) et suit : préparation → prête → en livraison → livrée.
- **Prestations et devis** : le client choisit une prestation et fait sa demande ; **la demande de devis est facturée** (frais réglables dans Administration → Paramètres, 1 π par défaut, 0 = gratuit) et n'arrive à l'atelier qu'après paiement. L'atelier répond avec un prix en π, un délai et des conditions ; le client **accepte et paie** le montant indiqué, ou **refuse** (ou demande une modification). Après paiement, l'atelier **programme la prestation** (date et note, le client est prévenu) puis la suit jusqu'à la remise. Messagerie intégrée.
- **Marketing** : offres, actualités et visuels du carrousel publiés par l'administrateur (avec date de fin facultative et bouton de partage).
- **Espace client** : profil, inscriptions, commandes, devis, paiements, favoris, historique, notifications.
- **Administration** (téléphone ou ordinateur) : tableau de bord (à traiter, dernières commandes et devis, chiffre d'affaires), utilisateurs, formations, inscriptions, produits, catégories, prestations, devis, commandes avec livraison, paiements, marketing, images, témoignages, paramètres, journal. Rôle *formateur* : gère ses propres formations et leurs inscriptions.

## Sécurité des paiements (règles appliquées)
- La clé `PI_API_KEY` n'existe que sur le serveur.
- Le **montant et la cible** (commande, inscription) sont décidés par le serveur ; le navigateur ne fait que demander un paiement.
- À l'approbation, le serveur relit le paiement chez Pi et vérifie : propriétaire, montant, référence interne, état de la commande.
- À la finalisation, le serveur vérifie que la transaction existe chez Pi, appelle `complete`, puis seulement alors confirme la commande. Un « succès » annoncé par le navigateur ne suffit jamais.
- Idempotent : un rappel en double ne crédite pas deux fois. Un seul paiement ouvert par commande / inscription.
- Paiements incomplets repris à la connexion (`onIncompletePaymentFound`).
- Rien de payant n'est délivré avant confirmation serveur. Les stocks sont réservés à la commande et libérés si elle n'est pas payée (2 h par défaut).
- Les logs de paiement indiquent le statut et le code d'erreur de l'API Pi, jamais les clés ni les jetons.

## Installation locale
Prérequis : Node 20+ (22 conseillé), PostgreSQL 14+.
```bash
cp .env.example .env            # puis renseigner DATABASE_URL, JWT_SECRET…
npm --prefix server install && npm --prefix web install
npm run migrate                 # crée les tables
npm run seed                    # (facultatif) catalogue de départ avec photos : il se charge déjà tout seul au premier démarrage
npm --prefix web run build
ALLOW_DEV_LOGIN=true npm start  # http://localhost:3000
```
Développement : `npm --prefix server run dev` et `npm --prefix web run dev` (http://localhost:5173, proxy vers l'API).
Le SDK Pi n'existe que dans le Pi Browser : en dehors, on peut parcourir le catalogue mais pas se connecter ni payer.

Tests : `TEST_DATABASE_URL=postgres://… npm test` (base **jetable**, elle est vidée). Ils utilisent un faux serveur Pi et couvrent connexion, paiements (montant falsifié, paiement d'un autre utilisateur, succès simulé par le navigateur, doublons, incomplets), devis → commande → acompte → solde, formations, permissions, téléversements.

## Déploiement : Supabase + Render
1. **Supabase** : créer un projet, puis *Project Settings → Database → Connection string* et copier la chaîne de connexion (mode *Session pooler*). Elle sert de `DATABASE_URL`. Les tables sont créées au démarrage du serveur (migrations) avec la sécurité RLS activée (l'accès se fait uniquement par le serveur).
2. **Render** : *New → Blueprint* sur ce dépôt (`render.yaml`), ou *Web Service* manuel (build `npm run build`, start `npm start`, Node 22). Renseigner les variables du fichier `.env.example`. **Ne jamais utiliser « Rollback »** de Render : il restaure aussi d'anciennes variables d'environnement.
3. Après le premier démarrage, le catalogue de départ (produits, prestations, formations, carrousel, avec photos) est déjà en place. Dans *Administration*, modifiez photos, prix et textes, ou ajoutez vos propres produits.
4. L'offre gratuite de Render s'endort : la première requête peut prendre ~50 s.

## Configuration Pi Developer Portal (testnet d'abord)
1. Créer l'app (type *Self Hosted*) avec l'URL Render comme URL de l'app.
2. Valider le domaine : copier la clé affichée dans `PI_VALIDATION_KEY` (le serveur la publie sur `/validation-key.txt`), redéployer, puis valider dans le Pi Browser.
3. Générer la **Server API Key** de CETTE app et la mettre dans `PI_API_KEY`.
4. Créer le portefeuille de l'app (*App Wallet*). Sans lui, le Pi Browser affiche « App Wallet Misconfigured » avant d'atteindre le serveur. La clé secrète (commençant par S) reste chez vous, ne la partagez jamais.
5. Ouvrir l'app **depuis l'URL enregistrée** dans le Pi Browser. Un paiement créé depuis une autre URL appartient à une autre app et donne `payment_not_found`.
6. Contrôler une transaction : `https://blockexplorer.minepi.com/testnet/accounts/<adresse G du portefeuille de l'app>`.
7. Le premier administrateur est l'utilisateur Pi listé dans `ADMIN_PI_USERNAMES` (il doit se connecter une fois). Il peut ensuite nommer des formateurs / administrateurs dans *Utilisateurs*.

### Passage en Mainnet (plus tard)
Configuration séparée : app Mainnet avec son URL vérifiée, son portefeuille et sa clé API ; remplacer les valeurs `PI_*`, mettre `PI_NETWORK=mainnet`. Remplacer les prix de test, régénérer toutes les clés échangées pendant les essais et faire relire les pages légales.

## Limites connues
- **Frais de livraison** : aucun tarif de livraison n'est calculé ; le prix payé est celui des produits. À ajouter si vous souhaitez facturer la livraison (par département, par exemple).
- **Frais de demande de devis** : non remboursés automatiquement si le client refuse le devis.
- **Remboursements** : non automatisés. Quand une commande ou inscription déjà payée est annulée, l'administration le signale et le remboursement se fait à la main depuis le portefeuille de l'app.
- **Photos** : aucune photo n'est fournie. Tant qu'un produit n'en a pas, l'interface affiche un motif tissé généré. Ajoutez vos photos dans l'administration (JPEG, PNG, WebP, 5 Mo). Elles sont stockées en base.
- **Témoignages** : la section n'apparaît que si vous en publiez ; aucun faux témoignage n'est affiché.
- **Migrations** : un lanceur SQL simple (`server/src/db/migrations`) remplace un ORM.
- **Cours vidéo, certificats, commissions, livraison, fidélité** : prévus par le schéma et l'architecture (champs vidéo et supports déjà présents sur les formations), non développés.
- Les notifications sont dans l'application (pas de notification push ni d'e-mail).

## Test de réception (Testnet uniquement)

L'application envoie quelques Test-Pi (paiement App → Utilisateur) à 5 pionniers au maximum, une fois par compte. **Cette fonction n'existe que dans la version Testnet.** Elle est éteinte par défaut.

Prérequis côté Pi : URL de l'application validée dans le Developer Portal, portefeuille de l'application créé sur **Testnet** et approvisionné en Test-Pi, `PI_API_KEY` de cette application.

Variables Render : `TEST_RECEIVE_ENABLED=1`, `WALLET_PRIVATE_SEED` (secret, à saisir vous-même dans Render, jamais dans un chat ni un fichier), `TEST_RECEIVE_AMOUNT` (facultatif, 0,1 par défaut, 1 au maximum).

Un envoi au résultat incertain passe en `a_verifier` et n'est jamais renvoyé automatiquement : vérifier la transaction sur https://blockexplorer.minepi.com/testnet puis traiter à la main dans la table `test_receive_claims`.

Retrait : supprimer `server/src/modules/testReceive.js`, `server/src/db/migrations/003_test_receive.sql` (ou laisser les tables), `web/src/components/TestReceive.tsx`, les tests, et les lignes marquées `TEST-RECEIVE` dans `app.js`, `index.js` et `Profile.tsx`.
