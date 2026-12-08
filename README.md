# <img src="public/icon.svg" width="36" height="36" align="top" alt=""> Roadmapper

Plans projects as Gantt charts on your own machine. Each project is one JSON
file in `projects/`, so Claude can read or fill a project directly. Git ignores
these files: your plans stay on your machine.

![Roadmapper with a sample project](docs/screenshot.png)

## Start

Needs Node.js 22.18 or newer, which runs the TypeScript server code directly.
The menu bar app needs macOS.

```sh
npm install
npm run dev        # http://127.0.0.1:5180
```

`npm start` builds once and serves the built app on the same port.

### In the menu bar

```sh
tray/build.sh      # once; builds ~/Applications/Roadmapper.app
```

Start Roadmapper.app (Spotlight works). A line icon appears in the menu bar.
A click on the icon opens http://roadmapper.localhost:5180 in your browser. The app builds and serves
Roadmapper in the background and stops it on "Quit Roadmapper" (right click). The right click also lists your projects and offers "Import project…", "Show projects folder" and "Open at Login". Its log is
`~/Library/Logs/Roadmapper.log`.

## Use

- Left: your projects. Type a name under the list to add one.
- Click a row: everything that task waits on lights up, the rest fades.
  Click it again or press Escape to clear.
- Click a track title to fold it. "‹ Today ›" scrolls the days.
- Circle at the row end, or a right click on a row or bar: set the status.
- Pencil at the row end, or a double click: edit the task (dates, status, owner, what it waits on).
- "Show dependencies" draws all arrows; the choice is kept in the browser.

## Import a project

```sh
npm run import -- launch.json
```

adds the file as a new project; an existing one is never overwritten. The
import format is short: only `name`, and per task `title` and `start`, are
required.

```json
{
  "name": "Launch",
  "tasks": [
    { "title": "Build", "track": "Dev", "owner": "Alex", "start": "2026-12-08", "end": "2026-12-10" },
    { "title": "Test", "start": "2026-12-11", "end": "2026-12-12", "status": "running", "waitsOn": ["Build"] },
    { "title": "Go live", "track": "Release", "start": "2026-12-14", "milestone": true, "waitsOn": ["Test"] }
  ]
}
```

| Field | Default | Meaning |
|---|---|---|
| `track` | the previous task's track, else "General" | group in the list |
| `end` | `start` | last day, inclusive; ignored for milestones |
| `status` | `open` | `open`, `running` or `done` |
| `owner` | empty | shown after the title |
| `milestone` | `false` | a diamond on `start` |
| `waitsOn` | none | titles of tasks that must finish first |

Tasks appear in file order. A mistake stops the import and names the task,
for example `task 2 ("Test"): waits on "Bild", but no task has that title`.

## A project file (as stored)

```json
{
  "name": "Website Relaunch",
  "tasks": [
    { "id": "release", "title": "Go live", "track": "Launch",
      "owner": "Alex", "start": "2026-12-14", "end": "2026-12-14",
      "status": "open", "milestone": true, "deps": ["copy", "banner"], "order": 4 }
  ]
}
```

`status` is `open`, `running` or `done`. A milestone has `end` equal to
`start`. `deps` holds the ids of tasks that must be finished first. The file
name (without `.json`) is the project id: lowercase letters, digits and dashes.

## Checks

```sh
npm run typecheck
npm test
```

## License

MIT, see [LICENSE.md](LICENSE.md).
