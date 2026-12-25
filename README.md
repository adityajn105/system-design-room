# Design Room

Practice system design and ML interviews on one whiteboard with typed answers or local speech recognition. Design Room runs on a single user's Mac. Each installation uses its own credentials and history.

## Quick start

Install Node.js 24 or newer. From the extracted project directory run the following commands.

```sh
npm ci --ignore-scripts
npm start
```

Open [Design Room](http://127.0.0.1:4637). You can draw and type immediately. To get replies, sign into an installed Codex or Claude Code CLI, configure an API below, or choose an available local model. Voice setup is optional and described under **Setup and troubleshooting**.

## Settings

Open **Settings** in the top bar. Stop live audio first. Opening Settings pauses the interview timer. Changes take effect without restarting.

- **OpenAI or Anthropic** — Choose **Add key**, supply your provider key and a model ID, and choose **Test connection**. The server looks up the model without generating text. The key needs permission to read model information. This check cannot guarantee generation, billing, vision or reasoning support. Use a model that supports images. Turn off automatic effort if your model rejects it. **Save API** checks the key again. Choose **Use … for interviews** to switch. Both saved providers remain available in the model selector. Direct API requests can cost money independently of CLI plans.
- **Manage** — Leave the secret blank to keep the saved API key when editing a model. Paste a new key to replace it. **Remove key** forgets the local copy. Revoke compromised keys at the provider. Removing the active key requires selecting another interviewer or reconnecting.
- **MongoDB** — Optional. Use your own database and a user with read/write access to `design_room`. For Atlas, allow your current IP, copy the driver URI, and supply the database credentials with special characters percent-encoded. Standard Atlas SRV and loopback MongoDB connections are supported. Remote connections require TLS. **Test connection** checks read and update permissions without modifying session data. **Save & sync** merges this Mac's interviews and private notes with `design_room.sessions`. For each session the newest timestamp wins, including deletions. Use a separate database instance for each person. Anyone with read access can decompress your interviews. Only connect a trusted database.
- **Disconnect** — Stops syncing and removes the local URI. Both copies of existing data remain. Connecting a new target can copy existing history there. **Session history** shows the last successful sync.

### Personal data and distribution

This is a local, single-user server. Keep it on loopback. Anyone able to access its local API as a trusted local client can use the configured connections. Do not expose it through a public port, tunnel or shared web host. Distribute the source so each user runs a separate copy. A shared deployment needs authentication, per-user data isolation and server-managed secrets.

API keys and the database URI are stored in plaintext files with owner-only permissions in `~/Library/Application Support/Design Room`. They are sent from the form to the local server when you test or save. Saved secrets are never returned to the UI, embedded in session records or included in exports. Protect your account and backups. Keep credentials, database files, logs, exported sessions and virtual environments out of source control. Share only the source package. The Mac build is locally signed and requires separate signing and notarization for general distribution.

## Installed Mac app

Open **Design Room** from Spotlight or your user Applications folder after signing in. The Mac app starts the local server and opens [Design Room](http://127.0.0.1:4637) in your default browser. For the first import, open the app in the browser profile you previously used. Clicking the Dock icon opens the room again. Stop live audio before quitting the Mac app with Command-Q. No login item is installed.

**Start Design Room.command** remains available as a fallback. When using the command launcher on its own, leave that Terminal window open and press Control-C there to stop the server.

## Live interviews

Choose the model below the composer, then **Start live interview** and **Start listening**. The interviewer reads the current question, then listens as you talk and draw. No Send button is needed. The microphone stays open during drawing, inference and playback. Begin speaking again to cut off the voice, or choose **Skip voice**. Use headphones to reduce echo. The built-in macOS speech service reads each question locally.

- **Natural conversation** is the default. After about 2.3 seconds of quiet, or longer for a list, the model can judge whether your last thought is complete. It can ask one relevant question or stay silent. You do not need a special phrase. Direct questions take priority. Each check may use provider quota, even for silence.
- **Wait for my cue** lets you explicitly hand over the conversation. Take time to think, draw, or list requirements. A pause by itself never triggers a follow-up. Ask a direct question like “Should we support video uploads?” for a short answer. The interviewer can ask a focused question when you explicitly finish a topic, for example “That covers functional requirements.” Say “Any questions?” or “Over to you” to invite one. If the interviewer misses your question or you want to hand over explicitly, choose **Your turn** after you finish speaking. It responds to the latest turn. To invite a new question, say “Any questions?”
- **After long pauses** also allows an occasional probe after at least 55 words, nine seconds of quiet and 90 seconds since the last response. **More frequent follow-ups** uses 30 words, five seconds and 45 seconds. Direct questions and invitations bypass these thresholds. The model can still choose to stay silent. **Your turn** is available when the interviewer is listening or evaluating a pause. While the app is transcribing or preparing a reply, wait for it to finish.
- In all modes, the app waits until you stop speaking. Speaking again while a response is being prepared cancels it. You can also cut in during playback. Select a different style the next time you start live audio.
- Local Whisper transcribes short overlapping audio blocks. The app automatically sends transcript and current board context to the selected model as you go. CLI startup and model reasoning add a variable delay. A hosted check can use quota even when the model waits. The manual Speak option remains available if you want to edit the draft first.
- **Pause** releases the microphone, stops spoken playback, cancels the pending question, and pauses the clock. Already captured speech finishes transcribing locally. **Resume** starts listening again. **Stop live** returns to manual mode. **Finish** closes live audio before a review. Reloading the page does not turn on the microphone.
- You lead the interview on one blank canvas. The clock shows the overall time. The interviewer can challenge a decision as you work. Live capture stops at the end of the round.

## How the interviewer manages the round

You decide the order. The interviewer privately tracks decisions, gaps and deferred questions. It gives you room to finish a list or change topics, limits secondary details to one question, and spends more time on the most consequential risks. It can rephrase a question once or make an extra challenge for a serious flaw. The last three minutes of a 45-minute round or four minutes of a 60-minute round are reserved for a summary. These prompts stay off the canvas until the interviewer speaks.

The 32 built-in problems each have a private set of illustrative constraints. With a blank board, clear requests for these facts can be answered immediately on this Mac. Once you draw or write, your questions go to the model with the latest committed board. Custom problems, ambiguous requests and existing interviews with earlier commitments go to the selected model. Explicit constraints and previous answers take priority.

## Model and effort

With automatic effort enabled, GPT and Claude use **Low** effort by default in live mode, including direct questions and **Your turn**. Turn off **Faster live replies** for that live session to use your manual setting. **Finish** switches feedback and post-interview Q&A to **High**, including when you reopen a saved debrief. The model stays the same. If the model lists no support for a requested level, Design Room uses the manual setting or CLI default. Manual interview turns keep your chosen effort. These settings leave your CLI configuration unchanged.

Click the model name below the answer box or open **Interviewer settings**. Choose a CLI, model and reasoning effort, then save. These selections apply to the app only. Stop live mode before switching providers. Before a response you see the configured selection, which may be an alias. Afterward each generated question shows its model and effort. Hover for the exact model ID and setting source. Live responses use the configured model and effort unless the CLI reports a more specific value. If a provider rejects a combination, return to its defaults. The built-in opener comes from the interview template.

## First round

1. Start with the news feed problem on a blank board or choose **New interview**. Select system design or ML system design, the problem or your own prompt, level, duration and model.
2. Clarify the problem with the interviewer. Choose **Speak**, allow microphone access, talk while you draw, and press **Stop**. Whisper produces an editable draft. Press Enter or the up arrow to submit. Shift-Enter adds a line. Type whenever you prefer.
3. Use the speaker button for spoken questions, or play a single question beside the interviewer’s name. Playback uses a local English system voice when available. **Ask me** requests a follow-up about the current drawing and conversation without submitting the draft.
4. The clock starts when you launch a new round or begin answering the opening question. Click the timer to pause. You can keep drawing and typing when time runs out.
5. Choose **Finish**, then **Finish & get feedback** for an assessment or **Discuss now** to start with your own question. Either option ends the timed round and keeps the conversation on screen.

## Debrief and session history

**Finish & get feedback** creates a level-specific practice assessment. Expand a category for each checkpoint and its evidence. Select a timestamp or **View board** to inspect the source, then **Back to score** to return. The review separates specific corrections, missing evidence and suggested drills. To update an older written review, open the session in **Session history** and choose **Get detailed score** in **Feedback**. The earlier review is retained in the export.

The private guides define the skill areas and level expectations. The app assigns equal weight to 20 checks per track, four per system design category or five per ML category. Each check receives 0 for missing or incorrect evidence, 1 for partial evidence or 2 for a clear demonstration at the selected level. The server totals the points out of 40 and multiplies by 2.5. These are practice scores. A missed topic can reflect the interviewer's pacing, and model judgments may vary.

- **Save** beside the send arrow confirms that the transcript, including follow-up questions and replies, is stored by the Mac app and reports whether Atlas sync has completed. Autosave stays on. Unsent text stays in the draft field. Use **Export** for a new Markdown copy with the follow-ups under the interview transcript.
- Type a follow-up or use **Speak**, then **Stop** and send the transcript. Ask why a decision was weak, how to improve your answer, or request a practice question. You can request feedback later if you skipped it.
- Scroll up to the original conversation. **Discuss** quotes a specific turn in an editable question. **View board** shows the drawing associated with a turn. The replay slider steps through committed edits, including later changes. **View original** displays the board as you left it at the end of the interview. **Continue drawing** returns to your latest editable version on the same canvas.
- **Session history** opens active or completed sessions. Completed sessions reopen with the transcript, feedback, discussion and latest drawing. The session remembers its selected interviewer. Earlier versions of the app saved only the latest board. Those sessions import automatically and replay starts with the next edit.
- **Export** saves a Markdown file with the conversation, feedback, board descriptions, private notes and dictation text. Use the board download button for a PNG of the displayed drawing. **Delete current** removes the session and its revisions locally and queues the deletion for Atlas. A marker containing the ID and time prevents re-import.

## Drawing

Drag to draw. Click once with a shape tool for a default size. With Select active, double-click or double-tap a text box, rectangle, ellipse or database to change its label. Alternatively, select the shape and choose **Edit text**, press Enter or press F2. Use the alignment buttons on a selected shape or while typing. Choose left, center or right, then top, middle or bottom. Drag to set the text box width or resize it with the bottom-right handle. Long text wraps and the box grows vertically. Enter saves, Shift-Enter adds a new line and Escape cancels the edit. Historical snapshots remain read-only. Choose **Continue drawing** to edit the latest board. Select a shape to move it or drag the lower-right handle to resize it. Draw arrows from one shape to another to keep connections attached. Use the color swatch to change a selected shape or future strokes.

| Shortcut | Tool |
| --- | --- |
| V / H / P | Select, pan, pen |
| R / O / D | Rectangle, ellipse, database |
| A / T / E | Arrow, text, erase |
| Space + drag | Pan |
| Delete / Backspace | Remove selection |
| Command-Z / Command-Shift-Z | Undo / redo |
| Pinch / two-finger scroll | Zoom / pan |

Click the zoom percentage to fit the drawing. On an older board, **Clear example** removes starter elements and their attached connectors. Clear and erase can be undone.

## Models and privacy

The app binds only to the Mac's loopback interface. **GPT via Codex** is the default. Change it using the model name below the composer or the settings button. **Claude Code** uses the provider configured for your installed Claude CLI. Both run non-interactively and use your normal account, plan, provider settings and limits. CLI requests run in a fresh process. Direct API connections use the OpenAI Responses API or Anthropic Messages API through the local server. The app supplies the scenario, time, recent transcript with initial context, diagram labels and connections, and a PNG of the board when it contains objects. Live turns include a scaled image even for fully labeled diagrams. **Board attached** means the snapshot was sent with that turn. Say “Please check my whiteboard” to request a specific review. Finish an open label with Enter or click outside it. If you edit while an explicit board check is pending, the app cancels the stale response and checks again when the edit settles. A debrief includes the review, previous follow-ups and the selected drawing alongside the final board. Long conversations may be shortened for model context while the full transcript remains in history. The hosted provider can process and retain this information under your account settings. Avoid confidential data on the board.

**Apple Intelligence** is an optional on-device alternative. **Ollama** requires a running local server and an installed model. These options receive a text description of the board. Use labels and arrows for legible context. Long sessions are condensed by retaining the start and latest turns, with a shorter limit on Apple Intelligence. Feedback can miss details from the middle of long interviews.

Manual speech is recorded in clips of up to five minutes. The app transcribes audio in memory with the cached English Whisper model. It never saves microphone recordings. Generated question audio is converted in a temporary directory and removed after playback data is sent. A failed manual clip can be retried. Private notes and unsent drafts are excluded from model requests. Live transcripts appear in the conversation. The original text from manual dictation also appears under **Private notes** in **Dictation and drafts**, even if you edit the text before sending. Finish or stop recording before closing the page so Whisper can finish transcribing.

## MongoDB Atlas and offline saves

**Session history** shows the sync status and the time of the last successful sync with Atlas in your local time zone. The timestamp advances only after a successful check or upload with no pending changes. **Sync now** retries immediately. Each session has one compressed document in the `design_room.sessions` collection. The transcript, board and revisions, feedback, scorecard, private notes, interviewer configuration and debrief are included. Existing private notes sync automatically after upgrading. Notes remain excluded from interviewer and scoring prompts. Microphone recordings are never saved. Draft dictation and unsent messages stay on the Mac and may appear in manual exports.

The server commits edits to a local SQLite cache in `~/Library/Application Support/Design Room` before syncing to MongoDB. While offline, saves remain queued and retry every 30 seconds while the app runs. The cache also lets you reopen interviews offline. If the network address changes, update your single IP entry in Atlas Network Access. Avoid concurrent edits across windows. Reopen history to pick up changes from another browser.

The first visit from a previously used browser copies its older sessions without deleting the original backup. Existing IDs are skipped on later visits. New session data never writes to IndexedDB or localStorage. Preferences such as speech and model defaults still use browser storage. Export any sessions you want to back up separately.

The server reads the Atlas connection from an owner-only `atlas-uri` file in the Mac app support directory or from `DESIGN_ROOM_MONGODB_URI`. An environment override takes precedence and locks connection changes in the UI. Keep the URI private. The database user needs read/write permission only on `design_room`. The server binds to loopback. For isolated testing set both `DESIGN_ROOM_HOME` to a temporary directory and `DESIGN_ROOM_MONGODB_URI` to a test database server.

## Setup and troubleshooting

- Use Node.js 24 or newer. The installed app includes its MongoDB driver. For a fresh checkout run `npm ci --ignore-scripts` first. In Terminal, from this directory, run `node server.mjs`. The Mac launcher can rebuild the optional Swift helper with Xcode command line tools on macOS 26 or later.
- If a CLI turn fails, verify the CLI in Terminal with `codex login status` or `claude auth status`. Check provider access and usage limits. Choose Retry to resubmit the last request.
- Allow microphone access in the browser site settings and macOS System Settings under Privacy & Security. After changing access, reload the page. The input language is English.
- The speech adapter checks `DESIGN_PYTHON`, a project `.venv`, the app support environment below, then `python3`. To enable local English speech recognition, install uv and run the following. The final command downloads the base.en model if absent.

```sh
speech="$HOME/Library/Application Support/Design Room/speech-env"
uv venv --python 3.12 "$speech"
uv pip install --python "$speech/bin/python" faster-whisper==1.2.1
"$speech/bin/python" -c 'from faster_whisper import WhisperModel; WhisperModel("base.en", device="cpu", compute_type="int8")'
```

Restart Design Room after changing the speech setup. To choose a different cached Whisper model set `DESIGN_WHISPER_MODEL` before starting the server.

The interviewer uses the system design and ML frameworks as a private rubric. Candidates choose their own order. The app does not read private framework files at runtime.


## Building the Mac app

Run `macos/build.zsh "$TMPDIR/design-room-builds"` from the source directory. It prints the path to a locally signed app containing the current server and web files. Quit the previously installed app before installing a new build. It uses the existing Node.js, CLI installations, Python environment and cached speech model on this Mac. The app bundle contains no sessions or account credentials.
