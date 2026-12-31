# Routing and Ontime Cloud

Ontime also runs below a prefix, in Cloud and behind reverse proxies. Never assume `/`:

```text
local:  http://localhost:4001/timer
cloud:  https://cloud.example/client-hash/timer
```

## Client

- `apps/client/src/externals.ts` derives `baseURI`, `serverURL` and `getWebsocketUrl()`.
- Navigate with React Router, and get API and asset paths from `common/api/constants.ts`. Never add or strip the prefix by hand.
- Keep the query, the token and the navigation lock when you build a link.
- Browser storage which must not be shared between stages uses the existing scoped helpers.

## Server

- `updateRouterPrefix()` in `apps/server/src/externals.ts` reads `ROUTER_PREFIX`, and `server.ts` mounts the routes below it. A router's paths are relative to its mount.
- Sockets, redirects, cookie paths and share links keep the prefix. Session cookies are scoped to it, which keeps stages apart.
- Protected routers stay behind the auth middleware in `server.ts`.
- Share links use the address the client already reaches. Don't replace it with another interface of the server, which may be private.

## Cloud

- The generated markup says that a stage is in Cloud. The hostname or a prefix doesn't.
- Features of the local network, like OSC output, are off in Cloud. The client asks the `capabilities` flags in `externals.ts`, never `isOntimeCloud` or `isDocker`, and the server must agree.
- `CLOUD_WARNING` is a message which Cloud starts a stage with. The editor, cuesheet and operator show it, display views never do. Cloud reads and removes it at `/data/session/cloud-warning`. Anyone with write access can remove it, so never enforce anything with it.
- `START_WITH=project` says that the user already chose a project, which Cloud loads once Ontime is ready, so the welcome dialog doesn't open. It counts for every start with the variable, so Cloud only sets it on the first one. Add a value for another choice, and keep names and other free text out of it.

Test at the root and below a prefix.
