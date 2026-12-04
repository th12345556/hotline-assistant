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

## What this app does and doesn't do yet

**Does:**
- Chat-based shift assistant, gated behind a shared passcode.
- Looks up and updates Hotline Contacts records in Airtable (read + write).
- Lists open DIVA follow-ups for quiet-shift downtime suggestions.
- Works from a bundled copy of the Operator Manual and the Parental POA template,
  and says plainly when something isn't covered.

**Doesn't (yet):**
- No live Nextiva connection -- the assistant asks the operator what Nextiva shows,
  rather than checking it automatically. Nextiva doesn't currently offer this kind
  of integration; this would need Nextiva API access if that changes.
- The bundled Operator Manual and POA template are a **snapshot**, not a live sync
  with the Claude Docs versions. If those get edited, re-export their text and
  replace `data/operator-manual.md` / `data/poa-template.md`, then redeploy.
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
