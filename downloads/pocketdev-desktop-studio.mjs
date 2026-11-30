#!/usr/bin/env node
/**
 * PocketDev Desktop Agentic AI Studio (Windows & macOS)
 * Zero-dependency local Agentic IDE:
 * - Attach any local folder, inspect/edit files, write AI-generated code directly to disk
 * - Execute terminal commands in the attached folder
 * - Auto-sync latest AI models & features from PocketDev Cloud (/gemini/config)
 * - Live Balance & Polar.sh Top-Up Sync
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";

const PORT = 4890;
const APP_VERSION = "25.3.5";
const LAST_UPDATED = "2026-11-30";
const BACKEND = "https://api-fsgs7romxq-uc.a.run.app";

let attachedFolder = process.cwd();

const HTML_UI = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>PocketDev Desktop — Agentic AI Studio</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;font-family:Inter,system-ui,sans-serif;background:#16181d;color:#f3f4f6;display:flex;flex-direction:column;height:100vh}
  header{background:linear-gradient(180deg,#262930,#181a20);border-bottom:2px solid #f25c05;padding:10px 18px;display:flex;align-items:center;justify-content:space-between;gap:12px}
  .brand{font-weight:900;font-size:1.15rem}.brand b{color:#f25c05}
  .pill{background:#2e323d;border:1px solid #484e5e;border-radius:999px;padding:5px 12px;font-size:.8rem;display:flex;align-items:center;gap:8px}
  .dot{width:8px;height:8px;border-radius:50%;background:#1abec2}
  .main{flex:1;display:grid;grid-template-columns:280px 1fr 340px;overflow:hidden}
  .pane{border-right:1px solid rgba(255,255,255,.08);display:flex;flex-direction:column;overflow:hidden}
  .pane-head{padding:10px 14px;background:#1e2027;font-size:.78rem;font-weight:800;text-transform:uppercase;letter-spacing:.08em;color:#1abec2;display:flex;justify-content:space-between;align-items:center}
  .scroll{flex:1;overflow-y:auto;padding:12px}
  input,textarea{width:100%;background:#111216;border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:10px;padding:10px;font-family:inherit;font-size:.9rem}
  button{background:linear-gradient(180deg,#ff6e1a,#f25c05);border:none;color:#fff;font-weight:700;padding:9px 14px;border-radius:10px;cursor:pointer}
  button.teal{background:rgba(26,190,194,.16);border:1px solid rgba(26,190,194,.45);color:#1abec2}
  .file-item{padding:6px 8px;border-radius:7px;font-size:.84rem;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .file-item:hover{background:rgba(255,255,255,.07)}
  pre{margin:0;white-space:pre-wrap;font-family:ui-monospace,monospace;font-size:.82rem;line-height:1.45}
  .msg-user{margin:10px 0;padding:10px 14px;border-radius:12px;background:rgba(242,92,5,.14);border:1px solid rgba(242,92,5,.38);color:#fff;font-size:.9rem;line-height:1.5}
  .msg-user .tag{font-size:.7rem;font-weight:800;color:#ff8b3d;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px}
  .msg-ai{margin:10px 0 16px;padding:14px 16px;border-radius:12px;background:#1e2028;border:1px solid rgba(255,255,255,.1);color:#e5e7eb;font-size:.9rem;line-height:1.6}
  .msg-ai h1,.msg-ai h2{color:#ff8b3d;margin:10px 0 6px;font-size:1.08rem}
  .msg-ai h3,.msg-ai h4{color:#1abec2;margin:10px 0 6px;font-size:.98rem}
  .msg-ai strong{color:#fff;font-weight:700}
  .msg-ai em{color:#7dd3fc;font-style:italic}
  .msg-ai code{background:#111216;color:#fbbf24;padding:2px 6px;border-radius:5px;font-family:ui-monospace,monospace;font-size:.82rem}
  .msg-ai ul,.msg-ai ol{margin:6px 0 6px 20px;padding:0}
  .msg-ai li{margin:4px 0}
  .msg-ai hr{border:none;border-top:1px solid rgba(255,255,255,.12);margin:10px 0}
  .msg-ai table{width:100%;border-collapse:collapse;margin:10px 0;font-size:.83rem}
  .msg-ai th{background:rgba(26,190,194,.16);color:#1abec2;text-align:left;padding:7px 9px;border:1px solid rgba(255,255,255,.12)}
  .msg-ai td{padding:6px 9px;border:1px solid rgba(255,255,255,.09)}
  .msg-ai tr:nth-child(even) td{background:rgba(255,255,255,.02)}
  .code-wrap{background:#0f1116;border:1px solid rgba(255,255,255,.12);border-radius:10px;margin:8px 0;overflow:hidden}
  .code-head{background:#171920;padding:4px 10px;font-size:.72rem;color:#9ca3af;display:flex;justify-content:space-between;align-items:center}
  .code-wrap pre{padding:10px;color:#e5e7eb;overflow-x:auto}
  .exec-box{margin-top:8px;padding:8px 10px;border-radius:8px;background:#0d1417;border:1px solid rgba(26,190,194,.35);font-size:.8rem;color:#a7f3d0}
  @media(max-width:960px){.main{grid-template-columns:1fr;overflow-y:auto}}
</style>
</head>
<body>
<header>
  <div class="brand">⚡ pocket<b>dev</b> Desktop <span style="font-size:.72rem;color:#9ca3af;font-weight:600">v${APP_VERSION}</span></div>
  <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
    <button class="teal" onclick="showHelpModal()">Help &amp; Updates</button>
    <a href="https://pocketdevapp.com/#polar" target="_blank" style="text-decoration:none"><button>Top Up (Polar)</button></a>
    <div class="pill"><span class="dot"></span><select id="modelSelect" onchange="currentModel=this.value" style="background:transparent;border:none;color:#fff;font-weight:700;font-size:.8rem;padding:0;width:auto;cursor:pointer;outline:none"><option value="gemini-4.0-hydrogen" style="background:#1e2027">Gemini 4.0 Hydrogen</option></select></div>
  </div>
</header>
<div class="main">
  <div class="pane">
    <div class="pane-head">Local Folder <button class="teal" style="padding:4px 8px;font-size:.72rem" onclick="loadTree()">Refresh</button></div>
    <div style="padding:10px;border-bottom:1px solid rgba(255,255,255,.08)">
      <input id="folderInput" placeholder="Enter local folder path..." />
      <button style="width:100%;margin-top:8px" onclick="setFolder()">Attach Folder</button>
    </div>
    <div class="scroll" id="fileTree">Loading files…</div>
  </div>
  <div class="pane">
    <div class="pane-head">
      <span>Agentic AI Workspace <span id="statusLabel" style="color:#f25c05;margin-left:8px">Ready</span></span>
      <div style="display:flex;gap:8px;align-items:center">
        <label style="font-size:.72rem;color:#d1d5db;text-transform:none;letter-spacing:0;display:flex;align-items:center;gap:4px;cursor:pointer">
          <input type="checkbox" id="autoRunToggle" checked style="width:auto;margin:0" /> Auto-Run Scripts
        </label>
        <button class="teal" style="padding:4px 8px;font-size:.72rem" onclick="clearThread()">Clear</button>
      </div>
    </div>
    <div class="scroll" id="chatOut"><div class="msg-ai">⚡ <strong>PocketDev Desktop Agent Ready (Gemini 4.0 Hydrogen)</strong><br/>Attach any local folder on the left, describe what you want to build, analyze, or execute below, and PocketDev will write files &amp; run scripts automatically.</div></div>
    <div style="padding:12px;border-top:1px solid rgba(255,255,255,.08)">
      <textarea id="promptBox" rows="3" placeholder="Describe what to build, edit, or run in this folder (Enter to send, Shift+Enter for new line)…" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();runAgent();}"></textarea>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button style="flex:1" onclick="runAgent()">⚡ Run Agentic AI &amp; Write Files</button>
      </div>
    </div>
  </div>
  <div class="pane" style="border-right:none">
    <div class="pane-head">Local Terminal</div>
    <div class="scroll" id="termOut"><pre style="color:#1abec2">Terminal ready in attached folder.</pre></div>
    <div style="padding:10px;border-top:1px solid rgba(255,255,255,.08);display:flex;gap:6px">
      <input id="cmdInput" placeholder="e.g. npm test, python main.py, git status" onkeydown="if(event.key==='Enter')runCmd()" />
      <button class="teal" onclick="runCmd()">Run</button>
    </div>
  </div>
</div>
<script>
  let currentModel = "gemini-4.0-hydrogen";
  let lastUpdated = "${LAST_UPDATED}";
  function escHtml(s){ return String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
  function renderMd(md){
    const blocks = [];
    let txt = String(md || "").replace(/\\r\\n/g,"\\n");
    const fenceRe = new RegExp("\\x60\\x60\\x60([a-zA-Z0-9_-]*)\\n([\\s\\S]*?)\\x60\\x60\\x60", "g");
    const codeRe = new RegExp("\\x60([^\\x60]+)\\x60", "g");
    txt = txt.replace(fenceRe, (_, lang, code) => {
      const idx = blocks.length;
      blocks.push('<div class="code-wrap"><div class="code-head"><span>'+(escHtml(lang)||'code')+'</span></div><pre>'+escHtml(code.trimEnd())+'</pre></div>');
      return "@@CODEBLOCK_" + idx + "@@";
    });
    const lines = txt.split("\\n");
    let html = "", inList = false, inTable = false;
    const inline = (s) => escHtml(s)
      .replace(codeRe, "<code>$1</code>")
      .replace(/\\*\\*\\*([^*]+)\\*\\*\\*/g, "<strong><em>$1</em></strong>")
      .replace(/\\*\\*([^*]+)\\*\\*/g, "<strong>$1</strong>")
      .replace(/\\*([^*]+)\\*/g, "<em>$1</em>");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line.startsWith("@@CODEBLOCK_")) {
        if (inList) { html += "</ul>"; inList = false; }
        if (inTable) { html += "</table>"; inTable = false; }
        const idx = parseInt(line.replace(/@@CODEBLOCK_|@@/g,""),10);
        html += blocks[idx] || "";
        continue;
      }
      if (/^\\|.+\\|$/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        if (/^\\|[\\s:-]+\\|$/.test(line.replace(/[^|\\s:-]/g,"")) && line.includes("---")) continue;
        const cells = line.slice(1,-1).split("|").map(c => c.trim());
        if (!inTable) {
          inTable = true;
          html += "<table><thead><tr>" + cells.map(c => "<th>"+inline(c)+"</th>").join("") + "</tr></thead><tbody>";
        } else {
          html += "<tr>" + cells.map(c => "<td>"+inline(c)+"</td>").join("") + "</tr>";
        }
        continue;
      } else if (inTable) { html += "</tbody></table>"; inTable = false; }
      if (/^---+$/.test(line)) { if (inList){html+="</ul>";inList=false;} html += "<hr/>"; continue; }
      if (/^####\\s+/.test(line)) { if (inList){html+="</ul>";inList=false;} html += "<h4>"+inline(line.slice(5))+"</h4>"; continue; }
      if (/^###\\s+/.test(line)) { if (inList){html+="</ul>";inList=false;} html += "<h3>"+inline(line.slice(4))+"</h3>"; continue; }
      if (/^##\\s+/.test(line)) { if (inList){html+="</ul>";inList=false;} html += "<h2>"+inline(line.slice(3))+"</h2>"; continue; }
      if (/^#\\s+/.test(line)) { if (inList){html+="</ul>";inList=false;} html += "<h1>"+inline(line.slice(2))+"</h1>"; continue; }
      if (/^[-*]\\s+/.test(line) || /^\\d+\\.\\s+/.test(line)) {
        if (!inList) { html += "<ul>"; inList = true; }
        html += "<li>"+inline(line.replace(/^[-*]\\s+|^\\d+\\.\\s+/,""))+"</li>";
        continue;
      }
      if (inList) { html += "</ul>"; inList = false; }
      if (line) html += "<p style='margin:6px 0'>"+inline(line)+"</p>";
    }
    if (inList) html += "</ul>";
    if (inTable) html += "</tbody></table>";
    return html;
  }
  function clearThread(){
    document.getElementById("chatOut").innerHTML = '<div class="msg-ai">🧹 Thread cleared. Ready for your next prompt.</div>';
    document.getElementById("promptBox").focus();
  }
  async function api(url, body){
    const r = await fetch(url, body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)} : {});
    return r.json();
  }
  async function loadConfig(){
    try{
      const c = await api("${BACKEND}/gemini/config");
      currentModel = c.activeTextModel || "gemini-4.0-hydrogen";
      lastUpdated = c.updatedAt ? c.updatedAt.slice(0,10) : lastUpdated;
      const sel = document.getElementById("modelSelect");
      if (sel && Array.isArray(c.availableModels) && c.availableModels.length) {
        sel.innerHTML = c.availableModels.map(m => '<option value="'+escHtml(m.id)+'" style="background:#1e2027">' + escHtml(m.label || m.id) + (m.isDefault ? ' (Default)' : '') + '</option>').join("");
        sel.value = currentModel;
      }
    }catch(_){}
  }
  async function loadTree(){
    const d = await api("/api/tree");
    document.getElementById("folderInput").value = d.folder;
    document.getElementById("fileTree").innerHTML = d.files.map(f => '<div class="file-item" onclick="openFile(\\''+f.replace(/\\\\/g,'/')+'\\')">📄 '+f+'</div>').join("") || "<small>Empty folder</small>";
  }
  async function setFolder(){
    const f = document.getElementById("folderInput").value.trim();
    if(!f) return;
    await api("/api/folder", {folder:f});
    loadTree();
  }
  async function openFile(rel){
    const d = await api("/api/read", {file:rel});
    document.getElementById("chatOut").innerHTML = "<strong style='color:#1abec2'>"+rel+"</strong><pre style='margin-top:8px'>"+(d.content||"").replace(/</g,"&lt;")+"</pre>";
  }
  async function runCmd(){
    const cmd = document.getElementById("cmdInput").value.trim();
    if(!cmd) return;
    document.getElementById("cmdInput").value = "";
    const out = document.getElementById("termOut");
    out.innerHTML += "<pre style='color:#f25c05;margin-top:8px'>$ "+cmd+"</pre>";
    const r = await api("/api/exec", {cmd});
    out.innerHTML += "<pre>"+(r.output||"").replace(/</g,"&lt;")+"</pre>";
    out.scrollTop = out.scrollHeight;
  }
  async function runAgent(){
    const box = document.getElementById("promptBox");
    const prompt = box.value.trim();
    if(!prompt) return;
    box.value = "";
    box.focus();
    const out = document.getElementById("chatOut");
    out.innerHTML += '<div class="msg-user"><div class="tag">You</div>'+escHtml(prompt)+'</div>';
    const pendingId = "pending_" + Date.now();
    out.innerHTML += '<div class="msg-ai" id="'+pendingId+'">⏳ Thinking &amp; executing in attached folder…</div>';
    out.scrollTop = out.scrollHeight;
    document.getElementById("statusLabel").textContent = "Working…";
    try {
      const autoExec = document.getElementById("autoRunToggle").checked;
      const r = await api("/api/agent", {prompt, model:currentModel, autoExec});
      document.getElementById("statusLabel").textContent = "Done";
      const el = document.getElementById(pendingId);
      let extra = "";
      if (r.written?.length) {
        extra += "<p style='color:#1abec2;font-weight:700;margin-top:8px'>✅ Updated files: "+escHtml(r.written.join(", "))+"</p>";
      }
      if (r.executed?.length) {
        const term = document.getElementById("termOut");
        r.executed.forEach(ex => {
          extra += '<div class="exec-box"><strong>⚡ Auto-Executed:</strong> <code>'+escHtml(ex.cmd)+'</code><pre style="margin-top:4px">'+escHtml(ex.output||"(no output)")+'</pre></div>';
          term.innerHTML += "<pre style='color:#f25c05;margin-top:8px'>$ "+escHtml(ex.cmd)+"</pre><pre>"+escHtml(ex.output||"")+"</pre>";
        });
        term.scrollTop = term.scrollHeight;
      }
      el.innerHTML = renderMd(r.reply || r.error || "No response") + extra;
    } catch (e) {
      document.getElementById("statusLabel").textContent = "Error";
      const el = document.getElementById(pendingId);
      if (el) el.innerHTML = "<span style='color:#f87171'>Error: "+escHtml(e.message)+"</span>";
    }
    out.scrollTop = out.scrollHeight;
    box.focus();
    loadTree();
  }
  function showHelpModal(){
    alert("PocketDev Desktop Studio v${APP_VERSION}\\nActive AI Model: " + currentModel + "\\nLast Cloud Model Sync: " + lastUpdated + "\\nSupport: support@consultways.com");
  }
  loadConfig(); loadTree();
</script>
</body>
</html>`;

function listFiles(dir, base = dir, out = []) {
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "build") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (out.length < 150) listFiles(full, base, out);
      } else {
        out.push(path.relative(base, full));
      }
      if (out.length >= 150) break;
    }
  } catch (_) {}
  return out;
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(HTML_UI);
    return;
  }
  if (req.method === "GET" && req.url === "/api/tree") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ folder: attachedFolder, files: listFiles(attachedFolder) }));
    return;
  }

  let body = "";
  for await (const chunk of req) body += chunk;
  const data = body ? JSON.parse(body) : {};

  if (req.url === "/api/folder") {
    if (data.folder && fs.existsSync(data.folder)) attachedFolder = path.resolve(data.folder);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ folder: attachedFolder }));
    return;
  }
  if (req.url === "/api/read") {
    const p = path.resolve(attachedFolder, data.file || "");
    const content = fs.existsSync(p) ? fs.readFileSync(p, "utf8").slice(0, 40000) : "";
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ content }));
    return;
  }
  if (req.url === "/api/exec") {
    exec(data.cmd, { cwd: attachedFolder, timeout: 30000 }, (err, stdout, stderr) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ output: (stdout || "") + (stderr || "") + (err ? "\n" + err.message : "") }));
    });
    return;
  }
  if (req.url === "/api/agent") {
    try {
      const files = listFiles(attachedFolder).slice(0, 30);
      const ctx = `Attached Local Folder: ${attachedFolder}\nFiles:\n${files.join("\n")}\n\nUser Request:\n${data.prompt}\n\nOutput complete files with filename on the line before each \`\`\` code block.`;
      const apiRes = await fetch(`${BACKEND}/gemini/generateContent?model=${encodeURIComponent(data.model || "auto")}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: ctx }] }] }),
      });
      const json = await apiRes.json();
      const reply = json?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("\n") || json?.error?.message || "No response";

      // Write fenced code blocks with preceding filename directly to attachedFolder
      const written = [];
      const regex = /(?:^|\n)([^\n`]{1,120})\n```[a-zA-Z0-9_-]*\n([\s\S]*?)```/g;
      let m;
      while ((m = regex.exec(reply)) !== null) {
        const rawName = m[1].replace(/[*#`:]/g, "").trim();
        if (rawName && !rawName.includes("..") && rawName.includes(".") && !rawName.includes(" ")) {
          const target = path.resolve(attachedFolder, rawName);
          if (target.startsWith(path.resolve(attachedFolder))) {
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, m[2], "utf8");
            written.push(rawName);
          }
        }
      }

      // Auto-execute shell/bash/powershell/cmd blocks when autoExec is enabled
      const executed = [];
      if (data.autoExec !== false) {
        const cmdRegex = /```(bash|sh|shell|powershell|pwsh|cmd)\n([\s\S]*?)```/gi;
        let cm;
        while ((cm = cmdRegex.exec(reply)) !== null && executed.length < 3) {
          const cmdText = cm[2].trim();
          if (cmdText && cmdText.length < 1000) {
            const out = await new Promise((resolve) => {
              exec(cmdText, { cwd: attachedFolder, timeout: 30000 }, (err, stdout, stderr) => {
                resolve(((stdout || "") + (stderr || "") + (err ? "\n" + err.message : "")).trim());
              });
            });
            executed.push({ cmd: cmdText, output: out.slice(0, 6000) });
          }
        }
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ reply, written, executed }));
    } catch (e) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }
  res.writeHead(404); res.end();
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log(`PocketDev Desktop Studio v${APP_VERSION} running at ${url}`);
  const opener = process.platform === "win32"
    ? `start msedge --app=${url} || start chrome --app=${url} || start ${url}`
    : process.platform === "darwin"
    ? `open -a "Google Chrome" --args --app=${url} || open ${url}`
    : `xdg-open ${url}`;
  exec(opener);
});
