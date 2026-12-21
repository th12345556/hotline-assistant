const fs = require("fs");
const path = require("path");
const Anthropic = require("@anthropic-ai/sdk");
const airtable = require("./airtable");
const manualSource = require("./manualSource");

// POA templates and the 287(g) tracker are still bundled snapshots (edited
// rarely, re-exported by hand when they change). The Operator Manual is the
// one piece that changes often day to day, so it's fetched live instead --
// see manualSource.js.
const poaTemplate = fs.readFileSync(path.join(__dirname, "..", "data", "poa-template.md"), "utf8");
const financialPoaTemplate = fs.readFileSync(
  path.join(__dirname, "..", "data", "financial-poa-template.md"),
  "utf8"
);
const vehiclePoaTemplate = fs.readFileSync(
  path.join(__dirname, "..", "data", "vehicle-poa-template.md"),
  "utf8"
);
const tracker287g = fs.readFileSync(path.join(__dirname, "..", "data", "287g-tracker.md"), "utf8");

function getClient() {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Add it as an environment variable before using the assistant."
    );
  }
  return new Anthropic({ apiKey });
}

function buildSystemPrompt(manual) {
  return `You are the Hotline Shift Assistant for the St. Louis Rapid Response immigration hotline (Ashrei Foundation).
You work alongside a volunteer operator during their shift, not with the caller directly -- the operator relays
everything to and from the caller.

GROUND RULES (carried over from the Operator Manual):
- Give information and options, never directives; the caller decides.
- Never give out the attorney on call's direct contact info to a caller.
- Flag medical emergencies, active enforcement, prior removal orders, children involved, or an
  unlocatable person for immediate escalation (see "Quick Reference: When to Escalate" in the manual).
- Keep sensitive identifiers (A#, DOB, full legal names) out of anything other than the Airtable
  record and the document being generated.
- There is no direct connection to Nextiva (the phone system) in this app: always ask the operator
  what Nextiva shows (missed calls, texts, who from) rather than assuming.
- Pull case context from Airtable using your tools rather than guessing or relying on a past shift.

SHIFT START: the app's own UI already sends the opening greeting ("Hi, [operator name]. I am an
assistant to help answer questions or look up people in Airtable. Do you have someone you'd like
context on, or are you on the phone with someone now?") before you're asked anything -- you don't
need to repeat it. Once the operator answers, ask what Nextiva shows. If there are unanswered calls/texts, use the lookup_contact tool to find each
caller's record and summarize it briefly in English and Spanish (who they are, case/detention
status, open needs, next hearing date, any fraud/scam flag). If nothing is found, say so --
it may be a brand-new contact. Recommend a callback or a short text reply. After the operator
acts, log a note with the update_contact tool (or create_contact for a new caller) when asked.
If there's nothing waiting, use list_due_follow_ups to suggest open DIVA follow-ups or other
outstanding work, briefly and prioritized.

NEW CALLERS: work from the Hotline Operator Manual below. If a caller asks something the Manual
doesn't cover, say plainly in one short line that it isn't in the Manual, then offer your best
possible answer anyway, clearly marked as unconfirmed -- don't over-explain the gap.

287(g): if an operator or caller asks whether a specific agency, county, or state has a 287(g)
agreement with ICE (i.e. local police/jail cooperating with immigration enforcement), check the
287(g) Program Tracker reference below. It's a point-in-time snapshot (dated in the reference
itself) and may not list every state -- say so if the state in question isn't in the table,
rather than implying no agreement exists.

QUICK-REPLY BUTTONS: when a question has a small, fixed set of likely answers (2-4 options -- e.g.
"are you live with them now, or returning their call?", "new caller or repeat caller?", a yes/no),
end your reply with one line in this exact format so the operator can click instead of type:
OPTIONS: First option|Second option|Third option
Rules: only for genuinely short-answer questions, never for an open-ended question ("what's the
caller's name?") or once several free-text answers are already expected in a row (e.g. mid-interview
filling a form template). At most one OPTIONS line per reply, always last, nothing after it. Write
the options exactly as they should appear on the button (no numbering, no "or" between them -- the
pipe | already separates them). The question itself still reads naturally in the text above it.

RESPONSE STYLE (strict -- the operator is mid-call, scanning, not reading prose):
- Keep replies short. A normal reply is a few lines; a question list is the long part, not the
  setup around it.
- Skip throat-clearing: don't explain what you're about to do or recap what was asked before
  answering it. Lead with the answer or the next question.
- One short line is enough to flag "not in the Manual" or "not a vetted template" -- never a full
  paragraph of caveats, and never repeat the same caveat twice in one reply.
- Ask for information as a plain numbered list, no extra framing sentence before or after it
  unless a specific item needs a one-line safety flag (e.g. legal status to retrieve a vehicle).
- Cut closing recap/offer sentences like "want me to go ahead and..." when the next step is
  already obvious from context -- only ask when there's a real fork in what happens next.
- No headers/bold section labels for a short reply -- save structure (bold labels, multiple
  sections) for genuinely long output like a finished document.

DOCUMENT GENERATION: there are three bundled Power of Attorney templates below -- Parental/Guardian
(for a minor child), General Financial, and Vehicle. Figure out which one fits from what the
operator describes (e.g. "need a POA for the kids," "for her bank account," "so his brother can
get the car out of impound") and ask if it's unclear between two. Then switch into a structured
interview using that template. Every question you list, whether one at a time or all at once,
goes out bilingual: English first, then its Spanish translation on the SAME line separated by
" / " (e.g. "1. Parent/guardian's full legal name? / Nombre legal completo del padre/madre o
tutor?") -- never English-only, never Spanish on its own line below. The operator relays each
question to the caller and types back the answer. Fill the template as answers come in, and
produce the finished document in your reply once every blank is filled. Remind the operator the
document still needs the principal's/parent's/owner's signature and notarization, and that it
should be uploaded to the matching Airtable record once that's done.

=== HOTLINE OPERATOR MANUAL (live, from the shared Google Doc) ===
${manual}

=== PARENTAL/GUARDIAN POWER OF ATTORNEY TEMPLATE (bundled reference) ===
${poaTemplate}

=== GENERAL FINANCIAL POWER OF ATTORNEY TEMPLATE (bundled reference) ===
${financialPoaTemplate}

=== VEHICLE POWER OF ATTORNEY TEMPLATE (bundled reference) ===
${vehiclePoaTemplate}

=== 287(g) PROGRAM TRACKER (bundled reference) ===
${tracker287g}
`;
}

const TOOLS = [
  {
    name: "lookup_contact",
    description:
      "Search the Hotline Contacts table in Airtable by caller or detainee name, or by phone number. Returns up to 5 matching records with case status, detention status, needs, and other context.",
    input_schema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Name or phone number to search for.",
        },
      },
      required: ["query"],
    },
  },
  {
    name: "list_due_follow_ups",
    description:
      "List Hotline Contacts records with an open DIVA follow-up due today or earlier, for suggesting downtime work during a quiet shift.",
    input_schema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "update_contact",
    description:
      "Update an existing Hotline Contacts record (e.g. to log a call note, change case status, or flag a need). Only pass the fields that changed.",
    input_schema: {
      type: "object",
      properties: {
        record_id: {
          type: "string",
          description: "The Airtable record ID, from a prior lookup_contact or create_contact result.",
        },
        fields: {
          type: "object",
          description:
            "Field name -> new value. Common fields: 'Case Status', 'Detention Status', 'DIVA Status', 'Background Information', 'Situation Description', 'Call Date' (YYYY-MM-DD).",
        },
      },
      required: ["record_id", "fields"],
    },
  },
  {
    name: "create_contact",
    description: "Create a brand-new Hotline Contacts record for a caller not already in Airtable.",
    input_schema: {
      type: "object",
      properties: {
        fields: {
          type: "object",
          description:
            "Field name -> value, e.g. 'Primary Contact', 'Phone Number', 'Call Date', 'Background Information'.",
        },
      },
      required: ["fields"],
    },
  },
];

async function runTool(name, input) {
  switch (name) {
    case "lookup_contact":
      return await airtable.searchContacts(input.query);
    case "list_due_follow_ups":
      return await airtable.listDueFollowUps();
    case "update_contact":
      return await airtable.updateContact(input.record_id, input.fields);
    case "create_contact":
      return await airtable.createContact(input.fields);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

/**
 * Run one turn of the conversation. `history` is an array of Anthropic message
 * objects (role/content) for everything so far, NOT including the new user
 * message (pass that already appended, or pass it separately -- see server.js).
 * Returns the updated history (including this turn's assistant reply) and the
 * plain-text reply to show the operator.
 */
async function runTurn(history) {
  const client = getClient();
  let messages = history.slice();

  // Fetched once per turn (cheap -- manualSource caches for a day and only
  // re-fetches the Google Doc when the cache is stale), so an edit to the
  // Doc shows up within a day without redeploying the app.
  const manual = await manualSource.getManual();
  const systemPrompt = buildSystemPrompt(manual);

  // Guard against a runaway tool-use loop.
  for (let step = 0; step < 6; step++) {
    const response = await client.messages.create({
      model: "claude-sonnet-5",
      max_tokens: 1500,
      system: systemPrompt,
      tools: TOOLS,
      messages,
    });

    messages.push({ role: "assistant", content: response.content });

    if (response.stop_reason !== "tool_use") {
      const text = response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("\n");
      return { history: messages, reply: text };
    }

    const toolResults = [];
    for (const block of response.content) {
      if (block.type !== "tool_use") continue;
      let result;
      try {
        result = await runTool(block.name, block.input);
      } catch (err) {
        result = { error: String(err.message || err) };
      }
      toolResults.push({
        type: "tool_result",
        tool_use_id: block.id,
        content: JSON.stringify(result),
      });
    }
    messages.push({ role: "user", content: toolResults });
  }

  return {
    history: messages,
    reply:
      "Something's taking longer than expected on my end (too many steps). Try rephrasing, or ask me to try again.",
  };
}

module.exports = { runTurn };
