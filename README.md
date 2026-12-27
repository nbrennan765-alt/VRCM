# VRCM – Virtual Reality Career Mode
Stage 1: training pitch (WebXR + Three.js, for Meta Quest 3)

## Files and where they go
```
vrcm/
├── index.html          start screen, loads everything
├── README.md           this file
├── css/style.css       start screen + touch buttons
└── js/
    ├── main.js         game loop: ties everything together
    ├── config.js       ALL tunable numbers (speeds, ball, feet, dash, ratings)
    ├── world.js        the MAPS: Training stadium (starter), night stadium, club ground, training ground, Christmas (1 Dec–5 Jan)
    ├── ball.js         ball physics (drag, spin/curl, bounce, rolling)
    ├── feet.js         controllers → virtual boots, boot–ball contact
    ├── legs.js         VRFS-style lower legs (shin above each boot)
    ├── input.js        reads Quest 3 controller buttons/sticks/positions
    ├── locomotion.js   stick running, Grip sprint, sprint-with-ball limit, keeper dash
    ├── calibration.js  A+X calibration, boot height/spacing trims
    ├── hud.js          floating info panel in VR
    ├── menu.js         the deep-blue VR menu (Career, Free play, Maps, Customise, Settings)
    ├── career.js       career mode: your player, club, 38-gameweek seasons, table, upgrades
    ├── match.js        11 v 11 matches: AI teammates/opponents, keepers, restarts, clock
    ├── teams.js        the 20 Division 1 clubs, kits and (original) badges
    ├── online.js       online play: matchmaking, public practice (any map), private rooms
    ├── net.js          peer-to-peer connection (Trystero) + local test network
    ├── voice.js        voice chat in online rooms (3D voices, mute anyone / everyone)
    ├── remote.js       other online players (body, boots, legs, name, talking light)
    ├── flares.js       fans' flares + smoke behind the goals (goals, pre-match)
    └── desktop.js      Test mode for phone/laptop (no headset)
images/                 loading screen logo + start-page banner
audio/                  crowd, chants, goal horn, away fans' groan (tools/make_crowd_audio.py, make_goal_horn.py, make_boo.py)
```
Keep the folders exactly like this. Nothing to install: Three.js loads from a CDN.

## Put it online from your iPhone (free, GitHub Pages)
WebXR needs an https:// address, so the game must be hosted.
1. In Safari, sign up at github.com.
2. Tap **+ → New repository**, name it `vrcm`, set it to **Public**, tick **Add a README**, then tap **Create**.
3. Save `vrcm.zip` to the Files app, then tap it once to unzip it.
4. In the repo, tap **Add file → Upload files**, choose everything inside the unzipped folder (index.html, README.md, css, js), and tap **Commit changes**.
   Check that the repo shows `css/` and `js/` as folders. If Safari flattens the folders, use **Add file → Create new file** and type `js/main.js` as the name (the slash makes the folder), then paste in the code.
5. Go to **Settings → Pages**, set Source to **Deploy from a branch** with branch **main** and folder **/ (root)**, then tap **Save**.
6. After 1–2 minutes your game is at `https://YOUR-USERNAME.github.io/vrcm/`

## Play on the Quest 3
1. Put on the headset and open the **Browser** app.
2. Type `YOUR-USERNAME.github.io/vrcm` and bookmark it.
3. Choose Outfield or Goalkeeper, then press **Enter VR**. Allow the VR permission.
4. Stand up straight with your arms relaxed, then hold **A + X** to calibrate.

## Updating the game
Edit a file on GitHub (open it, then tap the pencil icon), then commit. Reload the page on the Quest after about a minute.

## Controls
| Action | Quest 3 |
|---|---|
| Calibrate boots | Stand straight, arms by your sides, hold A + X |
| Run | Left stick (you run the way you're looking) |
| Sprint | Hold Grip (10 s max, then jog only until it refills) |
| Dribble | Touch the ball with the controllers (your boots) |
| Volleys / overhead kicks | Boots follow your controllers anywhere, even above your head |
| Headers | The ball bounces off your head; nod into it for power |
| Shoot | Hold Trigger near the ball, then swing through it |
| Keeper dash | Trigger away from the ball, inside your own box only, 5 s cooldown |
| Keeper practice shot | Click the left stick |
| Menu | Hold Y (left controller) (point with a controller, pull trigger) |
| Call for the ball (career matches) | A |
| Ball to your feet | Tap B |
| Turn (smooth or snap — Settings → Turning) | Right stick left/right |
| Reset position | Click the right stick |
| Boot height / spacing | Hold X + left stick up/down, or X + right stick left/right |

## Status (honest)
- Tested in a desktop browser: the page loads, Test mode runs, kicks and ball physics work, and the keeper dash rules work.
- **Not yet tested on a Quest 3.** The VR code follows the WebXR standard, but expect to tune the numbers in `config.js` (running speeds, kick power) after your first session.
- iPhone Safari has no WebXR, so on the phone you only get Test mode.
- Online play and voice chat are tested with a same-browser test network and a fake microphone only. Real internet play between two headsets still needs a test with a friend.

## Coming in later stages
Goalkeeper hands plus the Y hands↔feet toggle and diving · AI teammates and opponents · matches · career mode (youth academy, transfers, training, ratings 60→99) · English divisions from the National League to the Premier League with promotion and relegation · fictional clubs, badges and kits.
