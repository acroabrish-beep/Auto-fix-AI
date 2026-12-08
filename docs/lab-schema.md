# Lab Schema Documentation

## Overview

This document describes the Appwrite schema and the save semantics for the
Interactive Automotive Lab (`/lab/engine-basics`). The lab is an educational
simulator only: every reading is simulated and is **not** real OBD-II or vehicle
data.

## Module linkage (`moduleId`)

The lab is attached to a `learning_modules` document, not to a new id invented in
the UI:

- `seed-learning.js` seeds the module with the document id `engine-basics`
  (`MODULES[0].id`).
- `LearningModule.tsx` links to the lab with `/lab/${module.$id}`, so the
  `engine-basics` module navigates to `/lab/engine-basics`.
- `App.tsx` serves that static route with `LabPage`, and `LabPage.tsx` saves
  attempts with `moduleId = 'engine-basics'`.

If a future module needs its own lab route, pass its `learning_modules.$id`
through the route instead of adding another hard-coded id.

## Table: `lab_attempts`

One row per finished exercise attempt. Table id is exported as
`LAB_ATTEMPTS_TABLE_ID` from `src/lib/appwrite.ts`.

| Column | Type | Size / Notes |
|--------|------|--------------|
| `$id` | String | 36 chars (generated with `ID.unique()`) |
| `userId` | String | 36 chars, authenticated Appwrite user id |
| `moduleId` | String | `learning_modules` document id (`engine-basics`) |
| `exerciseId` | String | Exercise id from `EXERCISES` (e.g. `resting-voltage`) |
| `score` | Number (integer) | Percentage, `0`–`100` (see formula below) |
| `durationSec` | Number (integer) | Seconds spent in the exercise |
| `mistakes` | Number (integer) | Number of wrong submissions (`result.mistakes.length`) |
| `passed` | Boolean | Whether the exercise pass threshold was reached |
| `completedAt` | String (ISO 8601) | `new Date().toISOString()` at finish |

Permissions: `read` for the authenticated owner (`Role.user(userId)`). The save
path verifies `account.get().$id === userId` before writing.

### Score formula

`LabBench` reports a raw score and a maximum score. The attempt stores a
percentage so scores are comparable across exercises:

```ts
const percentage =
  result.maxScore > 0
    ? Math.round((100 * result.score) / result.maxScore)
    : 0;
```

Example: `35 / 40` raw points → `Math.round(87.5)` → `88`.

`mistakes` is the count of wrong submissions, not the list of reasons:

```ts
mistakes: result.mistakes.length
```

## `saveLabAttempt` return value

```ts
{
  saved: boolean;
  offline: boolean;
  savedRemotely: boolean;
  row?: LabAttempt;
}
```

- `savedRemotely: true` only when the Appwrite `createRow` call succeeds.
- `savedRemotely: false` when the session is missing, when the server write
  fails, or when the attempt is kept only in `localStorage`.

## Save UX rules (`LabPage`)

- **No signed-in user:** the attempt is not saved and the page shows the
  sign-in message (`lab.sign_in_to_save`).
- **`savedRemotely === true`:** no warning is shown.
- **`savedRemotely === false`:** the page shows exactly `progress not saved`.
- **Save throws:** treated as not saved, so `progress not saved` is shown.

## Offline fallback

When the Appwrite session or server write is unavailable, `labService` keeps the
attempt in `localStorage` under `autofix_ai_lab_attempts_v1` so the exercise
result is not lost. The local list is also used to show each exercise's best
saved score on the lab landing list.

```json
[
  {
    "userId": "...",
    "moduleId": "engine-basics",
    "exerciseId": "resting-voltage",
    "score": 88,
    "durationSec": 42,
    "mistakes": 1,
    "passed": true,
    "completedAt": "2026-01-01T00:00:00.000Z"
  }
]
```

## Best saved score

The lab landing list shows each exercise's best saved score as a percentage. It
is computed from the attempts returned by `getModuleLabProgress` (server rows
plus local fallback rows), taking the maximum `score` per `exerciseId`.
