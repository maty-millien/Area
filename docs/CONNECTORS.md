# Connectors

How each service talks to its provider, what it needs on the server and what a user can reach through it. Tokens are stored encrypted per user and provider (`server/src/connections/store.ts`). A node that needs a connection fails with "Connect <provider> first" when the user has none.

## GitHub

| Item       | Value                                                                   |
| ---------- | ----------------------------------------------------------------------- |
| Server env | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`                              |
| OAuth app  | Callback `<BETTER_AUTH_URL>/api/oauth/github/callback`, scope `repo`    |
| Calls      | REST API `api.github.com` with the user's token, API version 2022-11-28 |

- **Action `github.workflow_run_failed`** (`repository`): polls the 30 latest failed GitHub Actions runs. Each run is an event keyed by its run id, publishing `branch`, `commit`, `author_email` (empty when GitHub doesn't give it) and `run_url`.
- **REAction `github.create_issue`** (`repository`, `title`, `body`): opens an issue and publishes `issue_url`.

**Access control**: every call uses the token of the workflow's owner, so GitHub decides what they can read or write. A 403 or 404 becomes "Your GitHub account can't access owner/name", a 401 asks to reconnect. `repository` must look like `owner/name`, checked when saving and again after substitution, so a reference can't point the request at another API path.

## Discord

| Item       | Value                                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------------------------- |
| Server env | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_BOT_TOKEN`                                           |
| App setup  | Callback `<BETTER_AUTH_URL>/api/oauth/discord/callback`, a bot user with the Message Content intent enabled |
| OAuth      | Scopes `identify bot`, permissions 68608 (View Channel, Send Messages, Read Message History)                |
| Calls      | REST API `discord.com/api/v10` with the bot token                                                           |

Connecting Discord adds the AREA bot to a server the user manages. Discord returns that server's id with the token, and AREA stores it with the connection. Connecting again replaces it.

- **Action `discord.new_message`** (`channelId`): polls the 50 latest messages. Each message is an event keyed by its id, publishing `author` (display name), `content` and `link`. Messages from bots are skipped, so a workflow that posts in the channel it watches doesn't trigger itself.
- **REAction `discord.post_message`** (`channelId`, `content` up to 2000 characters): posts as the bot and publishes `message_id`.

**Access control**: the bot can be in many servers, so before each call AREA reads the channel and checks it belongs to the server the user connected. Otherwise the node fails with "This channel is not in the Discord server you connected to AREA". Posts are sent with mentions disabled, so `@everyone` or a role in the content pings no one. Without `DISCORD_BOT_TOKEN` both nodes fail with "Discord is not configured on this server".

For channel ids, enable Developer Mode in Discord (Settings, Advanced), then right click a channel and choose Copy Channel ID.
