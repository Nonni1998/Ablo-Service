# Ablo Service — déploiement indépendant d'Emergent (gratuit)

Backend FastAPI sur **Render** (plan gratuit) + base **MongoDB Atlas** (plan gratuit M0).
Aucun secret dans le code : tout se colle dans les tableaux de bord, jamais en chat ni sur GitHub.

## Étape 1 — MongoDB Atlas (base de données gratuite)
1. Va sur https://www.mongodb.com/atlas et crée un compte gratuit.
2. Crée un cluster **M0 (Free)**. Choisis la région la plus proche (Europe).
3. **Database Access** → Add New Database User : nom d'utilisateur + mot de passe fort (note-le, ne l'envoie à personne).
4. **Network Access** → Add IP Address → **Allow Access from Anywhere (0.0.0.0/0)**. Nécessaire car Render gratuit n'a pas d'IP fixe ; la protection reste le mot de passe de la base.
5. **Connect** → Drivers → copie l'URL de connexion `mongodb+srv://...` et remplace `<password>` par le mot de passe de l'étape 3. C'est la valeur de `MONGO_URL`.

## Étape 2 — Render (serveur gratuit)
1. Va sur https://render.com et crée un compte gratuit (connexion avec GitHub possible).
2. **New** → **Blueprint** → choisis le dépôt GitHub `ablo-service` (le fichier `render.yaml` à la racine configure tout), ou **New Web Service** manuel :
   - Root Directory : `backend`
   - Build Command : `pip install -r requirements.txt`
   - Start Command : `uvicorn server:app --host 0.0.0.0 --port $PORT`
   - Instance Type : **Free**
   - Health Check Path : `/api/`
3. Dans **Environment**, colle ces variables (valeurs à toi, jamais en chat) :
   - `MONGO_URL` = l'URL Atlas de l'étape 1
   - `DB_NAME` = `ablo_service`
   - `JWT_SECRET` = une longue chaîne aléatoire (Render peut la générer)
   - `ADMIN_EMAIL` = ton email admin (ex. admin@ablo.com)
   - `ADMIN_PASSWORD` = NOUVEAU mot de passe fort (l'ancien était exposé sur GitHub public, ne le réutilise pas)
   - Optionnel : `SENDGRID_API_KEY`, `SENDER_EMAIL`, `AGENT_NOTIFY_EMAIL` (notifications email ; laisser vide = désactivé)
4. Déploie. Au premier démarrage, le compte admin est créé automatiquement depuis `ADMIN_EMAIL`/`ADMIN_PASSWORD`.
5. Vérifie : ouvre `https://<ton-service>.onrender.com/api/` → doit afficher `{"message":"Ablo Service API"}`.

## Étape 3 — Rebrancher l'app
- La nouvelle adresse du serveur est `https://<ton-service>.onrender.com` (sans `/api` à la fin).
- Elle devient la valeur `EXPO_PUBLIC_BACKEND_URL` pour reconstruire l'APK.

## Limites du plan gratuit Render (à connaître)
- Le serveur **s'endort après ~15 min sans visite** ; la première requête ensuite prend ~30–60 s pour le réveiller. Ensuite il répond normalement. C'est gratuit et indépendant d'Emergent, mais pas instantané au premier appel.
- Atlas M0 : 512 Mo de stockage, largement assez pour démarrer.

## Sécurité
- Rendre le dépôt GitHub **privé** (les anciens mots de passe seed étaient dans l'historique public : les considérer comme brûlés, d'où le nouveau `ADMIN_PASSWORD`).
- Ne jamais commiter de fichier `.env` réel ; `backend/.env.example` ne contient que des noms de variables.
