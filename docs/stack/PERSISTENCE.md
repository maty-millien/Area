# Persistence technology selection

We chose PostgreSQL over SQLite and MongoDB. Our data is mostly relational (users, sessions, service connections, workflows, seen events), and PostgreSQL is the only candidate that enforces those relations by default while also storing each workflow graph as one validated JSONB value. The cost is one more container to run and back up on the VM.

Facts collected and SQL run on 2026-11-28, against PostgreSQL 18.7 and SQLite 3.53.0.

## What persistence must do

The criteria come from [PROJECT.md](../PROJECT.md):

- Hold users, sessions and accounts for Better Auth, and delete everything that belongs to a user when the user is deleted.
- Store service tokens (Google, GitHub, Discord) as AES-256-GCM ciphertext, never in clear.
- Store each workflow graph as one value, so a save is one atomic write, and refuse a malformed graph.
- Deduplicate hook events: an event id seen once for a workflow must never trigger it again, even when two polls overlap.
- Hold a job queue if polling outgrows an in-process scheduler.
- Run in our `docker-compose.yml` on a single Azure VM.

## Candidates

- **PostgreSQL 18**: the relational database server, with a binary JSON type (`jsonb`).
- **SQLite 3**: a relational database in a single file, embedded in the server process. Bun ships it as `bun:sqlite`.
- **MongoDB 8**: a document database server storing JSON-like documents.

## Comparison

| Criterion              | PostgreSQL                                                                                                                                                                                                                                   | SQLite                                                                                                                                                       | MongoDB                                                                                                                                                                                |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Relations and cascades | Foreign keys with `ON DELETE CASCADE`, always enforced.                                                                                                                                                                                      | Foreign keys exist but are off by default: each connection must run `PRAGMA foreign_keys = ON`, or orphan rows are accepted.                                 | No foreign keys. Deleting a user's workflows, connections and events is written by hand in the application.                                                                            |
| Column types           | Strict: a text value in an `integer` column is refused.                                                                                                                                                                                      | Loose by default: a text value in an `integer` column is stored as text. `STRICT` tables fix it, table by table.                                             | Schemaless. `$jsonSchema` validation can be added per collection.                                                                                                                      |
| Workflow graph         | `jsonb` column, `CHECK` constraint on its shape, and a GIN index to find workflows using a node type.                                                                                                                                        | JSON stored as text or as SQLite's own JSONB, read with `json_extract`. No index on containment.                                                             | Native: a graph is a document. The most natural fit for this one table.                                                                                                                |
| Event deduplication    | `UNIQUE (workflow_id, event_id)` with `INSERT ... ON CONFLICT DO NOTHING RETURNING`: one row back for a new event, none for a seen one, in one atomic statement.                                                                             | Same `UNIQUE` and `ON CONFLICT DO NOTHING RETURNING`, with the same result.                                                                                  | Unique compound index. A duplicate insert fails with error `E11000`, which the code catches.                                                                                           |
| Encrypted tokens       | `bytea` columns for ciphertext, IV and authentication tag.                                                                                                                                                                                   | `BLOB` columns.                                                                                                                                              | `BinData` fields.                                                                                                                                                                      |
| Security               | Listens on a port, so Compose keeps it on the internal network with no published port, and the server connects with its own role instead of the superuser. 96 CVEs in 2026, none scored 9 or more, all fixed in minor releases such as 18.7. | Opens no port: the file is only reached through the server process. Its CVEs need attacker-written SQL or a crafted database file, and Area accepts neither. | Listens on a port, with the same precautions as PostgreSQL. CVE-2025-14847 (MongoBleed, December 2025) let an unauthenticated client read server memory and was exploited in the wild. |
| Concurrent writes      | Many writers at once, row-level locks.                                                                                                                                                                                                       | One writer at a time for the whole file, even in WAL mode. Pollers and HTTP requests queue behind each other.                                                | Many writers at once. Multi-document transactions need a replica set, even a single-node one.                                                                                          |
| Job queue              | `SELECT ... FOR UPDATE SKIP LOCKED`, which pg-boss is built on, so no broker is needed.                                                                                                                                                      | No `SKIP LOCKED`. A queue works only with the single writer.                                                                                                 | Agenda builds one on atomic `findOneAndUpdate`.                                                                                                                                        |
| Better Auth            | Supported.                                                                                                                                                                                                                                   | Supported.                                                                                                                                                   | Supported through its MongoDB adapter.                                                                                                                                                 |
| Operations on the VM   | One more container and a volume. Backups with `pg_dump`.                                                                                                                                                                                     | No server: a file on a volume. Backups need care while the server writes.                                                                                    | One more container, and a replica set to configure for transactions.                                                                                                                   |
| Team knowledge         | Maty used it with Drizzle on Survivor, the Tek3 pool project.                                                                                                                                                                                | Nobody has used it on a project.                                                                                                                             | Nobody has used it on a project.                                                                                                                                                       |

MongoDB fits the graph best but every other table worst: users, sessions, connections and seen events are relations, and without foreign keys each deletion and each consistency rule becomes application code we would have to test. SQLite would work on one VM, and needs no server. It loses on safety by default (foreign keys off, loose types) and on concurrent writes, since our pollers write seen events while users save workflows. SQLite also has the smallest attack surface, since it opens no port, but PostgreSQL's port never leaves the Compose network, so only our server can reach it. PostgreSQL gives both the relations and the JSON without either trade-off.

## Practical evidence

The snippets below ran on a throwaway `postgres:18` container (PostgreSQL 18.7). They aren't project code: the real schema is in [`server/src/db/schema.ts`](../../server/src/db/schema.ts). The graph below uses the nodes-and-edges shape we later replaced with a list ([ADR 0001](../adr/0001-WORKFLOW-ENGINE.md)); the `CHECK`, the index and the cascades work the same on both. Better Auth names its table `user` and generates text ids unless `advanced.database.generateId` is `"uuid"`, so the real foreign keys follow that setting.

A workflow is one row, and its graph one `jsonb` value. The `CHECK` refuses a graph that isn't a JSON object, and deleting a user deletes their workflows and, through them, their seen events.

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

-- Which workflows use a node type, answered by the GIN index
SELECT name FROM workflows
WHERE graph @> '{"nodes": [{"type": "discord.post_message"}]}';
```

Observed: the query returns `CI failure`, and inserting `'[1,2]'` as a graph fails with `violates check constraint "workflows_graph_check"`.

Each seen event is stored with its workflow under a unique constraint. The hook inserts every event it polls, and only runs the workflow when a row comes back:

```sql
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

Observed: the first insert returns `run_123`, the second returns 0 rows, and a plain `INSERT` of the same pair fails with `duplicate key value violates unique constraint`. The check and the insert are one statement, so two overlapping polls can't both see the event as new. A new workflow's first poll runs the same insert and ignores what comes back, which records existing events without triggering. Deleting the user left 0 workflows and 0 seen events.

The same checks on SQLite 3.53.0 through `bun:sqlite`: `ON CONFLICT DO NOTHING RETURNING` behaves the same, but `PRAGMA foreign_keys` reads `0` on a new connection, a seen event pointing to a workflow that doesn't exist was accepted, and the text `'hello'` was stored in an `integer` column.

## Decision

PostgreSQL 18, run as a service of our `docker-compose.yml` with its data on a volume.

Accepted costs:

- One more container on the VM, with its memory, its updates and its backups (`pg_dump`), which Sefkan's infrastructure work takes on.
- Workflow graphs are checked twice: PostgreSQL only checks that the graph is an object, and the full shape is validated by the server's schema on save.
- Deduplication is at most once: the event is recorded before the workflow runs, so if the server stops between the two, that event never triggers. Retrying it would need a status on each seen event, which we leave out.
- `seen_events` grows with every polled event. Old rows will need a cleanup job, once we know how long a service can resend an old event.

## Sources

- PostgreSQL: [JSON types and containment](https://www.postgresql.org/docs/current/datatype-json.html), [jsonb indexing](https://www.postgresql.org/docs/current/datatype-json.html#JSON-INDEXING), [constraints and foreign keys](https://www.postgresql.org/docs/current/ddl-constraints.html), [INSERT ... ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT), [SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE), [bytea](https://www.postgresql.org/docs/current/datatype-binary.html)
- SQLite: [foreign keys](https://sqlite.org/foreignkeys.html), [type affinity](https://sqlite.org/datatype3.html), [STRICT tables](https://sqlite.org/stricttables.html), [WAL and concurrency](https://sqlite.org/wal.html), [JSON functions](https://sqlite.org/json1.html), [upsert](https://sqlite.org/lang_upsert.html)
- Security: [PostgreSQL security information](https://www.postgresql.org/support/security/), [SQLite and CVEs](https://sqlite.org/cves.html), [CVE-2025-14847](https://nvd.nist.gov/vuln/detail/CVE-2025-14847)
- MongoDB: [unique indexes](https://www.mongodb.com/docs/manual/core/index-unique/), [transactions](https://www.mongodb.com/docs/manual/core/transactions/), [schema validation](https://www.mongodb.com/docs/manual/core/schema-validation/)
- Better Auth: [database adapters](https://www.better-auth.com/docs/concepts/database)
- Job queues: [pg-boss](https://github.com/timgit/pg-boss), [Agenda](https://github.com/agenda/agenda)
