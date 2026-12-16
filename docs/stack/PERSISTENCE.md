# Persistence technology selection

**Choice: PostgreSQL.** SQL run on 2026-11-28 against PostgreSQL 18.7 and SQLite 3.53.0.

## Criteria

From [PROJECT.md](../PROJECT.md):

- Users, sessions and accounts for Better Auth, deleted with everything they own.
- Service tokens stored as AES-256-GCM ciphertext.
- Each workflow graph saved as one atomic, validated value.
- Hook events deduplicated, even when two polls overlap.
- A job queue if polling outgrows the in-process scheduler.
- Security, and running in our `docker-compose.yml` on one Azure VM.

## Comparison

| Criterion         | PostgreSQL 18                                                               | SQLite 3                                             | MongoDB 8                                                                                   |
| ----------------- | --------------------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Relations         | Foreign keys and `ON DELETE CASCADE`, always enforced                       | Foreign keys off unless each connection enables them | No foreign keys, deletions written by hand                                                  |
| Types             | Strict                                                                      | Loose unless `STRICT` tables                         | Schemaless unless `$jsonSchema`                                                             |
| Workflow graph    | `jsonb` with `CHECK` and GIN index                                          | JSON as text, no containment index                   | Native document, the best fit                                                               |
| Deduplication     | `UNIQUE` + `ON CONFLICT DO NOTHING RETURNING`                               | Same                                                 | Unique index, catch error `E11000`                                                          |
| Concurrent writes | Many writers                                                                | One writer for the whole file                        | Many writers, transactions need a replica set                                               |
| Job queue         | `SKIP LOCKED` (pg-boss)                                                     | No `SKIP LOCKED`                                     | Agenda                                                                                      |
| Security          | Port kept on the Compose network, own role. 96 CVEs in 2026, none scored 9+ | No port at all. CVEs need attacker SQL or files      | CVE-2025-14847 (MongoBleed) leaked memory to unauthenticated clients, exploited in the wild |
| Operations        | One more container, `pg_dump`                                               | A file, tricky backups while writing                 | One more container plus a replica set                                                       |
| Team knowledge    | Maty used it on Survivor                                                    | Nobody                                               | Nobody                                                                                      |

MongoDB fits the graph but not the relational rest. SQLite is unsafe by default and has a single writer, while pollers and users write at once. PostgreSQL gives relations and JSON together.

## Practical evidence

Run on a throwaway `postgres:18` container. Not project code: the real schema is [`server/src/db/schema.ts`](../../server/src/db/schema.ts), and the graph shape later changed ([ADR 0001](../adr/0001-WORKFLOW-ENGINE.md)).

```sql
CREATE TABLE workflows (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  name       text NOT NULL,
  enabled    boolean NOT NULL DEFAULT true,
  graph      jsonb NOT NULL CHECK (jsonb_typeof(graph) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX workflows_graph_idx ON workflows USING gin (graph jsonb_path_ops);

INSERT INTO workflows (user_id, name, graph) VALUES ($1, 'CI failure', '{
  "nodes": [
    {"id": "trigger", "type": "github.workflow_run_failed", "params": {"repo": "area"}},
    {"id": "node_2",  "type": "discord.post_message",
     "params": {"channel": "team", "text": "Failed: {{ trigger.run_url }}"}}
  ],
  "edges": [{"from": "trigger", "to": "node_2"}]
}');

SELECT name FROM workflows
WHERE graph @> '{"nodes": [{"type": "discord.post_message"}]}';

CREATE TABLE seen_events (
  workflow_id uuid NOT NULL REFERENCES workflows ON DELETE CASCADE,
  event_id    text NOT NULL,
  seen_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workflow_id, event_id)
);

INSERT INTO seen_events (workflow_id, event_id) VALUES ($1, 'run_123')
ON CONFLICT (workflow_id, event_id) DO NOTHING
RETURNING event_id;
```

Observed:

- The containment query returned the `CI failure` workflow. Inserting `'[1,2]'` as a graph failed with `violates check constraint "workflows_graph_check"`.
- The first event insert returned `run_123`, the second 0 rows. Check and insert are one statement, so overlapping polls can't both run the workflow.
- Deleting the user left 0 workflows and 0 seen events.
- On SQLite through `bun:sqlite`: the upsert behaved the same, but `PRAGMA foreign_keys` read `0`, an orphan seen event was accepted, and `'hello'` was stored in an `integer` column.

## Decision

The latest PostgreSQL image (`postgres:latest`, 19.0 on 2026-12-16), as a `docker-compose.yml` service with a volume.

Accepted costs:

- One more container to update and back up.
- The graph is checked twice: an object in PostgreSQL, the full shape in the server.
- Deduplication is at most once: an event recorded just before a crash never triggers.
- `seen_events` grows and will need a cleanup job.

Sources: [PostgreSQL JSON](https://www.postgresql.org/docs/current/datatype-json.html), [ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT), [PostgreSQL security](https://www.postgresql.org/support/security/), [SQLite foreign keys](https://sqlite.org/foreignkeys.html), [SQLite WAL](https://sqlite.org/wal.html), [SQLite CVEs](https://sqlite.org/cves.html), [CVE-2025-14847](https://nvd.nist.gov/vuln/detail/CVE-2025-14847), [MongoDB transactions](https://www.mongodb.com/docs/manual/core/transactions/).
