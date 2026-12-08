# Play (GoPlay) ad blocker

A Vetro Shard that removes ads from the Play app (formerly GoPlay) on Samsung
Tizen TVs.

This is an early build. It relies on how the Play app loads its video, so a Play
update can break it. If an episode stops playing, turn the Shard off and open
the app normally.

> **Important: open Play from the Vetro launcher.**
> The blocker only works when Play is started from Vetro. Opening Play from
> Samsung's home screen or the TV app list bypasses the Shard completely, and
> the ads will still play. Vetro must be installed and used as the launch point
> on your TV.

## What it does

When you open Play from the Vetro launcher, the Shard starts the app, attaches
to it, and filters ad requests before the player can load them. Where it is safe
to do so, it also removes confirmed ad breaks from the video manifest. The
filtering happens on the TV. Nothing is sent to an external service.

## Requirements

- A Samsung Tizen TV whose firmware supports root access
- Vetro 0.7.0 or newer, set up as the launcher
- Developer mode enabled in Vetro Shards
- The Play (GoPlay) app installed

Whether a TV can be rooted depends on its model and firmware. Check
[Vetro's compatibility list](https://github.com/andrearicci93/vetro#compatibility)
for your TV. Root is required: Vetro needs it for the launcher, and this Shard
uses the `exec` permission to start Play in debug mode so it can attach to it.

## Install

1. Download `goplay-vetro-poc-0.2.10.vplugin` from
   [Releases](https://github.com/nerdifly/tizen-tv-adblockers/releases).
2. Open Vetro Shards, enable Developer mode, and install the file.
3. Turn the Shard on.
4. Open Play from the Vetro launcher tile.

Open Play from the Vetro tile, not from the TV's app list or Samsung's home
screen. The Shard can only take over the app when it handles the launch. If you
start Play any other way, ads will appear as usual.

## Using it

- The Shard starts filtering automatically once Play is open.
- Open the Shard page to see the connection state and a live request log.
- Manifest ad skipping is on by default. If a video will not start, turn it off
  on the Shard page and reload the episode.
- There is an optional ad-fragment test for troubleshooting. Leave it off for
  normal use.

## Troubleshooting

- **Ads still appear** — check that Play was opened from the Vetro tile and that
  the Shard page says the filter is active.
- **A video will not start** — turn off manifest ad skipping and reload Play.
- **The inspector is unavailable** — restart Play from the Vetro tile. If it
  keeps failing, the current Play version may no longer support this method.

## Privacy

The in-memory log keeps up to 500 recent requests with method, type, host and
path, status and size. Query strings, cookies, headers and page content are not
recorded, and the log is cleared when the Shard stops.

## Disclaimer

This is an unofficial community project. It is not affiliated with Play,
Telenet or Samsung. Use it at your own risk.
