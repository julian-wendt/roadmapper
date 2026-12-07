# Roadmapper

Plans projects as Gantt charts on your own machine. Each project is one JSON
file in `projects/`, so Git shows every change and Claude can read or fill a
project directly.

## Start

```sh
npm install
npm run dev        # http://127.0.0.1:5180
```

`npm start` builds once and serves the built app on the same port.

## Use

- Left: your projects. Type a name under the list to add one.
- Click a row: everything that task waits on lights up, the rest fades.
  Click it again or press Escape to clear.
- Click a track title to fold it. "‹ Today ›" scrolls the days.
- Circle at the row end, or a right click on a row or bar: set the status.
- Pencil at the row end, or a double click: edit the task (dates, status, owner, what it waits on).
- "Show dependencies" draws all arrows; the choice is kept in the browser.

## A project file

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
