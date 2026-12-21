const fs = require("fs");
const path = require("path");

// Local snapshot, used only if the live Google Doc isn't reachable (not shared
// publicly yet, network hiccup, GOOGLE_DOC_MANUAL_ID not set, etc). Keep this
// reasonably current by occasionally re-exporting the Doc and replacing this
// file, but the Doc is the real source of truth day to day.
const FALLBACK_PATH = path.join(__dirname, "..", "data", "operator-manual.md");

// How often to re-fetch the live Doc. A day is plenty for a reference doc
// that a few people edit occasionally -- keeps requests to Google low while
// still picking up edits same-day.
const REFRESH_MS = 24 * 60 * 60 * 1000;

let cachedText = null;
let cachedAt = 0;
let fetchInFlight = null;

function docExportUrl() {
  const id = process.env.GOOGLE_DOC_MANUAL_ID;
  if (!id) return null;
  // Plain-text export works for anyone the Doc is shared with -- including
  // "Anyone with the link" -- without any Google API credentials in the app.
  return `https://docs.google.com/document/d/${id}/export?format=txt`;
}

function readFallback() {
  try {
    return fs.readFileSync(FALLBACK_PATH, "utf8");
  } catch (err) {
    return "(Operator Manual not available: no bundled fallback and no live Google Doc configured.)";
  }
}

async function fetchFromDoc() {
  const url = docExportUrl();
  if (!url) return null; // GOOGLE_DOC_MANUAL_ID not set -- caller falls back.

  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) {
    // Most common cause: the Doc isn't shared with "Anyone with the link"
    // (view or edit) yet, so Google serves a sign-in page instead of the
    // export -- that shows up here as a non-200 status.
    throw new Error(`Google Doc export failed: HTTP ${res.status}`);
  }
  const text = await res.text();
  if (!text || !text.trim()) {
    throw new Error("Google Doc export returned empty content");
  }
  return text;
}

/**
 * Returns the current Operator Manual text for the system prompt. Fetches
 * fresh from the live Google Doc (GOOGLE_DOC_MANUAL_ID) at most once per
 * REFRESH_MS, then serves the cached copy. If the live fetch fails or isn't
 * configured, falls back to the last good fetch this run, then to the
 * bundled snapshot file -- a broken or not-yet-shared Doc never blocks a
 * chat turn or takes the assistant down.
 */
async function getManual() {
  const stale = !cachedText || Date.now() - cachedAt > REFRESH_MS;

  if (stale && !fetchInFlight) {
    fetchInFlight = fetchFromDoc()
      .then((text) => {
        if (text) {
          cachedText = text;
          cachedAt = Date.now();
        }
        return text;
      })
      .catch((err) => {
        console.error(
          "Operator Manual: live Google Doc fetch failed, using fallback:",
          err.message
        );
        return null;
      })
      .finally(() => {
        fetchInFlight = null;
      });

    // Only block a request on the fetch when we have nothing cached yet
    // (first request after a cold start). Once something is cached, a stale
    // refresh happens in the background and the in-flight request gets
    // served the last-known-good copy immediately.
    if (!cachedText) {
      await fetchInFlight;
    }
  }

  return cachedText || readFallback();
}

module.exports = { getManual };
