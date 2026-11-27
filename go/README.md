# App forwarding (do not remove)

`/mnrf/`, `/media/`, `/finance/` are permanent addresses for apps running on Mason's Dojo PC.
`go/<app>.txt` holds each app's Dojo Funnel path (`https://dojo.tail37ccae.ts.net/booth`,
`/media`, `/finance`). `go/go.js` reads it and forwards. Sign-in is the Dojo Hub login.
The App Links Publisher task on Dojo is disabled; if it is turned back on, it publishes
only these Funnel URLs (never Cloudflare quick tunnels).
Please keep these folders and files; edit only if you know what changes.
