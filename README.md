# Remix Financial Research Agent — TICKR & Écosystème ADK

Plateforme modulaire d'analyse financière SEC, de supervision multi-agents et d'interconnexion avec Google Workspace (Drive, Docs, Sheets) et les passerelles API/MCP.

---

## 1. Architecture Générale

L'application relie une interface React + Tailwind CSS à un serveur Express (`server.ts`) exécutant les appels **Gemini** côté serveur et une authentification **Google Workspace** côté client (Firebase Auth) :

- **Frontend (`src/`)** : Navigation latérale par modules, gestionnaire de paramètres unifié (thèmes, température, connecteurs, téléchargement) et rendu temps réel des timelines et graphiques (`recharts`).
- **Backend (`server.ts`)** :
  - `POST /api/analyze` : Analyse financière SEC en streaming SSE avec Google Search Grounding et contrôle de température.
  - `POST /api/brain` : Moteur du **Brain d'Audit** via `@google/genai` (`ai.interactions.create`, modèle `gemini-4-hydrogen`).
  - `POST /api/orbital` : Assistant de configuration **Chatbot Orbital** via `ai.interactions.create`.
  - `GET /api/benchmarks` : Télémétrie réelle de la session et inventaire des journaux `.jsonl` enregistrés dans `run_logs/`.
  - `GET /api/connectors` & `POST /api/connectors/test` : Audit des passerelles backend/MCP et test de latence HTTP d'endpoints MCP externes.
- **Google Workspace (`src/lib/workspaceAuth.ts`)** : Connexion sécurisée par popup Google (`drive.readonly`, `drive.file`, `documents`, `spreadsheets`). Le jeton d'accès reste uniquement en mémoire vive (jamais stocké dans `localStorage` ou `sessionStorage`).

---

## 2. Guide Détaillé des Modules

### A. Brain d'Audit
Le **Brain d'Audit** assure le lien entre les agents backend, les connecteurs actifs et l'utilisateur.
- **Démo de commandes intégrée (5 scénarios en 1 clic)** :
  1. **Audit Backend ↔ Agents** : Vérifie la santé du serveur Express, de Gemini Interactions et des journaux `.jsonl`.
  2. **Contrôle SEC & Risques** : Audite la cohérence entre le score de conviction, les risques et les sources du dernier rapport TICKR généré.
  3. **Diagnostic Google Workspace** : Inspecte tout document Google Docs ou Google Sheets injecté en contexte.
  4. **Calibration Température & Coût** : Analyse le réglage actuel de température (`0.0` à `2.0`) et recommande le profil adapté.
  5. **Simulation Stress-Test** : Vérifie les garde-fous multi-agents (confirmation utilisateur avant mutation Drive, isolation des secrets).
- **Injection de contexte Google Docs / Sheets** : Ouvrez *Connecteurs API / MCP & GWS* → cliquez sur *Injecter dans Brain* sur un fichier Drive pour croiser son contenu avec vos commandes d'audit.

### B. Chatbot Orbital (Configuration)
Assistant dédié à la configuration de l'écosystème :
- Accompagne le branchement des connecteurs Google Workspace et MCP HTTP.
- Propose des raccourcis de configuration rapide et connaît en permanence votre thème actif, votre température et vos connecteurs.

### C. Agent TICKR (Recherche Financière SEC)
- Saisissez un symbole boursier ou ETF (ex. `NVDA`, `AAPL`, `MSFT`, `SPY`).
- Suivez les étapes en direct dans la timeline d'exécution.
- Consultez le rapport final interactif : **Score de conviction (/100)**, points clés, analyses approfondies, sources SEC (`10-K`, `10-Q`, `8-K`, `13F`) et graphiques 4 mois / 4 trimestres.
- Utilise le paramètre **Température LLM** défini dans la barre Paramètres.

### D. Benchmarks & Télémétrie
- Affiche les indicateurs réels de la session : nombre d'exécutions, latence moyenne (`ms`), tokens consommés, taux de succès.
- Liste les fichiers `.jsonl` persistés dans `run_logs/` avec téléchargement direct.

### E. Manuel d'Utilisation (intégré à l'UI)
- Accessible depuis le menu latéral gauche (*Manuel d'utilisation*), il détaille le potentiel de chaque module avec des boutons d'accès direct.

---

## 3. Paramètres UI, Connecteurs & Téléchargement

Le gestionnaire situé en bas de la barre latérale gauche regroupe :

1. **Thème UI (`Modern` | `Futuriste` | `Classic`)** :
   - **Modern** : Slate sombre + accents bleu cobalt, typographie sans-serif épurée.
   - **Futuriste** : Contraste zinc ultra-sombre + accents cyan et titres monospace.
   - **Classic** : Palette pierre chaude + typographie éditoriale Serif.
2. **Température LLM (`0.0` → `2.0`, défaut `1.0`)** :
   - `0.0 – 0.5` (**Strict**) : Raisonnement court/déterministe, idéal pour les audits factuels.
   - `0.6 – 1.2` (**Équilibré**) : Compromis précision/synthèse pour la recherche SEC.
   - `1.3 – 2.0` (**Exploratoire**) : Raisonnement approfondi et hypothèses étendues.
3. **Connecteurs API / MCP & GWS** :
   - **Google Workspace** : Connexion *Sign in with Google*, exploration de Google Drive (filtres *Tous / Docs / Sheets / Dossiers* + recherche), lecture de contenu dans Brain d'Audit, et export des analyses vers **Google Docs** ou **Google Sheets** (avec boîte de confirmation explicite avant création).
   - **API & MCP** : État des passerelles serveur + testeur d'URL MCP Streamable HTTP en direct.
4. **Télécharger l'Analyse des Agents** :
   - Exporte instantanément un rapport Markdown complet regroupant le verdict TICKR, les analyses approfondies, les échanges Brain d'Audit et les recommandations Orbital. Également accessible depuis l'en-tête du rapport TICKR.

---

## 4. Démarrage & Commandes

### Variables d'environnement (`.env`)
Consultez `.env.example` pour les variables serveur :
- `GEMINI_API_KEY` : Clé API Gemini utilisée exclusivement côté serveur (`server.ts`).
- `GITHUB_TOKEN` *(optionnel)* : Jeton pour activer la passerelle MCP GitHub côté serveur.

### Lancement local
```bash
npm install
npm run dev
```
L'application démarre sur `http://localhost:3000`.

### Compilation & Vérification TypeScript
```bash
npm run lint
npm run build
```
