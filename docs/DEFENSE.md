# Soutenance MVP

Fiche pour la soutenance du mercredi 16/12, de 12:15 à 13:00. Le détail est dans [MVP.md](MVP.md). Le MVP est déployé sur Azure. Les deux exemples et leur historique sont sur le Mac de démonstration. Les connexions OAuth restent à vérifier avec de vrais comptes.

## Avant 12:15

- [ ] Vers 12:00, lancer `bun run dev` (PostgreSQL, API et Expo démarrent, le compte `demo@area.example` / `area-demo-2026` et deux workflows **désactivés** sont créés).
- [ ] Ouvrir `http://localhost:8081`, se connecter, vérifier que les deux workflows sont là, désactivés.
- [ ] Ouvrir un onglet sur `/openapi`, un sur `/about.json`, un sur `/api/health`.
- [ ] Ouvrir dans l'éditeur : `server/src/hooks/scheduler.ts`, `server/src/runs/engine.ts`, `server/src/services/registry.ts`.
- [ ] Un terminal prêt pour `docker pause area-db`. Pour tout arrêter après la démo : Ctrl+C dans le terminal de `bun run dev`.

## Déroulé

| Heure         | Qui     | Quoi                                                     |
| ------------- | ------- | -------------------------------------------------------- |
| 12:15 - 12:19 | Maty    | Le besoin, ce qu'on montre, ce qui a changé dans le plan |
| 12:19 - 12:31 | Maty    | Démo : les deux workflows, la santé du serveur, OpenAPI  |
| 12:31 - 12:34 | Amayyas | Builder web, sécurité des dépendances                    |
| 12:34 - 12:37 | Nawfal  | Comptes, OAuth2, tokens chiffrés, scheduler              |
| 12:37 - 12:40 | Sefkan  | Docker, CI, déploiement, health, connecteur GitHub, ADR  |
| 12:40 - 13:00 | Tous    | Questions                                                |

Si la démo prend du retard, chaque membre réduit sa partie à sa décision principale.

## 1. Introduction (Maty, 4 min)

- AREA relie des services : un **trigger** (Action) lance des **REActions**, avec au plus une **condition** qui ouvre deux branches.
- Le plan de #19 : run GitHub en échec, condition sur `main`, issue GitHub + message Discord, sur la VM.
- Ce qu'on montre : la même forme, en local, avec Timer, la météo (Open-Meteo, sans compte) et une inbox AREA.
- Pourquoi : les connecteurs GitHub et Discord sont codés et testés, mais avec des fournisseurs simulés. On ne les a pas encore essayés avec de vrais comptes. On préfère une démo fiable.
- Les autres changements : premier workflow complet arrivé tard, SEC-CRYPTO passé de Sefkan à Nawfal, sélection des features inchangée.

## 2. Démo (Maty, 12 min)

### Workflow 1 : tâche puis notification

1. Ouvrir le workflow dans le builder. Montrer : Timer toutes les minutes, conversion en heure de Paris, condition « jour contient `day` », puis `inbox.create_task`, puis `inbox.notify` qui cite l'heure locale.
2. Dire franchement : cette condition est toujours vraie (tous les jours anglais finissent par `day`). Elle montre le mécanisme. La vraie décision est dans le workflow 2.
3. **Activer** le workflow.
4. Pendant l'attente (jusqu'à 90 s), expliquer : le premier poll enregistre la minute en cours sans rien lancer (la **baseline**), pour ne pas rejouer le passé. Le run part au début de la minute suivante. Chaque minute est un événement unique en base, donc elle ne se déclenche qu'une fois.
5. Rafraîchir. Ouvrir le run : chaque étape, son statut, la branche prise.
6. Ouvrir l'inbox : la tâche et la notification, avec l'heure calculée par l'étape précédente. C'est la preuve que les données passent d'une étape à l'autre.
7. **Désactiver** le workflow.

### Workflow 2 : alerte gel à Montpellier

1. Montrer : Timer toutes les minutes, `weather.current` pour Montpellier (noeud `forecast`), condition `{{ forecast.temperature }} contains -`.
2. Branche vraie : notification "gel". Branche fausse : notification avec la température.
3. **Activer**, attendre jusqu'à 90 s, rafraîchir.
4. Montrer le run : la branche prise dépend de la vraie température. Montrer la notification dans l'inbox.
5. **Désactiver** le workflow.

### Santé du serveur (SYS-HEALTH)

1. Ouvrir `/api/health` : un statut par dépendance (base, Google, GitHub, Discord, scheduler).
2. La démo locale désactive les identifiants OAuth. Google, GitHub et Discord sont donc `down` et la réponse est déjà 503. Montrer que `database` et `scheduler` sont `up`.
3. `docker pause area-db`, rafraîchir : `database` passe à `down` en moins d'une seconde, sans détail interne.
4. `docker unpause area-db`, rafraîchir.

### Contrat API

1. `/about.json` : chaque Action et REAction vient d'un seul registre côté serveur. Le builder génère ses formulaires à partir de ça.
2. `/openapi` : les routes sont décrites à partir du code. Le test vérifie les routes, les codes de statut et la structure des réponses.

### Si ça plante

- Le run ne part pas après 90 s : vérifier que le workflow est activé et ouvrir les exécutions précédentes. Sur le Mac de Maty, le diaporama `artifacts/defense/AREA-MVP.mp4` montre les deux exécutions réelles du 16 décembre.
- Open-Meteo ne répond pas : le run finit en échec avec le message d'erreur. C'est aussi une démo valable : l'échec est enregistré avec le noeud fautif.

## 3. Contributions par membre

Basé sur l'historique git. Chacun parle de **sa** décision : le besoin, les options, le choix, le coût.

### Amayyas (3 min)

- **Commits** : sélection front-end (#30), scan des dépendances (#38), app shell (#45), alignement TypeScript (#48), adresse serveur configurable sur mobile (#49), builder web.
- **Décision** : le builder est une liste d'étapes en composants React Native, pas un canvas React Flow. React Flow ne tourne pas en React Native, et un canvas est dur à rendre accessible au clavier. Coût : HTML moins sémantique avec react-native-web, donc plus de corrections pour l'audit WCAG.
- **Feature livrée** : SEC-DEPS. Preuve : la PR #39 ajoutait un lodash vulnérable et le check a échoué. Seuil `high` pour ne pas bloquer sur des failles que seul l'amont peut corriger.

### Maty (dans l'intro et la démo)

- **Commits** : sujet et décisions projet (#1, #26, #28), sélection serveur (#27), monorepo et contrat API (#32), moteur de workflows (#33), outils Ox (#34), ADR et README (#35), charte graphique (#37), écrans de compte (#43), intégration MVP (inbox, démo, docs).
- **Décision** : un workflow = une ligne avec un graphe en JSONB (ADR 0001). Le format n'a pas de place pour une boucle, une fusion ou une deuxième condition, donc le schéma seul refuse ce que le sujet interdit. Les références `{{ node.key }}` sont du remplacement de texte, jamais du code exécuté.
- **Feature** : ENG-EXT. Un seul registre alimente `about.json`, la validation et le builder. Montrer `git show --stat 50de85f` : la conversion d'heure a demandé deux fichiers, sans changement du moteur. Pour ajouter une étape en direct, suivre [HOWTOCONTRIBUTE.md](HOWTOCONTRIBUTE.md).

### Nawfal (3 min)

- **Commits** : sélection de la persistance (#29), comptes avec confirmation email et login Google (#42), chiffrement des tokens AES-256-GCM, connexion et déconnexion des services en OAuth2. Responsable de #14 (scheduler, Timer, Discord).
- **Décision** : PostgreSQL, et la déduplication par contrainte unique (ADR 0002). `INSERT ... ON CONFLICT DO NOTHING RETURNING` : un run ne part que si une ligne revient, donc un événement répété ne relance rien. Coût : "au plus une fois", un événement peut être perdu si le serveur tombe entre l'enregistrement et le run.
- **Feature** : SEC-CRYPTO, en partie. La base ne contient que du texte chiffré, un token modifié est refusé (`crypto.test.ts`). Reste : la note de preuve et la rotation de clé.

### Sefkan (3 min)

- **Commits** : les trois premiers ADR (#31), Docker Compose, checks de PR et déploiement Azure (#36), connexion de la VM (#40). Responsable de #16 (GitHub) et #17 (health).
- **Décision** : une seule VM Azure avec le même `docker-compose.yml` qu'en local, Caddy pour le HTTPS (ADR 0003). Rejeté : Render et Koyeb, qui endorment le serveur et donc arrêtent les hooks. Coût : on entretient la VM nous-mêmes.
- **Features** : ENG-ADR (trois ADR datés, avec alternatives et conséquences), SYS-HEALTH (montré en démo), SYS-SECRETS en partie (secrets seulement dans `.env`).

## 4. Ce qu'il faut dire honnêtement

| Sujet               | Ce que l'on dit                                                                                                                                                                                                                                                                                      |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub et Discord   | Codés et testés avec des API simulées. **Pas encore essayés avec de vrais comptes.**                                                                                                                                                                                                                 |
| OAuth2              | Même chose : testé avec un fournisseur simulé, pas en vrai.                                                                                                                                                                                                                                          |
| VM Azure            | `b50f321` déployé. [Catalogue](https://area-epitech.austriaeast.cloudapp.azure.com/about.json) et [API](https://area-epitech.austriaeast.cloudapp.azure.com/openapi) vérifiés. Au contrôle du 16/12, la base et le planificateur fonctionnaient, les trois fournisseurs OAuth étaient indisponibles. |
| Test OpenAPI        | Chaque opération documentée est appelée. Les tests comparent les statuts et la structure des réponses à `/openapi/json`.                                                                                                                                                                             |
| Condition du wf 1   | Toujours vraie, elle montre le mécanisme. La vraie décision est dans le wf 2.                                                                                                                                                                                                                        |
| Features (8 points) | 3 points livrés (SEC-DEPS, ENG-ADR, SYS-HEALTH), les 5 autres en partie.                                                                                                                                                                                                                             |
| Retard              | Le "workflow complet la première semaine" a glissé. D'où la démo locale.                                                                                                                                                                                                                             |

## 5. Questions probables

- **Pourquoi du polling et pas des webhooks ?** Un seul mécanisme à coder et tester, pas d'URL publique. Coût : latence égale à l'intervalle (10 s pour le scheduler, 1 min pour ce Timer), limitée par les quotas des API.
- **Comment éviter qu'un événement relance un workflow ?** Contrainte unique (workflow, id d'événement). Le premier poll enregistre l'existant sans rien lancer.
- **Pourquoi attendre jusqu'à 90 s ?** Le scheduler passe toutes les 10 s. Le premier passage enregistre la minute en cours (baseline). Le run part quand la minute suivante commence.
- **Deux polls en même temps sur le même workflow ?** Impossible dans un serveur : un workflow encore en cours est sauté. Et la contrainte unique protège quand même la base.
- **Que se passe-t-il si une valeur manque pendant un run ?** Le noeud échoue, la clé manquante est enregistrée, le run finit en échec.
- **Une branche vide est-elle valide ?** Oui, le run finit en succès. Ça sert à dire "sur `main` fais X, sinon rien".
- **Où est la clé de chiffrement ?** Dans une variable d'environnement, jamais en base. Un dump seul ne donne aucun token.
- **Comment ajouter un service ?** Un fichier dans `server/src/services/` et une ligne dans `registry.ts`. Il apparaît dans `about.json` et dans le builder sans changement côté client.
- **Pourquoi la démo est-elle locale ?** On peut couper la base sans interrompre les autres utilisateurs. Les scénarios et les résultats de la répétition sont disponibles sans connexion aux comptes GitHub et Discord.
