# TvDisplay User Guide

Use TvDisplay to upload media, build playlists, create screen/player links, and run those links full-screen on mini PCs feeding Just Add Power transmitters.

## Important Notes

- Uploaded media is saved to the shared Vercel media library when cloud storage is connected.
- Media stays saved until you click `Delete`.
- Uploaded videos play for their full video length.
- Images and generated slides play for 120 seconds.
- Media, playlists, screens, and schedules are available from other computers using the same deployed site.
- Each player downloads new media once and keeps a persistent local copy for smooth replay.
- If the dashboard shows `Local only`, cloud storage is not connected and changes are only saved in that browser.

## Basic Workflow

1. Open the TvDisplay dashboard.
2. Upload media.
3. Create a playlist.
4. Create or select a screen.
5. Assign the playlist to that screen.
6. Copy/open the screen player URL on the mini PC.
7. Connect the mini PC video output to a Just Add Power transmitter.

## Open the App Locally

From the project folder:

```bash
npx vercel dev
```

Then open:

```text
http://localhost:5173
```

If the app is deployed to Vercel, use the Vercel website URL instead.

## Upload Media

1. Click `Media` in the left menu.
2. Click the file upload button under `Upload local files`.
3. Select images or videos from the computer.
4. Confirm the uploaded items appear in the `Media Library`.

Playback timing:

- Videos play to the end of the video.
- Images play for 2 minutes.
- Generated slides play for 2 minutes.
- Large videos upload in chunks and may take a few minutes. The current video upload limit is 50 GB per file.

To remove media, click `Delete` on that media item.

## Create a Generated Slide

1. Click `Media`.
2. Enter a headline.
3. Enter a subhead.
4. Choose a style color.
5. Click `Create generated slide`.

Generated slides are useful for quick messages, promotions, announcements, or testing a channel before uploading real media.

## Create a Playlist

1. Click `Playlists`.
2. Enter a playlist name.
3. Add an optional description.
4. Check the media items you want in the playlist.
5. Click `Create playlist`.

The playlist will loop the selected media in order.

## Edit a Playlist

1. Click `Playlists`.
2. Find the playlist in the `Playlists` list.
3. Click `Edit`.
4. Check media items to add them, or uncheck media items to remove them.
5. Update the playlist name or description if needed.
6. Click `Save playlist`.

The player keeps the same screen URL. Assigned screens sync playlist changes in the background and start using the updated playlist after the current image or video finishes.

## Create or Assign a Screen

1. Click `Screens`.
2. Enter a screen name, such as `Bar TV Channel 1`.
3. Enter a location, such as `Main Bar`.
4. Choose the playlist that should play on that screen.
5. Add notes if helpful, such as `HDMI to J+P transmitter 3`.
6. Click `Create screen`.

Each screen creates its own player URL.

To change what an existing screen plays, use the playlist selector in that screen row. The player URL stays the same.

## Check TV Assignments

Open [TV Map](https://tv-displayope.vercel.app/#/tv-map) and select a TV on the floor plan or in the numbered directory. The preview keeps the expected content visible. Choosing another preview source only changes this map session.

- **TV number and player** means the numbered SignalDeck browser reported its current media. The timestamp and video position update every few seconds. The preview samples the media element, excluding other apps, browser controls and overlays.
- **Shared feed** shows a frame from one player running the assigned screen. Two players with the same URL may be at different points in a playlist. A shared preview cannot confirm an individual TV.
- **Live board source** loads the public Waitlist or Kitchen Board directly. Use **TV Hub** for the device's connection status. The map does not sign in to TV Hub, record the boards or verify the TV's input.
- **No player reporting** means the map hasn't received a recent player update. Check that the player is open on the latest build. A stale frame disappears after eight seconds. Close and reopen a preview or choose **Resume preview** after a five-minute pause.

### Connect an individual SignalDeck player

1. Select the TV on the map, check its SignalDeck source, and choose **Copy TV player link**.
2. In [TV Hub](https://onparwaitlist.com/tvhub), select only that TV. Set its custom website to the copied link and confirm when ready to restart playback. A standalone mini PC can open the link directly instead.
3. Repeat with a different numbered link for each independent player. Keep the same TV number when changing channels. Multiple receivers on one HDMI feed share one player.

The preview uses the existing public dashboard's access model. A TV number is a label supplied by the player URL, not an authenticated device identity. Anyone with dashboard access can request previews of shared signage. Do not put private media in the public library.

## Open a Player URL

1. Click `Screens`.
2. Find the screen you want.
3. Click `Open player` to test it.
4. Or click `Copy URL` and paste it into the browser on the mini PC.

The player page is the page you run full-screen on the signage computer.

## Use With BrightSign XC4055

SignalDeck includes an XC5 player URL for a BrightSign XC4055 with four HDMI outputs.

1. Click `Screens`.
2. Put the four channels you want on the BrightSign in the first four screen rows.
3. Click `Copy XC5 URL`.
4. In BrightSign Author, create an HTML5/web presentation that opens that URL.
5. Configure the XC4055 output layout as a 2x2 multi-output canvas.
6. Wire each BrightSign HDMI output into a Just Add Power transmitter.

The XC5 URL renders the first four SignalDeck screens as four separate zones. Each zone follows its assigned playlist and schedule.

For more than four unique channels, use another BrightSign player or another mini PC output for the remaining channels.

## Use With Just Add Power

For each channel:

```text
Mini PC browser player -> HDMI/DisplayPort output -> Just Add Power transmitter -> Network switch -> Just Add Power receivers -> TVs
```

Each different channel needs one independent video output into one Just Add Power transmitter.

Examples:

- 1 channel = 1 mini PC output + 1 J+P transmitter
- 2 channels from one Dell OptiPlex Micro = HDMI + DisplayPort-to-HDMI adapter
- 6 channels = usually 3 dual-output mini PCs or 6 single-output mini PCs

## Recommended Mini PC Setup

For each mini PC:

- Windows 11 Pro
- Chrome or Edge
- 16 GB RAM
- 256 GB or 512 GB SSD
- Gigabit Ethernet
- HDMI output
- DisplayPort output if running a second channel
- Sleep disabled
- Auto power-on after outage enabled in BIOS

## Kiosk / Full-Screen Setup

On the mini PC:

1. Open the player URL in Chrome or Edge.
2. Press `F11` for full-screen mode.
3. Confirm the correct playlist is playing.
4. Leave the browser open.

For a more permanent kiosk setup, configure the browser or Windows startup so the player URL opens automatically after reboot.

## Daily Use

To update content:

1. Open the deployed dashboard from any computer.
2. Go to `Media`.
3. Upload new images/videos.
4. Go to `Playlists`.
5. Create a new playlist with the desired media.
6. Go to `Screens`.
7. Use the screen row's playlist selector to assign the updated playlist.

Player screens check for shared updates automatically. They do not need to be refreshed; updates start after the current image or video finishes so playback is not interrupted.

If a TV is showing the wrong content, check:

- Is the TV's Just Add Power receiver tuned to the right transmitter/source?
- Is the mini PC powered on?
- Is the browser still open on the player URL?
- Is the correct playlist assigned to that screen?
- Does the dashboard show `Vercel saved` instead of `Local only`?

## Current Limitations

- There is no login/user management yet.
- Dashboard write routes do not have login protection yet.
- Player screens apply playlist changes after the current image or video finishes, so playback is not interrupted.
- A normal mini PC/channel must be configured separately. A BrightSign XC4055 can run up to four SignalDeck screen zones when configured as a multi-output canvas.
