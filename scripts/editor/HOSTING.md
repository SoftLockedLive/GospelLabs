# Content editor: hosted mode

The same editor as `npm run editor`, served as a private website (editor.softlockedlive.com) from a
locked-down container on the home server, behind Caddy `forward_auth` to Authelia. Local mode is unchanged
and stays the default; hosted mode runs only when asked for with `--hosted` (or `EDITOR_MODE=hosted`).

```sh
EDITOR_USERS=softlocked \
EDITOR_SOCKET_GROUP=caddy \
node scripts/editor/server.mjs --hosted --host editor.softlockedlive.com --listen unix:/run/editor/api.sock
```

Node 22.18+ and git are the only requirements (`npm ci` for the schemas' zod; no other dependencies).

## Flags and environment

| Flag | Env | Default | Meaning |
| --- | --- | --- | --- |
| `--hosted` | `EDITOR_MODE=hosted` | off | Turns hosted mode on. Without it, the hosted-only flags below are refused. |
| `--host <name>` | `EDITOR_HOST` | required | Public host name. Every request must carry exactly this `Host`; a save must carry `Origin: https://<name>`. |
| | `EDITOR_USERS` | required | Comma-separated Authelia user names allowed in, matched exactly against `Remote-User`. |
| `--listen <addr>` | `EDITOR_LISTEN` | `127.0.0.1:4100` | `host:port`, `[::]:port`, or `unix:/absolute/path.sock`. |
| | `EDITOR_SOCKET_GROUP` | none | Group (gid or name) given to the unix socket, so Caddy's group can connect. |
| `--branch <name>` | `EDITOR_BRANCH` | `content` | The branch saves are committed to. The editor won't start, or save, on any other. |
| | `EDITOR_GIT_NAME` / `EDITOR_GIT_EMAIL` | `SoftLocked Live Editor` / `editor@softlockedlive.com` | Author and committer of the editor's commits. |
| `--app <url>` | `EDITOR_APP_URL` | `https://gospellabs-test.softlockedlive.com` | Where Preview links open. |
| `--live-url <url>` | `EDITOR_LIVE_URL` | `https://gospellabs.softlockedlive.com/version.json` | The live app's version file, for what's live (both modes). |

## What hosted mode checks

- **Every request** except `GET /healthz` must have the configured `Host` and a `Remote-User` from
  `EDITOR_USERS`; missing or unknown is a 403. The page header shows who is signed in, the branch, and the
  last commit.
- **Saves** also need `Origin: https://<host>` and JSON, exactly as local mode needs a local origin.
- **Paintings:** `GET /art/<slug>-600.webp` and `-1200.webp` serve the images in `public/art` read-only (that
  name pattern only, regular files only, `image/webp`), behind the same Host and `Remote-User` checks. Choosing a
  painting (`POST /api/art-use`) is a save like any other: same Origin and JSON checks, same clean-tree check, and
  a commit of `src/content/art.json` alone ("Set the painting for <type> <id>: <slug>", or "Use the default
  painting for …" when the `uses` entry is removed).
- **`GET /healthz`** answers `{"ok":true}` for any Host with no sign-in and no data, for the container
  healthcheck: `curl -fsS --unix-socket /run/editor/api.sock http://localhost/healthz`.
- **Quotation and scripture checks** still fetch the originals from the Church's site (and BYU Speeches),
  so the container needs outbound HTTPS to them. If they can't be reached, the save is refused with a clear
  error and nothing is written.

## What's live

The header shows the live build ("Live: 4.5.0.0 (abc1234)") and how many items have changed since it; each
row and the edit form say **Live** or **Not live yet**, and a "Not live yet" filter lists the rest. The editor
fetches `--live-url` on the server (the page itself may only talk to the editor), reads the `commit` the
build names (from 4.5; next.config.ts records `git rev-parse --short HEAD`, and deploy.sh refuses a dirty
tree), and compares each item now with the same item at that commit (deployed.ts, git through git.ts).
Committing doesn't make an item live; deploying does. If the commit isn't in this clone's history (the
desktop deployed work `content` hasn't pulled yet, or a build from before 4.5), the header says "Live
version unknown here" and shows no badges. So the container also needs outbound HTTPS to the live site.

The review queue lists dated items (daily puzzles) by the day they go live, soonest first from today, then
dated items already out, then everything undated; "Due this week" lists AI drafts going live in the next
seven days (by the viewing device's date, as learners' puzzles open by theirs).

## The port must never be published

The editor trusts `Remote-User` because only Caddy can reach it, and Caddy sets that header from Authelia's
answer (`copy_headers`), replacing anything the browser sent. Anyone who can reach the port or socket
directly can claim to be any user. So: no `ports:` for this container, no host networking, no tailnet or
LAN route to it. Prefer the unix socket (`--listen unix:...`), mounted only into Caddy's container. With a
socket the editor removes a stale socket file on start (never any other kind of file), creates it with
mode 0660 (group `EDITOR_SOCKET_GROUP` when set), and removes it on a clean exit (SIGINT/SIGTERM).

```caddyfile
editor.softlockedlive.com {
	forward_auth unix//run/authelia/authelia.sock {
		uri /api/authz/forward-auth
		copy_headers Remote-User Remote-Groups Remote-Email Remote-Name
	}
	reverse_proxy unix//run/editor/api.sock
}
```

(Point `forward_auth` at however Authelia is reached on the server.) Caddy forwards the original Host, so
the Host check works over the socket as over TCP. To check the setup, a request straight to the editor
without `Remote-User` must get 403, and one through Caddy with a forged `Remote-User` but no Authelia
session must be sent to sign in.

## Git workflow

The container works in its own clone of the repository, checked out on `content`:

1. **Start:** the editor refuses to start unless the working tree is clean (no staged, unstaged, or
   untracked files) and `content` is checked out. Before each save it checks both again, and refuses with
   "nothing was written" if anything else has changed.
2. **Save:** after a save passes every check and is written, the editor commits exactly that file to the
   current branch: `Mark reviewed <type> <id>` or `Edit <type> <id>: <fields>`, with "Saved by <user> in the
   content editor." in the body, as `EDITOR_GIT_NAME <EDITOR_GIT_EMAIL>`. Git hooks and signing are off for
   these commits. If the commit fails, the file is put back and the save reports that nothing was saved.
   Saves run one at a time.
3. **Never pushes.** On the desktop, fetch the server's clone over SSH and merge or rebase it into `dev`
   when ready, for example `git fetch atlas-editor content && git log dev..FETCH_HEAD`, then
   `git merge FETCH_HEAD`. Bring `content` up to date with the desktop's work the same way in reverse (in
   the server's clone, with the editor stopped or idle: `git pull --ff-only <desktop> dev`), keeping the
   tree clean.

If the container's user doesn't own the clone, git refuses it as "dubious ownership"; set
`git config --global --add safe.directory <path>` for that user rather than changing ownership checks
system-wide.
