# Hotline Shift Assistant

A small web app for St. Louis Rapid Response Coalition / Ashrei Foundation hotline
volunteers: a chat-based assistant that walks a volunteer through a shift, looks up
and updates caller records in Airtable, and works from the hotline's Operator Manual
and POA template.

This is a real, running application -- not a mockup. To make it a link volunteers can
actually log into, you need to deploy it (about 15-20 minutes, no coding required) and
hand it two API credentials. This README walks through all of it.

## What you'll need before you start

1. **An Anthropic API key** -- this is what the assistant "thinks" with.
2. **An Airtable Personal Access Token (PAT) with real write access** to the
   "Rapid Response Coalition" base -- this is different from the interface-only
   access most volunteers have today.
3. **A Render account** (free) -- this is where the app will actually run.
4. **A passcode** you make up, that you'll share with volunteers to log in.

None of these get typed into a chat with Claude or anyone else -- you'll paste them
directly into Render's secret-storage fields in step 3 below.

## 1. Create your Anthropic API key

1. Go to https://console.anthropic.com and sign in (or create an account for the org).
2. Go to **Settings -> API Keys** and click **Create Key**.
3. Copy the key (it starts with `sk-ant-...`) somewhere safe for a minute -- you'll
   paste it into Render shortly. Anthropic API usage is billed separately from any
   Claude.ai subscription; a hotline-shift-assistant's usage is low-volume chat, so
   cost should be modest, but keep an eye on it the first week.

## 2. Create a real Airtable access token for this base

Today, your Airtable connection to "Rapid Response Coalition" is **interface-only**
-- fine for viewing shared pages, but it cannot reliably read/write the full table
the way this app needs to. You (or whoever administers the base) need to:

1. In Airtable, go to **https://airtable.com/create/tokens**.
2. Click **Create new token**. Name it something like `hotline-shift-assistant`.
3. Under **Scopes**, add:
   - `data.records:read`
   - `data.records:write`
4. Under **Access**, add the specific base **Rapid Response Coalition**.
5. Click **Create token** and copy it (starts with `pat...`). You'll paste this into
   Render in step 3.
6. If you (the token's owner) are not already a full **Editor**-level collaborator
   on the base itself (not just an interface), ask whoever owns the base to add you
   as a base collaborator with Editor access. Interface-level sharing alone is not
   enough for this token to work.

## 3. Deploy to Render

1. Go to https://render.com and sign up (free tier is fine to start).
2. Click **New -> Web Service**.
3. Choose **"Deploy an existing image or repo"** is not needed here -- instead, pick
   **"Upload" / "Public Git repository"** depending on what Render offers; the
   simplest path:
   - Create a free GitHub account if you don't have one, create a new empty
     repository (e.g. `hotline-shift-assistant`), and upload this whole folder's
     files to it (GitHub's web interface lets you drag-and-drop files in).
   - Back in Render, choose **New -> Web Service**, connect your GitHub account,
     and pick that repository.
4. Render will detect it as a Node app. Set:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Instance type:** Free is fine to pilot with.
5. Under **Environment**, add these environment variables (click "Add Environment
   Variable" for each):
   - `ANTHROPIC_API_KEY` -- paste the key from step 1
   - `AIRTABLE_TOKEN` -- paste the token from step 2
   - `VOLUNTEER_PASSCODE` -- make up a passcode volunteers will use to log in
   - `SESSION_SECRET` -- any long random string (mash the keyboard, or run
     `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
     on any computer with Node installed)
   - `GOOGLE_DOC_MANUAL_ID` -- the Operator Manual Google Doc's ID (see
     "Operator Manual (live Google Doc)" below). Optional, but without it the
     assistant only ever has the older bundled snapshot in `data/operator-manual.md`.
6. Click **Create Web Service**. Render will build and start it -- takes a couple
   of minutes the first time.
7. Once it's live, Render gives you a URL like
   `https://hotline-shift-assistant.onrender.com`. That's the real link -- share
   it with volunteers along with the passcode from step 5.

Note: Render's free tier "spins down" the app after 15 minutes of no traffic, and
takes 30-60 seconds to wake back up on the next visit. That's usually fine for a
hotline shift (someone's logging in right at shift start), but if it's annoying,
Render's cheapest paid tier (~$7/month) keeps it always on.

## 4. Try it

1. Open the Render URL, enter your first name and the passcode.
2. Say "yes, let's get started" or tell it what's in Nextiva.
3. Try a lookup: "look up Rosa M." (or any real name in your Hotline Contacts table)
   to confirm Airtable access is really working end to end.

## Operator Manual (live Google Doc)

The Operator Manual -- the thing new-caller scripts, escalation rules, and facility
info come from -- is no longer bundled into the app as a static file. Instead the
app fetches it live from a Google Doc, so anyone with edit access can update what
the assistant knows without a code change or redeploy.

1. A Doc called **"Hotline Operator Manual (Live)"** already exists in Drive with
   the Manual's content. Find its ID in the Doc's URL:
   `https://docs.google.com/document/d/`**`THIS_PART`**`/edit`.
2. Share the Doc so the app can read it: **Share -> General access -> Anyone with
   the link -> Viewer** (or **Editor**, if you also want link-sharing to double as
   how people edit it -- see the note below). This step has to be done from your
   own Google account; it isn't something an API call can grant on your behalf.
3. Also share it (as **Editor**) with anyone specific who should be able to update
   it -- other coordinators, say -- the usual way (their email address, not just
   the link).
4. In Render, set the `GOOGLE_DOC_MANUAL_ID` environment variable to the ID from
   step 1, then redeploy (or it'll pick it up on the next natural restart).

Once that's set, the app re-fetches the Doc's current text at most once a day
(cached in between so it isn't hitting Google on every message) and uses whatever
it finds. If the Doc isn't shared publicly yet, isn't reachable, or
`GOOGLE_DOC_MANUAL_ID` isn't set, the app quietly falls back to the bundled
`data/operator-manual.md` snapshot instead of breaking -- so it's safe to deploy
before finishing the sharing step above, and safe if Google is ever briefly
unreachable.

A note on "Anyone with the link -- Viewer" vs "Editor": Viewer is enough for the
app itself (it only reads the Doc's export, never writes to it) and is the
tighter default. Editor-by-link is simpler if you want any hotline volunteer with
the link to be able to fix a typo without being added by name, but it also means
anyone who gets the link -- forwarded, pasted somewhere, etc. -- can change what
the assistant tells operators and callers. Given what's in this Manual (phone
numbers, facility contacts, escalation steps), the safer combination is usually
Viewer for the link plus named Editor access for the specific people who maintain
it -- but that's a judgment call for whoever runs the hotline, not something this
app enforces.

## What this app does and doesn't do yet

**Does:**
- Chat-based shift assistant, gated behind a shared passcode.
- Looks up and updates Hotline Contacts records in Airtable (read + write).
- Lists open DIVA follow-ups for quiet-shift downtime suggestions.
- Works from the live Operator Manual Google Doc (see above) plus a bundled copy
  of the Parental POA template, and says plainly when something isn't covered.

**Doesn't (yet):**
- No live Nextiva connection -- the assistant asks the operator what Nextiva shows,
  rather than checking it automatically. Nextiva doesn't currently offer this kind
  of integration; this would need Nextiva API access if that changes.
- The bundled POA template is a **snapshot**, not a live sync with its Claude Docs
  version. If that gets edited, re-export its text and replace
  `data/poa-template.md`, then redeploy. (The Operator Manual itself is no longer
  in this category -- see above.)
- Individual volunteer accounts -- everyone shares one passcode and shows up as
  whatever first name they typed. Fine for a small trusted group; worth revisiting
  if the team grows or you want to see who logged a given note.
- No legal review of the POA template's wording -- have an attorney on the team
  check it before it's relied on for real cases.

## Local testing (optional, for whoever maintains this)

```
cp .env.example .env   # then fill in real values in .env
npm install
npm start
```
Visit http://localhost:3000.
