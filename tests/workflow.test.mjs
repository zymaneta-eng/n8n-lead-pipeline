// Offline checks for workflow.json: structure, Code-node logic and a dry run of the
// whole graph with stubbed Telegram / Google Sheets / SMTP nodes.
// Run with: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const wf = JSON.parse(readFileSync(new URL('../workflow.json', import.meta.url), 'utf8'));
const byName = Object.fromEntries(wf.nodes.map((n) => [n.name, n]));
const TRIGGERS = new Set(['n8n-nodes-base.webhook', 'n8n-nodes-base.errorTrigger']);

// ---------- helpers ----------

function runCode(nodeName, inputJson, staticData = {}) {
  const fn = new Function('$input', '$getWorkflowStaticData', byName[nodeName].parameters.jsCode);
  const out = fn({ first: () => ({ json: inputJson }) }, () => staticData);
  assert.equal(out.length, 1);
  return out[0].json;
}

// Minimal n8n expression renderer: "=...{{ expr }}..." with $json, $(), $env.
function render(value, ctx) {
  if (typeof value === 'string') {
    if (!value.startsWith('=')) return value;
    return value.slice(1).replace(/\{\{([\s\S]+?)\}\}/g, (_, expr) => {
      const fn = new Function('$json', '$', '$env', '$workflow', '$execution', `return (${expr});`);
      const v = fn(ctx.json, ctx.$, {}, { name: wf.name }, { id: 'exec-test' });
      return v === undefined || v === null ? '' : String(v);
    });
  }
  if (Array.isArray(value)) return value.map((v) => render(v, ctx));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, render(v, ctx)]));
  }
  return value;
}

// Executes the graph from a trigger; each node handles exactly one item.
function dryRun(triggerName, triggerJson, staticData = {}) {
  const outputs = {};
  const calls = [];
  const queue = [[triggerName, triggerJson]];
  while (queue.length) {
    const [name, input] = queue.shift();
    const node = byName[name];
    assert.ok(node, `unknown node ${name}`);
    const ctx = { json: input, $: (n) => ({ item: { json: outputs[n] } }) };
    let out = input;
    let branch = 0;
    switch (node.type) {
      case 'n8n-nodes-base.webhook':
      case 'n8n-nodes-base.errorTrigger':
        break;
      case 'n8n-nodes-base.code':
        out = runCode(name, input, staticData);
        break;
      case 'n8n-nodes-base.if': {
        const c = node.parameters.conditions.boolean[0];
        branch = render(c.value1, ctx) === String(c.value2) ? 0 : 1;
        break;
      }
      case 'n8n-nodes-base.respondToWebhook': {
        const body = JSON.parse(render(node.parameters.responseBody, ctx));
        calls.push({ name, type: 'respond', code: node.parameters.options.responseCode, body });
        break;
      }
      default: {
        // Side-effect nodes: record rendered params, return an API-like result
        // that is NOT the lead (like the real nodes do).
        const params = render(node.parameters, ctx);
        calls.push({ name, type: node.type, params });
        out = node.type === 'n8n-nodes-base.googleSheets'
          ? params.columns.value
          : { ok: true, result: { message_id: 1 } };
      }
    }
    outputs[name] = out;
    const targets = wf.connections[name]?.main?.[branch] ?? [];
    for (const t of targets) queue.push([t.node, out]);
  }
  return { calls, find: (n) => calls.filter((c) => c.name === n) };
}

const LEAD = {
  name: 'Клієнт 1',
  email: 'Lead@TestOrg.example',
  phone: '+380 00 000 0000',
  company: 'ТестоваяОрганизация',
  message: 'Need a quote'
};

// ---------- structure ----------

test('node names and ids are unique', () => {
  assert.equal(new Set(wf.nodes.map((n) => n.name)).size, wf.nodes.length);
  assert.equal(new Set(wf.nodes.map((n) => n.id)).size, wf.nodes.length);
});

test('connections reference existing nodes and every non-trigger node is wired', () => {
  const incoming = new Set();
  for (const [src, conn] of Object.entries(wf.connections)) {
    assert.ok(byName[src], `connection source "${src}" does not exist`);
    for (const branch of conn.main) {
      for (const t of branch) {
        assert.ok(byName[t.node], `connection target "${t.node}" does not exist`);
        incoming.add(t.node);
      }
    }
  }
  for (const n of wf.nodes) {
    if (!TRIGGERS.has(n.type)) assert.ok(incoming.has(n.name), `${n.name} has no incoming connection`);
  }
});

test('expressions only reference existing nodes', () => {
  const refs = [...JSON.stringify(wf.nodes).matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]);
  assert.ok(refs.length > 0);
  for (const r of refs) assert.ok(byName[r], `expression references missing node "${r}"`);
});

test('If nodes use the schema matching their typeVersion and have two branches', () => {
  // Regression: v1-style `conditions.boolean` parameters were declared as typeVersion 2.
  for (const n of wf.nodes.filter((x) => x.type === 'n8n-nodes-base.if')) {
    assert.equal(n.typeVersion, 1, n.name);
    assert.ok(Array.isArray(n.parameters.conditions.boolean), n.name);
    assert.equal(wf.connections[n.name].main.length, 2, n.name);
  }
});

test('no hardcoded secrets; destinations come from $env', () => {
  for (const n of wf.nodes.filter((x) => x.type === 'n8n-nodes-base.telegram')) {
    assert.match(n.parameters.chatId, /\$env\.TELEGRAM_/);
  }
  assert.doesNotMatch(JSON.stringify(wf), /(api[_-]?key|bot\d+:|password)/i);
});

// ---------- Code: Validate & Sanitize ----------

test('valid lead is normalized', () => {
  const out = runCode('Code: Validate & Sanitize', { body: LEAD });
  assert.equal(out.isValid, true);
  assert.equal(out.email, 'lead@testorg.example');
  assert.equal(out.phoneDigits, '380000000000');
  assert.equal(out.validationError, null);
});

test('numeric phone from JSON does not crash validation', () => {
  // Regression: (body.phone || '').trim() threw a TypeError for numbers.
  const out = runCode('Code: Validate & Sanitize', { body: { ...LEAD, phone: 380000000000 } });
  assert.equal(out.isValid, true);
  assert.equal(out.phone, '380000000000');
});

test('validation errors name the actual problem', () => {
  const v = (body) => runCode('Code: Validate & Sanitize', { body }).validationError;
  // Regression: a 1-letter name was reported as "Phone number incomplete".
  assert.equal(v({ ...LEAD, name: 'A' }), 'Name missing or too short');
  assert.equal(v({ ...LEAD, email: 'not-an-email' }), 'Invalid email format');
  assert.equal(v({ ...LEAD, phone: '123' }), 'Phone number incomplete');
});

test('user input is escaped for Telegram Markdown and HTML email', () => {
  const out = runCode('Code: Validate & Sanitize', { body: { ...LEAD, name: 'a_b *x*', message: '<b>hi</b> & "q"' } });
  assert.equal(out.md.name, 'a\\_b \\*x\\*');
  assert.equal(out.html.message, '&lt;b&gt;hi&lt;/b&gt; &amp; &quot;q&quot;');
});

// ---------- Code: Deduplication Lookup ----------

test('same email+phone within 24h is a duplicate, after 24h it is new again', () => {
  // Regression: dedup only looked at a test flag, so real repeats were re-added to the CRM.
  const store = {};
  const lead = runCode('Code: Validate & Sanitize', { body: LEAD });
  assert.equal(runCode('Code: Deduplication Lookup', lead, store).isDuplicate, false);
  const again = runCode('Code: Deduplication Lookup', lead, store);
  assert.equal(again.isDuplicate, true);
  assert.equal(again.leadSignature, 'lead@testorg.example_380000000000');

  store.leadSignatures[again.leadSignature] -= 25 * 60 * 60 * 1000;
  assert.equal(runCode('Code: Deduplication Lookup', lead, store).isDuplicate, false);
});

test('is_test_duplicate flag forces the duplicate branch', () => {
  const lead = runCode('Code: Validate & Sanitize', { body: { ...LEAD, is_test_duplicate: true } });
  assert.equal(runCode('Code: Deduplication Lookup', lead, {}).isDuplicate, true);
});

// ---------- whole-graph dry runs ----------

test('new lead: CRM row, sales alert, confirmation email and 200 with lead id', () => {
  const run = dryRun('Webhook: Inbound Lead Intake', { body: LEAD });
  const [sheet] = run.find('Google Sheets: Append New Lead');
  assert.equal(sheet.params.columns.value.Email, 'lead@testorg.example');

  // Regression: these nodes read $json, which after Sheets/Telegram is the API result, not the lead.
  const [sales] = run.find('Telegram: Notify Sales Team');
  assert.match(sales.params.text, /Клієнт 1/);
  const [mail] = run.find('Email: Client Confirmation Auto-reply');
  assert.equal(mail.params.toEmail, 'lead@testorg.example');
  assert.match(mail.params.html, /Need a quote/);

  const [resp] = run.find('Respond: 200 Lead Processed');
  assert.equal(resp.code, 200);
  assert.equal(resp.body.lead_id, 'lead@testorg.example_380000000000');
  assert.ok(resp.body.received_at);
});

test('repeat lead: no CRM write, duplicate alert and repeat response', () => {
  const store = {};
  dryRun('Webhook: Inbound Lead Intake', { body: LEAD }, store);
  const run = dryRun('Webhook: Inbound Lead Intake', { body: LEAD }, store);
  assert.equal(run.find('Google Sheets: Append New Lead').length, 0);
  assert.equal(run.find('Telegram: Alert Duplicate Lead').length, 1);
  assert.equal(run.find('Respond: 200 Repeat Accepted')[0].body.is_repeat, true);
});

test('invalid lead: 400 with a valid JSON body and an alert', () => {
  const run = dryRun('Webhook: Inbound Lead Intake', { body: { ...LEAD, email: 'bad"email' } });
  const [resp] = run.find('Respond: 400 Validation Error');
  assert.equal(resp.code, 400);
  assert.equal(resp.body.message, 'Invalid email format');
  assert.equal(run.find('Telegram: Alert Invalid Lead').length, 1);
  assert.equal(run.find('Google Sheets: Append New Lead').length, 0);
});

test('error trigger renders a DLQ alert from the failed execution', () => {
  // Regression: the alert read $execution (the error workflow itself) instead of the failed run.
  const payload = {
    execution: { id: '42', lastNodeExecuted: 'Google Sheets: Append New Lead', error: { message: 'quota_exceeded' } },
    workflow: { name: wf.name }
  };
  const [alert] = dryRun('Error Trigger: Unhandled Failure', payload).find('Telegram: Alert DevOps DLQ');
  assert.match(alert.params.text, /Execution ID: 42/);
  assert.match(alert.params.text, /Failing Node: Google Sheets: Append New Lead/);
  assert.match(alert.params.text, /quota_exceeded/);
});
