# Everglow Christmas Park

This is a standalone copy of the version 10 game. It includes the 3D park, avatar editor and textures, multiplayer rooms, overhead text chat and ice racing. The original project ID and live database are excluded. This copy runs its own rooms, separate from the published ChatGPT park. Voice chat is absent in this version.

## Run on your computer

Use Node.js 24.x (tested on 24.24.0). Open a terminal in the folder containing package.json. Keep the hidden .openai folder when copying the project. Its generic hosting.json file is used by the build. The build installs the locked WebSocket dependency with npm ci.

```sh
npm run build
npm test
npm start
```

Open [the local game](http://localhost:4173) in two tabs. Enter different names and join the same room. Send a message from one tab and check the other. The provided WebAssembly file is ready to use. Its C source and optional rebuild script are in src/.

## Deploy from GitHub to Render

1. In the [Render dashboard](https://dashboard.render.com/), create a Blueprint and connect boyax18/Everflow-Park on main. Keep render.yaml at the repository root.
2. Review the single free Node web service, then apply the Blueprint. If you prefer a manual Web Service, set NODE_VERSION to 24.24.0, use `npm run build && npm test` to build and `npm start` to start. The server uses the port Render assigns.
3. Open the generated HTTPS address and check that two browsers can join the same room, chat and race. Share that URL for this separate park.

Keep one server instance. The Node server streams movement to other authenticated players in the same room via /api/live. HTTP sync remains available if the connection drops. Enable the FPS and ping display in Settings to check the connection. The room limit is 50 players. Test your host under load before scheduling a full event.

By default, SQLite runs in memory. A restart clears sessions, messages, reports and race state. Free instances can spin down when idle. For persistent storage, mount a persistent disk on a plan that supports it and set PARK_DB to a SQLite file on that mount. Keep the database out of Git.

[Render web services](https://render.com/docs/web-services) · [Blueprint settings](https://render.com/docs/blueprint-spec) · [Free service limits](https://render.com/docs/free)

## Winter games

Follow the two lit boardwalks beside Cabin 5. Walk into Twin Forts for Snowball Battle or Aurora Run for Freeze Tag. You can explore without joining. Press E or tap the game prompt to join from the gate. Hide and Seek uses the main park.

Press R to open or close Games, including the current match menu. Closing the menu keeps you in the lobby or match. Use a private room at entry for an invite-only match. Copy the room invite in the lobby and choose the same game. Each room has one concurrent lobby per mode. Select Ready up to start a five-second countdown once everyone is ready. Click the timer to check scores or leave. Results last up to a minute. Play again requests a rematch. Remaining players must agree before the next lobby opens. After one minute only players who opted in stay. Spectators can leave without affecting results.

- In Snowball Battle at Twin Forts, hold Q and move the mouse, or hold and drag the snowball button. The dotted arc shows the path. Charge for 1.25 seconds for maximum range. Release to throw. Esc, right-click or dragging onto Cancel aborts the shot. Three hits cause a three-second respawn.
- In Hide and Seek in Christmas Park, the seeker waits 30 seconds. Use E or tap Tag near a visible hider. Found hiders watch the seeker.
- In Freeze Tag at Aurora Run, taggers freeze runners on contact. Hold E or the rescue prompt near a frozen runner for two seconds to free them.

Explore while waiting lets you move around your playground. Use Ready, Invite or Leave at the top. If the lineup changes during countdown, confirm readiness again. Blocked players appear as anonymous participants for game actions and their chat stays hidden.

Enter opens chat. Press Enter again to send and close, or close an empty chat. Use the Send button to keep chatting. Press B to open or close Emotes. History searches the current session. Match chat stays separate from the park. Team messages are restricted to that side. Spectators speak in a separate channel. Scores and positions belong to the room and expire after inactivity.

Node applies the SQL migrations at startup. Apply drizzle/0002_matches.sql and drizzle/0003_match_chat.sql to D1 before updating an existing Worker. Match messages are retained for reports with their channel and recipient IDs. Joining the park clears messages older than 24 hours and reports older than 30 days. Keep public/bounds.js aligned with the world geometry when changing the park. Run npm run build and npm test before release.

### Movement and voice

In the park, E uses the nearby interaction prompt. If it opens a panel, press E again to close it outside a text field. Outdoors, hold Q or the snowball button to aim and release to throw, even near prompts.

Use E or the door prompt to open or close a cabin door from either side. Walk through the open doorway to enter or leave. Players in the same room share the door state.

Jump toward a low, flat surface with Space or Jump. Land on a bench, sofa, coffee table, gift box or low obstacle, then walk off or jump again.

Press C to duck or V to crawl. On touchscreens, tap Duck or Crawl. Repeat the same action to stand or switch directly between poses. Hold Shift or toggle Run to move faster. Jumping stands you up. Press Z to switch between first and third person, including during Ice Race. X enters shoulder view and swaps sides.

Open Chat to switch Mic and Speaker independently. Both start off. Voice goes to listeners in the indicated channel. Match voice includes both teams even if you select team text chat. Spectators and active racers have separate channels. Closing Chat keeps voice active with quick controls on screen. The wave beside a name indicates speech. In Hide and Seek, speaking names appear without spatial markers during the round.

Voice requires HTTPS or localhost, microphone permission to speak, and the Node WebSocket server used on Render. HTTP fallback and the separate Worker build support text only. The server relays short voice packets without storing them, with at most four simultaneous voices per listener. Mute or block from a player's profile to silence them. Changing voice channels, losing the connection or hiding the tab switches voice off.
