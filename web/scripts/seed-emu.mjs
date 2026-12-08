// ---------------------------------------------------------------------------
// cogi - Seed sample saved topics in the EMULATOR (never the real project)
//
//   npm run seed     (after one sign-in with npm run dev:emu)
//
// Finds the fake account's uid in the Auth emulator, then writes over REST
// with "Bearer owner" (emulator only, skips the rules). Exercises need AI,
// so make those in the app.
// ---------------------------------------------------------------------------

const PROJECT = "demo-cogi";
const EMAIL = "dev@cogi.test";
const AUTH = `http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/${PROJECT}`;
const DB = `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents`;
const OWNER = { Authorization: "Bearer owner", "Content-Type": "application/json" };

async function findUid() {
  const res = await fetch(`${AUTH}/accounts:lookup`, {
    method: "POST",
    headers: OWNER,
    body: JSON.stringify({ email: [EMAIL] }),
  });
  if (!res.ok) throw new Error(`Auth emulator: ${res.status}. Is npm run emu running?`);
  const uid = (await res.json()).users?.[0]?.localId;
  if (!uid) throw new Error(`No ${EMAIL} yet. Sign in once with npm run dev:emu, then rerun.`);
  return uid;
}

function value(v) {
  if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
  if (v && typeof v === "object") {
    return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } };
  }
  return { stringValue: String(v) };
}
async function put(path, data) {
  const res = await fetch(`${DB}/${path}`, { method: "PATCH", headers: OWNER, body: JSON.stringify({ fields: value(data).mapValue.fields }) });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
}

const uid = await findUid();
const savedAt = new Date().toISOString();
const topics = [
  ["Should I change jobs this year?", "judgment", "Changing jobs or careers"],
  ["Plan the next five years", "evaluative", "Life strategy"],
].map(([title, mode, domain]) => ({ title, mode, groupId: "life-personal", domain, savedAt }));

await put(`users/${uid}/settings/savedTopics`, { id: "savedTopics", topics });
console.log(`Seeded ${topics.length} saved topics for ${uid}.`);
