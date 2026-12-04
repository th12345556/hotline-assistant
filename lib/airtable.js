// Thin wrapper around the Airtable REST API for the "Rapid Response Coalition" base.
// Docs: https://airtable.com/developers/web/api/introduction
//
// Requires AIRTABLE_TOKEN (a Personal Access Token) in the environment, scoped with
// data.records:read and data.records:write on this base, and the token's owner (or
// the token itself, depending on how your Airtable plan handles this) must be added
// as a collaborator on the base with at least Editor access -- NOT just access to an
// interface. See README.md for how to create this token.

const BASE_ID = process.env.AIRTABLE_BASE_ID || "appsjtH8JfjsA0NWR";
const TABLE_ID = process.env.AIRTABLE_TABLE_ID || "tbl0NRfHhR5bmV8oz"; // Hotline Contacts

const API_ROOT = `https://api.airtable.com/v0/${BASE_ID}/${TABLE_ID}`;

function authHeaders() {
  const token = process.env.AIRTABLE_TOKEN;
  if (!token) {
    throw new Error(
      "AIRTABLE_TOKEN is not set. Add it as an environment variable before using any Airtable features."
    );
  }
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

// Escape a string for safe interpolation into an Airtable formula string literal.
function escapeFormulaString(value) {
  return String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * Search Hotline Contacts by name or phone number (simple substring match,
 * case-insensitive). Returns up to `limit` matches with a compact set of fields.
 */
async function searchContacts(query, limit = 5) {
  const q = escapeFormulaString(query);
  const formula = `OR(
    FIND(LOWER("${q}"), LOWER({Primary Contact})),
    FIND(LOWER("${q}"), LOWER({Full Name})),
    FIND("${q}", {Phone Number})
  )`;

  const url = new URL(API_ROOT);
  url.searchParams.set("filterByFormula", formula);
  url.searchParams.set("maxRecords", String(limit));
  url.searchParams.append("fields[]", "Full Name");
  url.searchParams.append("fields[]", "Primary Contact");
  url.searchParams.append("fields[]", "Phone Number");
  url.searchParams.append("fields[]", "Case Status");
  url.searchParams.append("fields[]", "Detention Status");
  url.searchParams.append("fields[]", "DIVA Status");
  url.searchParams.append("fields[]", "MIDA Status");
  url.searchParams.append("fields[]", "A#");
  url.searchParams.append("fields[]", "COO");
  url.searchParams.append("fields[]", "Language(s)");
  url.searchParams.append("fields[]", "Call Date");
  url.searchParams.append("fields[]", "TeleComm Need");
  url.searchParams.append("fields[]", "Passport Need");
  url.searchParams.append("fields[]", "Impound Need");
  url.searchParams.append("fields[]", "Resource Need");
  url.searchParams.append("fields[]", "Fraud or Scam");
  url.searchParams.append("fields[]", "Next Hearing Date & Time");
  url.searchParams.append("fields[]", "Background Information");

  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) {
    throw new Error(`Airtable search failed: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  return data.records || [];
}

/** List records with an open DIVA follow-up due today or earlier. */
async function listDueFollowUps(limit = 10) {
  const formula = `AND(IS_BEFORE({(D) Follow Up}, DATETIME_FORMAT(NOW(), 'YYYY-MM-DD')), NOT({DIVA Status} = 'Closed'))`;
  const url = new URL(API_ROOT);
  url.searchParams.set("filterByFormula", formula);
  url.searchParams.set("maxRecords", String(limit));
  url.searchParams.append("fields[]", "Full Name");
  url.searchParams.append("fields[]", "Primary Contact");
  url.searchParams.append("fields[]", "DIVA Status");
  url.searchParams.append("fields[]", "(D) Follow Up");
  url.searchParams.append("fields[]", "(D) Deadlines");

  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) {
    throw new Error(`Airtable follow-up query failed: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  return data.records || [];
}

/** Update one record's fields (merges with existing values; does not overwrite the whole record). */
async function updateContact(recordId, fields) {
  const res = await fetch(API_ROOT, {
    method: "PATCH",
    headers: authHeaders(),
    body: JSON.stringify({
      records: [{ id: recordId, fields }],
      typecast: true,
    }),
  });
  if (!res.ok) {
    throw new Error(`Airtable update failed: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  return data.records[0];
}

/** Create a brand-new Hotline Contacts record (for a caller not already in the base). */
async function createContact(fields) {
  const res = await fetch(API_ROOT, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      records: [{ fields }],
      typecast: true,
    }),
  });
  if (!res.ok) {
    throw new Error(`Airtable create failed: ${res.status} ${await res.text()}`);
  }
  const data = await res.json();
  return data.records[0];
}

module.exports = { searchContacts, listDueFollowUps, updateContact, createContact };
