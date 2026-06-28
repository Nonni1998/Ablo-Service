# PRD — ABLO SERVICE (Application mobile)

## Problème initial
"Créer une application mobile à partir de cette affiche." L'affiche est celle d'ABLO SERVICE, partenaire officiel 1xBet, qui propose de devenir agent/partenaire (Master Compte, Sous-Caisse, Code Promo), avec offre 200% sur 1er dépôt, codes promo VIP (NBASSE90, 1x_590476), localisation Marché de Béguédo, contact WhatsApp 54 12 33 81 / Appel 53 96 84 45.

## Choix utilisateur
- Vitrine + Espace agent (avec connexion)
- Formulaire prospects enregistré en base (nom, téléphone, ville, service)
- Codes promo VIP copiables (bouton Copier)
- Thème fidèle à l'affiche : bleu marine foncé + doré
- Langue : Français uniquement

## Architecture
- Frontend : Expo SDK 54 (expo-router, bottom tabs), thème navy/or, polices Playfair Display + Plus Jakarta Sans (CDN), expo-clipboard, expo-haptics, reanimated.
- Backend : FastAPI (/api), MongoDB (motor). Auth JWT (pyjwt + passlib bcrypt).
- Collections : agents, leads, promo_codes (seedées au démarrage).

## Personas
- Prospect : visiteur souhaitant devenir partenaire → remplit le formulaire.
- Agent ABLO : se connecte à l'espace agent pour suivre les prospects et stats.

## Implémenté (2026-06-27)
- 4 onglets : Accueil (hero + services + offre + contact WhatsApp/Appel + FAB), Codes VIP (liste + copie), Partenaire (formulaire + validation + écran succès), Espace Agent (login/inscription + dashboard stats + liste prospects + logout + pull-to-refresh).
- API : GET /promo-codes, POST /leads, POST /auth/register, POST /auth/login, GET /auth/me, GET /agent/leads (protégé), GET /agent/stats (protégé).
- Admin seedé : admin@ablo.com / Admin1xbet!
- Tests : backend 9/9 OK ; frontend flux vérifiés (home, codes copie, partenaire submit, agent login/dashboard).

## Backlog priorisé
- P1 : Détail des services (écrans dédiés), partage de l'affiche/codes, recherche/filtre des prospects côté agent.
- P1 : Export CSV des prospects, statut de suivi des prospects (nouveau/contacté/converti).
- P2 : Secret JWT >= 32 octets en prod ; remplacer shadow* par boxShadow (RN-web).
- P2 : Notifications par email à l'agent lors d'un nouveau prospect (Resend).

## Implémenté (2026-06-27 → 2026-06-28)
- Vitrine (Accueil + Codes VIP) + logo Ablo Service (badge + icône app).
- App de recharge 1xBet : rôles Client / Agent (JWT).
- Client : demande de recharge (ID 1xBet + montant) → statut en_attente, historique, bouton WhatsApp.
- Agent : caisse (FCFA), filtres statut, validation/rejet, stats. Endpoints agent protégés (403 pour clients).
- Onglets : Accueil, Recharge (adaptatif), Codes VIP, Compte (connexion/inscription + profil). Partenaire = écran stack.
- Notifications email agent via SendGrid (BackgroundTasks, fail-safe) à chaque nouvelle recharge.

## Action requise (SendGrid)
- L'expéditeur `abdoulayenonni655@gmail.com` doit être vérifié dans SendGrid (Settings → Sender Authentication → Single Sender Verification) sinon erreur 403 "verified Sender Identity". Le code fonctionne dès la vérification faite.

## Prochaines actions
- Tests automatisés : 27/27 backend OK + frontend validé (itération 2).
- Reçu partageable client + parrainage (code NBASSE90) implémentés.
- Graphique recharges 7 jours dans le tableau de bord agent.
- À FAIRE (utilisateur) : vérifier l'expéditeur SendGrid pour activer les emails.
- Backlog : statut "crédité" automatique, multi-agents/caisses séparées, export CSV.
