# Tizen TV ad blockers

Small, on-device ad blockers for streaming apps on Samsung Tizen TVs, packaged
as [Vetro](https://vetro.dev) Shards.

The aim is simple: keep the TV apps usable without ads. Each blocker is a
separate Shard, filters requests locally on the TV, and can be switched off at
any time.

> **Important: launch the app from Vetro.**
> These blockers only work when the streaming app is opened from the Vetro
> launcher. Opening it from Samsung's home screen or app list starts the app
> normally, without the Shard, so the ads will still play. Vetro has to be
> installed and used as the launch point on your TV.

## Projects

| App | Status | Folder |
| --- | --- | --- |
| Play (formerly GoPlay) | Done — v0.2.10 | [`goplay-vetro-poc`](goplay-vetro-poc) |
| VTM GO | Not started | — |
| VRT MAX | Maybe | — |

Play is the first blocker and the current reference for the others. VTM GO is
next. VRT MAX may follow.

## Requirements

- A Samsung Tizen TV whose firmware supports root access
- Vetro 0.7.0 or newer, set up as the launcher
- Developer mode enabled in Vetro Shards
- The streaming app you want to clean up installed on the TV

Whether a TV can be rooted depends on its model and firmware. Check
[Vetro's compatibility list](https://github.com/andrearicci93/vetro#compatibility)
for your TV. Root is required for two reasons: Vetro needs it to replace
Samsung's Home
screen and hand apps to Shards, and each Shard uses the `exec` permission to
start its app in debug mode so it can attach to it. Without root, Vetro can
still show diagnostics, but the blockers cannot work.

## Install

1. Open the [Releases](https://github.com/nerdifly/tizen-tv-adblockers/releases)
   page and download the latest `.vplugin`.
2. In Vetro Shards, enable Developer mode and install the file.
3. Turn the Shard on.
4. Launch the app from the Vetro launcher tile, not from the TV app list.

The launch step matters: Vetro can only hand the app to a Shard when the Shard
starts it. If you use Samsung's own home screen to open the app, the blocker is
not involved at all. More detail is in each project's README.

## How it works

Vetro Shards can intercept an app when it is opened from the launcher. A Shard
starts the app in web-debug mode, attaches to its web view, and filters matching
requests before they reach the player. Manifest-level ad breaks are removed only
when the structure is safe to rewrite; otherwise the original manifest is passed
through unchanged.

Everything runs on the TV. No proxy, DNS service or external server is needed.

## Building

The `.vplugin` format is a small JSON container with the manifest and source
files. To rebuild the Play Shard:

```sh
node scripts/build.js goplay-vetro-poc
```

The result is written to `dist/`. Edit `manifest.json` to change the version,
name or description before building a release.

## Disclaimer

These are unofficial community projects, not affiliated with the streaming
services, Telenet or Samsung. Use them at your own risk. If an app update breaks
a blocker, turn the Shard off and launch the app normally.
