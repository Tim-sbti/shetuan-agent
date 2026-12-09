'use strict';
// Minimal OpenAI-compatible chat client (works with OpenAI, DeepSeek, Qwen/DashScope, Moonshot, Zhipu, OpenRouter, Ollama, ...).
// Configure with env vars or the Settings page:  LLM_BASE_URL, LLM_API_KEY, LLM_MODEL, LLM_VISION_MODEL.

const fs = require('fs');
const path = require('path');

const SETTINGS_PATH = process.env.SETTINGS_PATH || path.join(__dirname, '..', 'data', 'settings.json');

function readSettings() {
  try { return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8')); } catch { return {}; }
}

function getConfig() {
  const s = readSettings();
  return {
    baseUrl: (s.baseUrl || process.env.LLM_BASE_URL || '').replace(/\/+$/, ''),
    apiKey: s.apiKey || process.env.LLM_API_KEY || '',
    model: s.model || process.env.LLM_MODEL || '',
    visionModel: s.visionModel || process.env.LLM_VISION_MODEL || s.model || process.env.LLM_MODEL || '',
    timeoutMs: Number(process.env.LLM_TIMEOUT_MS || 45000),
    disabled: s.disabled === true || process.env.LLM_DISABLED === '1'
  };
}

function isConfigured(cfg = getConfig()) {
  return !cfg.disabled && !!cfg.baseUrl && !!cfg.model;
}

function saveSettings(patch) {
  const cur = readSettings();
  const next = { ...cur };
  for (const k of ['baseUrl', 'model', 'visionModel']) if (typeof patch[k] === 'string') next[k] = patch[k].trim();
  if (typeof patch.apiKey === 'string' && patch.apiKey && !patch.apiKey.includes('•')) next.apiKey = patch.apiKey.trim();
  if (patch.clearKey) delete next.apiKey;
  if (typeof patch.disabled === 'boolean') next.disabled = patch.disabled;
  fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true });
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(next, null, 2));
  return publicConfig();
}

function publicConfig() {
  const c = getConfig();
  return {
    configured: isConfigured(c),
    disabled: c.disabled,
    baseUrl: c.baseUrl,
    model: c.model,
    visionModel: c.visionModel,
    apiKey: c.apiKey ? `${c.apiKey.slice(0, 3)}••••${c.apiKey.slice(-4)}` : ''
  };
}

const usage = { calls: 0, promptTokens: 0, completionTokens: 0, errors: 0 };

async function chat({ messages, tools, toolChoice, json = false, vision = false, temperature = 0.2, maxTokens = 1800 }) {
  const cfg = getConfig();
  if (!isConfigured(cfg)) throw Object.assign(new Error('LLM not configured'), { code: 'NO_LLM' });
  const body = { model: vision ? cfg.visionModel : cfg.model, messages, temperature, max_tokens: maxTokens };
  if (tools && tools.length) { body.tools = tools; body.tool_choice = toolChoice || 'auto'; }
  if (json) body.response_format = { type: 'json_object' };

  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs);
    try {
      const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}) },
        body: JSON.stringify(body),
        signal: ctrl.signal
      });
      const txt = await res.text();
      if (!res.ok) {
        // Some providers reject response_format; retry once without it.
        if (res.status === 400 && body.response_format && attempt === 0) { delete body.response_format; lastErr = new Error(`HTTP 400: ${txt.slice(0, 200)}`); continue; }
        const err = new Error(`LLM HTTP ${res.status}: ${txt.slice(0, 300)}`);
        err.status = res.status;
        if (res.status >= 500 || res.status === 429) { lastErr = err; await new Promise((r) => setTimeout(r, 800)); continue; }
        throw err;
      }
      const data = JSON.parse(txt);
      usage.calls++;
      if (data.usage) { usage.promptTokens += data.usage.prompt_tokens || 0; usage.completionTokens += data.usage.completion_tokens || 0; }
      const msg = data.choices && data.choices[0] && data.choices[0].message;
      if (!msg) throw new Error('LLM returned no message');
      return msg;
    } catch (e) {
      lastErr = e.name === 'AbortError' ? Object.assign(new Error(`LLM timed out after ${cfg.timeoutMs} ms`), { code: 'TIMEOUT' }) : e;
      if (e.status && e.status < 500 && e.status !== 429) break;
    } finally { clearTimeout(timer); }
  }
  usage.errors++;
  throw lastErr;
}

function extractJSON(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/```(?:json)?/gi, '').trim();
  try { return JSON.parse(cleaned); } catch {}
  const a = cleaned.indexOf('{'), b = cleaned.lastIndexOf('}');
  if (a >= 0 && b > a) { try { return JSON.parse(cleaned.slice(a, b + 1)); } catch {} }
  return null;
}

async function chatJSON(opts) {
  const msg = await chat({ ...opts, json: !opts.vision });
  const obj = extractJSON(msg.content);
  if (!obj) throw Object.assign(new Error('LLM did not return valid JSON'), { code: 'BAD_JSON', raw: msg.content });
  return obj;
}

async function testConnection() {
  const t0 = Date.now();
  const msg = await chat({ messages: [{ role: 'user', content: 'Reply with the single word: pong' }], maxTokens: 10 });
  return { ok: true, ms: Date.now() - t0, reply: String(msg.content || '').slice(0, 40) };
}

module.exports = { chat, chatJSON, extractJSON, getConfig, isConfigured, saveSettings, publicConfig, testConnection, usage };
