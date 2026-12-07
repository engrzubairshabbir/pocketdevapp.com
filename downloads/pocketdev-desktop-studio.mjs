#!/usr/bin/env node
/**
 * PocketDev Desktop — Antigravity-Style Agentic AI IDE (Windows, macOS & Linux)
 * - Google Sign-In + Synced Balance, Models & History
 * - Native OS Folder Picker + Collapsible File Tree + Recent Folders
 * - Built-in Code Editor (View, Edit, Save) + Resizable Split Panes (Drag Dividers)
 * - Agentic AI Approval Gate: Yes / Always Allow / Other (Custom Note)
 * - Local Terminal in attached folder
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { exec, spawn } from "node:child_process";

const PORT = 4890;
const APP_VERSION = "25.3.6";
const LAST_UPDATED = "2026-12-07";
const BACKEND = "https://api-fsgs7romxq-uc.a.run.app";
const AUTH_BRIDGE = "https://pocketdevapp.com/desktop-auth.html";
const SESSION_FILE = path.join(os.homedir(), ".pocketdev-desktop-session.json");

let attachedFolder = process.cwd();
let recentFolders = [attachedFolder];
let session = { idToken: "", email: "", name: "" };

try {
  if (fs.existsSync(SESSION_FILE)) {
    const saved = JSON.parse(fs.readFileSync(SESSION_FILE, "utf8"));
    if (saved && saved.idToken) session = saved;
  }
} catch (_) {}

function saveSession(next) {
  session = next || { idToken: "", email: "", name: "" };
  try {
    fs.writeFileSync(SESSION_FILE, JSON.stringify(session, null, 2), "utf8");
  } catch (_) {}
}

function buildTree(dir, depth = 0) {
  if (depth > 4) return [];
  const items = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true })
      .filter(e => !e.name.startsWith(".") && e.name !== "node_modules" && e.name !== "build")
      .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1));
    for (const entry of entries.slice(0, 120)) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(attachedFolder, full).replace(/\\/g, "/");
      if (entry.isDirectory()) {
        items.push({ name: entry.name, rel, dir: true, children: depth < 2 ? buildTree(full, depth + 1) : null });
      } else {
        items.push({ name: entry.name, rel, dir: false });
      }
    }
  } catch (_) {}
  return items;
}

function flatFiles(dir, base = dir, out = []) {
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || entry.name === "node_modules" || entry.name === "build") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (out.length < 80) flatFiles(full, base, out);
      } else {
        out.push(path.relative(base, full).replace(/\\/g, "/"));
      }
      if (out.length >= 80) break;
    }
  } catch (_) {}
  return out;
}

function pickOsFolder() {
  return new Promise((resolve) => {
    let cmd = "";
    if (process.platform === "win32") {
      cmd = `powershell -NoProfile -Sta -Command "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description='Select Project Folder for PocketDev AI'; if($d.ShowDialog() -eq 'OK'){ Write-Output $d.SelectedPath }"`;
    } else if (process.platform === "darwin") {
      cmd = `osascript -e 'POSIX path of (choose folder with prompt "Select Project Folder for PocketDev AI")'`;
    } else {
      cmd = `zenity --file-selection --directory --title="Select Project Folder" 2>/dev/null || kdialog --getexistingdirectory ~ 2>/dev/null`;
    }
    exec(cmd, { timeout: 60000 }, (err, stdout) => {
      const picked = String(stdout || "").trim();
      resolve(!err && picked && fs.existsSync(picked) ? picked : "");
    });
  });
}

function extractAgentActions(reply) {
  const dirs = [];
  const files = [];
  const cmds = [];

  // Match fenced code blocks preceded by a filename line
  const fileRe = /(?:^|\n)([^\n`]{1,140})\n```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let m;
  while ((m = fileRe.exec(reply)) !== null) {
    const lang = (m[2] || "").toLowerCase();
    const rawHeader = m[1].replace(/[*#`:]/g, "").trim();
    const isShellLang = ["bash", "sh", "shell", "powershell", "pwsh", "cmd"].includes(lang);
    if (isShellLang && (!rawHeader.includes(".") || rawHeader.includes(" "))) {
      const cmdText = m[3].trim();
      if (cmdText && cmdText.length < 1200) cmds.push(cmdText);
      continue;
    }
    const cleanRel = rawHeader.replace(/^File:\s*/i, "").replace(/^Path:\s*/i, "").trim();
    if (cleanRel && !cleanRel.includes("..") && !cleanRel.includes(" ")) {
      files.push({ path: cleanRel, content: m[3] });
    }
  }

  // Also check explicit MKDIR directives if any
  const mkdirRe = /(?:^|\n)MKDIR:\s*([^\n\r]+)/gi;
  let dm;
  while ((dm = mkdirRe.exec(reply)) !== null) {
    const d = dm[1].replace(/[*`]/g, "").trim();
    if (d && !d.includes("..")) dirs.push(d);
  }
  return { dirs, files, cmds };
}

function executeActions({ dirs = [], files = [], cmds = [] }) {
  return new Promise(async (resolve) => {
    const createdDirs = [];
    const writtenFiles = [];
    const executedCmds = [];
    const baseResolved = path.resolve(attachedFolder);

    for (const d of dirs) {
      const target = path.resolve(attachedFolder, d);
      if (target.startsWith(baseResolved)) {
        fs.mkdirSync(target, { recursive: true });
        createdDirs.push(d);
      }
    }
    for (const f of files) {
      const target = path.resolve(attachedFolder, f.path);
      if (target.startsWith(baseResolved)) {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, f.content, "utf8");
        writtenFiles.push(f.path);
      }
    }
    for (const c of cmds.slice(0, 4)) {
      const out = await new Promise((resCmd) => {
        exec(c, { cwd: attachedFolder, timeout: 30000 }, (err, stdout, stderr) => {
          resCmd(((stdout || "") + (stderr || "") + (err ? "\n" + err.message : "")).trim());
        });
      });
      executedCmds.push({ cmd: c, output: out.slice(0, 6000) });
    }
    resolve({ createdDirs, writtenFiles, executedCmds });
  });
}

const HTML_UI = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>PocketDev Desktop — Antigravity Agentic AI IDE</title>
<style>
  :root{--bg:#13151b;--panel:#181b22;--panel2:#1e222b;--line:rgba(255,255,255,.09);--orange:#f25c05;--teal:#1abec2;--text:#f3f4f6;--muted:#9ca3af}
  *{box-sizing:border-box}
  body{margin:0;font-family:Inter,system-ui,sans-serif;background:var(--bg);color:var(--text);display:flex;flex-direction:column;height:100vh;overflow:hidden}
  header{background:linear-gradient(180deg,#222631,#161920);border-bottom:2px solid var(--orange);padding:8px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
  .brand{font-weight:900;font-size:1.05rem;display:flex;align-items:center;gap:8px}.brand b{color:var(--orange)}
  .hdr-right{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
  .pill{background:#252a35;border:1px solid rgba(255,255,255,.14);border-radius:999px;padding:4px 11px;font-size:.78rem;display:flex;align-items:center;gap:7px}
  .dot{width:8px;height:8px;border-radius:50%;background:var(--teal)}
  .workspace{flex:1;display:flex;overflow:hidden;min-height:0}
  .pane{display:flex;flex-direction:column;overflow:hidden;min-width:170px;background:var(--panel)}
  .resizer{width:5px;cursor:col-resize;background:rgba(255,255,255,.05);transition:background .15s;flex-shrink:0}
  .resizer:hover,.resizer.dragging{background:var(--teal)}
  .pane-head{padding:8px 12px;background:var(--panel2);font-size:.74rem;font-weight:800;text-transform:uppercase;letter-spacing:.07em;color:var(--teal);display:flex;justify-content:space-between;align-items:center;gap:6px;border-bottom:1px solid var(--line)}
  .scroll{flex:1;overflow-y:auto;padding:10px;min-height:0}
  input,textarea,select{width:100%;background:#101218;border:1px solid rgba(255,255,255,.14);color:#fff;border-radius:9px;padding:8px 10px;font-family:inherit;font-size:.86rem}
  button{background:linear-gradient(180deg,#ff6e1a,var(--orange));border:none;color:#fff;font-weight:700;padding:7px 12px;border-radius:9px;cursor:pointer;font-size:.8rem}
  button.teal{background:rgba(26,190,194,.16);border:1px solid rgba(26,190,194,.45);color:var(--teal)}
  button.ghost{background:#242834;border:1px solid var(--line);color:#e5e7eb}
  button.sm{padding:4px 8px;font-size:.72rem;border-radius:7px}
  .tree-row{padding:5px 7px;border-radius:6px;font-size:.82rem;cursor:pointer;display:flex;align-items:center;gap:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tree-row:hover{background:rgba(255,255,255,.07)}
  .tree-children{padding-left:14px;border-left:1px dashed rgba(255,255,255,.1);margin-left:8px}
  pre{margin:0;white-space:pre-wrap;font-family:ui-monospace,monospace;font-size:.81rem;line-height:1.45}
  .msg-user{margin:8px 0;padding:9px 12px;border-radius:11px;background:rgba(242,92,5,.15);border:1px solid rgba(242,92,5,.38);color:#fff;font-size:.87rem;line-height:1.45}
  .msg-user .tag{font-size:.68rem;font-weight:800;color:#ff8b3d;text-transform:uppercase;margin-bottom:3px}
  .msg-ai{margin:8px 0 12px;padding:12px 14px;border-radius:11px;background:#1d212b;border:1px solid var(--line);color:#e5e7eb;font-size:.87rem;line-height:1.55}
  .msg-ai h1,.msg-ai h2{color:#ff8b3d;margin:8px 0 5px;font-size:1.04rem}
  .msg-ai h3,.msg-ai h4{color:var(--teal);margin:8px 0 5px;font-size:.94rem}
  .msg-ai strong{color:#fff}
  .msg-ai em{color:#7dd3fc}
  .msg-ai code{background:#101217;color:#fbbf24;padding:2px 5px;border-radius:5px;font-family:ui-monospace,monospace;font-size:.8rem}
  .msg-ai table{width:100%;border-collapse:collapse;margin:8px 0;font-size:.8rem}
  .msg-ai th{background:rgba(26,190,194,.16);color:var(--teal);text-align:left;padding:6px 8px;border:1px solid var(--line)}
  .msg-ai td{padding:6px 8px;border:1px solid rgba(255,255,255,.08)}
  .code-wrap{background:#0e1015;border:1px solid var(--line);border-radius:9px;margin:8px 0;overflow:hidden}
  .code-head{background:#161922;padding:4px 10px;font-size:.7rem;color:var(--muted)}
  .code-wrap pre{padding:9px;color:#e5e7eb;overflow-x:auto}
  .approval-card{margin:10px 0;padding:12px;border-radius:12px;background:rgba(26,190,194,.1);border:1px solid var(--teal)}
  .approval-card h4{margin:0 0 6px;color:var(--teal);font-size:.86rem}
  .approval-list{font-family:ui-monospace,monospace;font-size:.76rem;color:#d1d5db;margin:6px 0 10px;max-height:120px;overflow-y:auto}
  .exec-box{margin-top:8px;padding:8px 10px;border-radius:8px;background:#0d1417;border:1px solid rgba(26,190,194,.35);font-size:.79rem;color:#a7f3d0}
  #editorArea{flex:1;resize:none;border:none;border-radius:0;background:#111319;color:#e5e7eb;font-family:ui-monospace,monospace;font-size:.84rem;line-height:1.5;padding:12px;outline:none}
</style>
</head>
<body>
<header>
  <div class="brand">⚡ pocket<b>dev</b> IDE <span style="font-size:.72rem;color:var(--muted);font-weight:600">v${APP_VERSION}</span></div>
  <div class="hdr-right">
    <div id="authArea" style="display:flex;gap:8px;align-items:center">
      <button class="teal sm" onclick="signInGoogle()">Proceed with Google</button>
    </div>
    <div class="pill"><span class="dot"></span><select id="modelSelect" onchange="currentModel=this.value" style="background:transparent;border:none;color:#fff;font-weight:700;font-size:.78rem;padding:0;width:auto;cursor:pointer;outline:none"><option value="gemini-4.0-hydrogen" style="background:#1e2027">Gemini 4.0 Hydrogen</option></select></div>
    <a href="https://pocketdevapp.com/#polar" target="_blank" style="text-decoration:none"><button class="sm">Top Up (Polar)</button></a>
    <button class="ghost sm" onclick="showHelpModal()">Help</button>
  </div>
</header>

<div class="workspace" id="workspace">
  <!-- 1. EXPLORER -->
  <div class="pane" id="paneExplorer" style="width:240px">
    <div class="pane-head">
      <span>Explorer</span>
      <div style="display:flex;gap:4px">
        <button class="teal sm" onclick="browseFolder()">Browse…</button>
        <button class="ghost sm" onclick="loadTree()">↻</button>
      </div>
    </div>
    <div style="padding:8px;border-bottom:1px solid var(--line);display:flex;flex-direction:column;gap:6px">
      <div style="display:flex;gap:4px">
        <input id="folderInput" placeholder="Local folder path..." style="font-size:.78rem;padding:6px 8px" onkeydown="if(event.key==='Enter')setFolder()" />
        <button class="sm" onclick="setFolder()">Go</button>
      </div>
      <select id="recentFolders" style="font-size:.74rem;padding:4px 6px" onchange="if(this.value)setFolder(this.value)"></select>
    </div>
    <div class="scroll" id="fileTree">Loading…</div>
  </div>
  <div class="resizer" data-left="paneExplorer" data-right="paneEditor"></div>

  <!-- 2. CODE EDITOR -->
  <div class="pane" id="paneEditor" style="width:320px">
    <div class="pane-head">
      <span id="editorFileLabel">Editor (No file open)</span>
      <div style="display:flex;gap:4px">
        <button class="teal sm" onclick="newFilePrompt()">+ File</button>
        <button class="sm" onclick="saveCurrentFile()">Save</button>
      </div>
    </div>
    <textarea id="editorArea" placeholder="Click any file in Explorer to view or edit it directly…"></textarea>
  </div>
  <div class="resizer" data-left="paneEditor" data-right="paneAgent"></div>

  <!-- 3. AGENTIC AI CHAT -->
  <div class="pane" id="paneAgent" style="flex:1;min-width:300px">
    <div class="pane-head">
      <span>Agentic AI <span id="statusLabel" style="color:var(--orange);margin-left:6px">Ready</span></span>
      <div style="display:flex;gap:8px;align-items:center">
        <label style="font-size:.72rem;color:#d1d5db;text-transform:none;letter-spacing:0;display:flex;align-items:center;gap:4px;cursor:pointer">
          <input type="checkbox" id="alwaysAllowToggle" style="width:auto;margin:0" /> Always Allow
        </label>
        <button class="ghost sm" onclick="showHistory()">History</button>
        <button class="teal sm" onclick="clearThread()">+ New</button>
      </div>
    </div>
    <div class="scroll" id="chatOut"><div class="msg-ai">⚡ <strong>PocketDev Antigravity IDE Ready!</strong><br/>1. Click <strong>Proceed with Google</strong> at top-right to sync your balance &amp; active AI models.<br/>2. Click <strong>Browse…</strong> to open any folder on your PC/Mac/Linux.<br/>3. Ask PocketDev AI to create folders, write/edit code, or run terminal commands — with full <strong>Yes / Always Allow / Other (Note)</strong> control.</div></div>
    <div style="padding:10px;border-top:1px solid var(--line)">
      <textarea id="promptBox" rows="3" placeholder="Ask anything, create folders/files, edit code, or run commands (Enter to send)…" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();runAgent();}"></textarea>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button style="flex:1" onclick="runAgent()">⚡ Send to Agentic AI</button>
      </div>
    </div>
  </div>
  <div class="resizer" data-left="paneAgent" data-right="paneTerm"></div>

  <!-- 4. LOCAL TERMINAL -->
  <div class="pane" id="paneTerm" style="width:270px">
    <div class="pane-head">Terminal <button class="ghost sm" onclick="document.getElementById('termOut').innerHTML=''">Clear</button></div>
    <div class="scroll" id="termOut"><pre style="color:var(--teal)">Terminal ready in attached folder.</pre></div>
    <div style="padding:8px;border-top:1px solid var(--line);display:flex;gap:6px">
      <input id="cmdInput" placeholder="npm test, dir, ls, python…" onkeydown="if(event.key==='Enter')runCmd()" />
      <button class="teal sm" onclick="runCmd()">Run</button>
    </div>
  </div>
</div>

<script>
  let currentModel = "gemini-4.0-hydrogen";
  let lastUpdated = "${LAST_UPDATED}";
  let currentOpenFile = "";
  let pendingActionsMap = {};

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
        if (inTable) { html += "</tbody></table>"; inTable = false; }
        const idx = parseInt(line.replace(/@@CODEBLOCK_|@@/g,""),10);
        html += blocks[idx] || "";
        continue;
      }
      if (/^\\|.+\\|$/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        if (/^\\|[\\s:-]+\\|$/.test(line.replace(/[^|\\s:-]/g,"")) && line.includes("---")) continue;
        const cells = line.slice(1,-1).split("|").map(c => c.trim());
        if (!inTable) { inTable = true; html += "<table><thead><tr>" + cells.map(c => "<th>"+inline(c)+"</th>").join("") + "</tr></thead><tbody>"; }
        else { html += "<tr>" + cells.map(c => "<td>"+inline(c)+"</td>").join("") + "</tr>"; }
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
      if (line) html += "<p style='margin:5px 0'>"+inline(line)+"</p>";
    }
    if (inList) html += "</ul>";
    if (inTable) html += "</tbody></table>";
    return html;
  }

  async function api(url, body){
    const r = await fetch(url, body ? {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)} : {});
    return r.json();
  }

  async function refreshAuth(){
    const st = await api("/api/auth-status");
    const area = document.getElementById("authArea");
    if (st.signedIn) {
      area.innerHTML = '<span class="pill" style="border-color:var(--teal)"><strong style="color:var(--teal)">$' + Number(st.balanceUsd||0).toFixed(2) + '</strong> · ' + escHtml(st.email) + '</span><button class="ghost sm" onclick="signOutGoogle()">Sign Out</button>';
    } else {
      area.innerHTML = '<button class="teal sm" onclick="signInGoogle()">Proceed with Google</button>';
    }
  }
  async function signInGoogle(){ await api("/api/open-auth", {}); }
  async function signOutGoogle(){ await api("/api/signout", {}); refreshAuth(); }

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

  function renderTreeNodes(nodes){
    return (nodes||[]).map(n => {
      if (n.dir) {
        const id = "dir_" + btoa(unescape(encodeURIComponent(n.rel))).replace(/[^a-zA-Z0-9]/g,"");
        return '<div><div class="tree-row" onclick="toggleDir(\\''+id+'\\',\\''+escHtml(n.rel)+'\\')">📁 <strong>'+escHtml(n.name)+'</strong></div><div class="tree-children" id="'+id+'" style="display:none">'+(n.children ? renderTreeNodes(n.children) : '')+'</div></div>';
      }
      return '<div class="tree-row" onclick="openFile(\\''+escHtml(n.rel)+'\\')">📄 '+escHtml(n.name)+'</div>';
    }).join("");
  }

  async function toggleDir(domId, rel){
    const el = document.getElementById(domId);
    if (!el) return;
    const isHidden = el.style.display === "none";
    el.style.display = isHidden ? "block" : "none";
    if (isHidden && !el.innerHTML.trim()) {
      const d = await api("/api/subdir", { rel });
      el.innerHTML = renderTreeNodes(d.nodes) || "<small style='color:var(--muted)'>Empty</small>";
    }
  }

  async function loadTree(){
    const d = await api("/api/tree");
    document.getElementById("folderInput").value = d.folder;
    document.getElementById("recentFolders").innerHTML = (d.recent||[]).map(r => '<option value="'+escHtml(r)+'"'+(r===d.folder?' selected':'')+'>📂 '+escHtml(r)+'</option>').join("");
    document.getElementById("fileTree").innerHTML = renderTreeNodes(d.tree) || "<small style='color:var(--muted)'>Empty folder</small>";
  }

  async function browseFolder(){
    const d = await api("/api/browse-folder", {});
    if (d.folder) loadTree();
  }

  async function setFolder(explicitPath){
    const f = explicitPath || document.getElementById("folderInput").value.trim();
    if(!f) return;
    await api("/api/folder", {folder:f});
    loadTree();
  }

  async function openFile(rel){
    const d = await api("/api/read", {file:rel});
    currentOpenFile = rel;
    document.getElementById("editorFileLabel").textContent = rel;
    document.getElementById("editorArea").value = d.content || "";
  }

  async function saveCurrentFile(){
    if (!currentOpenFile) { alert("Open or create a file first."); return; }
    await api("/api/write", { file: currentOpenFile, content: document.getElementById("editorArea").value });
    document.getElementById("statusLabel").textContent = "Saved " + currentOpenFile;
    loadTree();
  }

  async function newFilePrompt(){
    const rel = prompt("Enter new file path (e.g. cqx/info.txt or src/app.js):");
    if (!rel) return;
    await api("/api/write", { file: rel.trim(), content: "" });
    await loadTree();
    openFile(rel.trim());
  }

  async function runCmd(){
    const cmd = document.getElementById("cmdInput").value.trim();
    if(!cmd) return;
    document.getElementById("cmdInput").value = "";
    const out = document.getElementById("termOut");
    out.innerHTML += "<pre style='color:var(--orange);margin-top:8px'>$ "+escHtml(cmd)+"</pre>";
    const r = await api("/api/exec", {cmd});
    out.innerHTML += "<pre>"+escHtml(r.output||"")+"</pre>";
    out.scrollTop = out.scrollHeight;
  }

  function clearThread(){
    document.getElementById("chatOut").innerHTML = '<div class="msg-ai">🧹 New chat started. Ready!</div>';
    document.getElementById("promptBox").focus();
  }

  async function showHistory(){
    const h = await api("/api/history");
    const out = document.getElementById("chatOut");
    if (!h.items || !h.items.length) {
      out.innerHTML += '<div class="msg-ai">No synced transactions/history yet (Sign in with Google first).</div>';
    } else {
      out.innerHTML += '<div class="msg-ai"><strong>📜 Synced Account History:</strong><ul>' + h.items.map(t => '<li>'+escHtml(t.description || t.type)+' — <strong>$'+Number(t.amountUsd||0).toFixed(2)+'</strong></li>').join("") + '</ul></div>';
    }
    out.scrollTop = out.scrollHeight;
  }

  async function approveActions(actionId, mode){
    const actions = pendingActionsMap[actionId];
    if (!actions) return;
    const card = document.getElementById("appr_" + actionId);
    if (mode === "always") {
      document.getElementById("alwaysAllowToggle").checked = true;
    }
    if (mode === "other") {
      const note = prompt("Enter instruction / note for PocketDev AI (what to change or skip):");
      if (card) card.innerHTML = "<em style='color:var(--muted)'>Skipped actions. Sending your note…</em>";
      if (note && note.trim()) {
        document.getElementById("promptBox").value = note.trim();
        runAgent();
      }
      return;
    }
    if (card) card.innerHTML = "⏳ Applying changes in attached folder…";
    const res = await api("/api/apply-actions", actions);
    let summary = "✅ Applied in <code>" + escHtml(res.folder) + "</code>:";
    if (res.createdDirs?.length) summary += "<br/>📁 Folders: " + escHtml(res.createdDirs.join(", "));
    if (res.writtenFiles?.length) summary += "<br/>📄 Files: " + escHtml(res.writtenFiles.join(", "));
    if (res.executedCmds?.length) {
      const term = document.getElementById("termOut");
      res.executedCmds.forEach(ex => {
        summary += '<div class="exec-box"><strong>⚡ Ran:</strong> <code>'+escHtml(ex.cmd)+'</code><pre style="margin-top:4px">'+escHtml(ex.output||"(done)")+'</pre></div>';
        term.innerHTML += "<pre style='color:var(--orange);margin-top:8px'>$ "+escHtml(ex.cmd)+"</pre><pre>"+escHtml(ex.output||"")+"</pre>";
      });
      term.scrollTop = term.scrollHeight;
    }
    if (card) card.innerHTML = summary;
    loadTree();
  }

  async function runAgent(){
    const box = document.getElementById("promptBox");
    const promptText = box.value.trim();
    if(!promptText) return;
    box.value = "";
    box.focus();
    const out = document.getElementById("chatOut");
    out.innerHTML += '<div class="msg-user"><div class="tag">You</div>'+escHtml(promptText)+'</div>';
    const pendingId = "pending_" + Date.now();
    out.innerHTML += '<div class="msg-ai" id="'+pendingId+'">⏳ Thinking in attached folder…</div>';
    out.scrollTop = out.scrollHeight;
    document.getElementById("statusLabel").textContent = "Working…";
    try {
      const alwaysAllow = document.getElementById("alwaysAllowToggle").checked;
      const r = await api("/api/agent", { prompt: promptText, model: currentModel, alwaysAllow });
      document.getElementById("statusLabel").textContent = "Done";
      const el = document.getElementById(pendingId);
      let html = renderMd(r.reply || r.error || "No response");
      const hasPending = r.pendingActions && ((r.pendingActions.dirs?.length||0) + (r.pendingActions.files?.length||0) + (r.pendingActions.cmds?.length||0) > 0);
      if (hasPending && !alwaysAllow) {
        const aid = "a" + Date.now();
        pendingActionsMap[aid] = r.pendingActions;
        const list = [
          ...(r.pendingActions.dirs||[]).map(d => "📁 Create folder: " + d),
          ...(r.pendingActions.files||[]).map(f => "📄 Write file: " + f.path),
          ...(r.pendingActions.cmds||[]).map(c => "⚡ Run command: " + c),
        ];
        html += '<div class="approval-card" id="appr_'+aid+'"><h4>🛡️ Confirm Agentic Action in '+escHtml(r.folder)+'</h4><div class="approval-list">'+list.map(escHtml).join("<br/>")+'</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="sm" onclick="approveActions(\\''+aid+'\\',\\'yes\\')">✔ Yes</button><button class="teal sm" onclick="approveActions(\\''+aid+'\\',\\'always\\')">⚡ Always Allow</button><button class="ghost sm" onclick="approveActions(\\''+aid+'\\',\\'other\\')">✎ Other (Note)</button></div></div>';
      } else if (r.applied) {
        if (r.applied.createdDirs?.length) html += "<p style='color:var(--teal);font-weight:700'>📁 Created folders: "+escHtml(r.applied.createdDirs.join(", "))+"</p>";
        if (r.applied.writtenFiles?.length) html += "<p style='color:var(--teal);font-weight:700'>✅ Written files: "+escHtml(r.applied.writtenFiles.join(", "))+"</p>";
        if (r.applied.executedCmds?.length) {
          const term = document.getElementById("termOut");
          r.applied.executedCmds.forEach(ex => {
            html += '<div class="exec-box"><strong>⚡ Auto-Executed:</strong> <code>'+escHtml(ex.cmd)+'</code><pre style="margin-top:4px">'+escHtml(ex.output||"(done)")+'</pre></div>';
            term.innerHTML += "<pre style='color:var(--orange);margin-top:8px'>$ "+escHtml(ex.cmd)+"</pre><pre>"+escHtml(ex.output||"")+"</pre>";
          });
          term.scrollTop = term.scrollHeight;
        }
      }
      el.innerHTML = html;
      refreshAuth();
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
    alert("PocketDev Antigravity IDE v${APP_VERSION}\\nActive AI Model: " + currentModel + "\\nLast Sync: " + lastUpdated + "\\nOS: Windows / macOS / Linux");
  }

  // Draggable split-pane resizers
  document.querySelectorAll(".resizer").forEach(bar => {
    bar.addEventListener("mousedown", (e) => {
      e.preventDefault();
      bar.classList.add("dragging");
      const leftPane = document.getElementById(bar.dataset.left);
      const rightPane = document.getElementById(bar.dataset.right);
      const startX = e.clientX;
      const startLeftW = leftPane.getBoundingClientRect().width;
      const startRightW = rightPane.getBoundingClientRect().width;
      function onMove(ev) {
        const dx = ev.clientX - startX;
        const newLeft = Math.max(160, startLeftW + dx);
        const newRight = Math.max(180, startRightW - dx);
        leftPane.style.flex = "none";
        leftPane.style.width = newLeft + "px";
        if (rightPane.id !== "paneAgent") {
          rightPane.style.flex = "none";
          rightPane.style.width = newRight + "px";
        }
      }
      function onUp() {
        bar.classList.remove("dragging");
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      }
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
  });

  refreshAuth(); loadConfig(); loadTree();
</script>
</body>
</html>`;

function openUrlInBrowser(url) {
  const opener = process.platform === "win32"
    ? `start "" "${url}"`
    : process.platform === "darwin"
    ? `open "${url}"`
    : `xdg-open "${url}"`;
  exec(opener);
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (req.method === "GET" && reqUrl.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(HTML_UI);
    return;
  }
  if (req.method === "GET" && reqUrl.pathname === "/auth-callback") {
    const token = reqUrl.searchParams.get("token") || "";
    const email = reqUrl.searchParams.get("email") || "";
    const name = reqUrl.searchParams.get("name") || "";
    if (token) saveSession({ idToken: token, email, name });
    res.writeHead(302, { Location: "/" });
    res.end();
    return;
  }
  if (req.method === "GET" && reqUrl.pathname === "/api/tree") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ folder: attachedFolder, recent: recentFolders, tree: buildTree(attachedFolder) }));
    return;
  }

  let body = "";
  for await (const chunk of req) body += chunk;
  const data = body ? JSON.parse(body) : {};

  if (reqUrl.pathname === "/api/auth-status") {
    let balanceUsd = 0;
    if (session.idToken) {
      try {
        const pr = await fetch(`${BACKEND}/auth/profile`, { headers: { Authorization: `Bearer ${session.idToken}` } });
        if (pr.ok) {
          const pd = await pr.json();
          balanceUsd = pd.balanceUsd ?? pd.balance ?? 0;
        }
      } catch (_) {}
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ signedIn: Boolean(session.idToken), email: session.email, name: session.name, balanceUsd }));
    return;
  }
  if (reqUrl.pathname === "/api/open-auth") {
    openUrlInBrowser(`${AUTH_BRIDGE}?callback=${encodeURIComponent(`http://127.0.0.1:${PORT}/auth-callback`)}`);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ opened: true }));
    return;
  }
  if (reqUrl.pathname === "/api/signout") {
    saveSession({ idToken: "", email: "", name: "" });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (reqUrl.pathname === "/api/history") {
    let items = [];
    if (session.idToken) {
      try {
        const r = await fetch(`${BACKEND}/auth/transactions`, { headers: { Authorization: `Bearer ${session.idToken}` } });
        if (r.ok) { const j = await r.json(); items = j.transactions || j.items || []; }
      } catch (_) {}
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ items }));
    return;
  }
  if (reqUrl.pathname === "/api/browse-folder") {
    const picked = await pickOsFolder();
    if (picked) {
      attachedFolder = path.resolve(picked);
      recentFolders = [attachedFolder, ...recentFolders.filter(x => x !== attachedFolder)].slice(0, 10);
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ folder: picked ? attachedFolder : "" }));
    return;
  }
  if (reqUrl.pathname === "/api/folder") {
    if (data.folder && fs.existsSync(data.folder)) {
      attachedFolder = path.resolve(data.folder);
      recentFolders = [attachedFolder, ...recentFolders.filter(x => x !== attachedFolder)].slice(0, 10);
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ folder: attachedFolder }));
    return;
  }
  if (reqUrl.pathname === "/api/subdir") {
    const p = path.resolve(attachedFolder, data.rel || "");
    const nodes = p.startsWith(path.resolve(attachedFolder)) ? buildTree(p, 0) : [];
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ nodes }));
    return;
  }
  if (reqUrl.pathname === "/api/read") {
    const p = path.resolve(attachedFolder, data.file || "");
    const content = p.startsWith(path.resolve(attachedFolder)) && fs.existsSync(p) ? fs.readFileSync(p, "utf8").slice(0, 80000) : "";
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ content }));
    return;
  }
  if (reqUrl.pathname === "/api/write") {
    const p = path.resolve(attachedFolder, data.file || "");
    if (p.startsWith(path.resolve(attachedFolder))) {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, String(data.content ?? ""), "utf8");
    }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (reqUrl.pathname === "/api/exec") {
    exec(data.cmd, { cwd: attachedFolder, timeout: 30000 }, (err, stdout, stderr) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ output: (stdout || "") + (stderr || "") + (err ? "\n" + err.message : "") }));
    });
    return;
  }
  if (reqUrl.pathname === "/api/apply-actions") {
    const applied = await executeActions(data);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ folder: attachedFolder, ...applied }));
    return;
  }
  if (reqUrl.pathname === "/api/agent") {
    try {
      const files = flatFiles(attachedFolder).slice(0, 35);
      const ctx = `Attached Local Folder: ${attachedFolder}\nFiles:\n${files.join("\n")}\n\nUser Request:\n${data.prompt}\n\nInstructions: You are PocketDev Agentic IDE. When creating/editing files, put the relative filepath (e.g. cqx/info.txt) on the line immediately before each \`\`\` code block. For folders, you may also include MKDIR: folder_name. For terminal commands, use \`\`\`bash or \`\`\`powershell blocks.`;
      const headers = { "Content-Type": "application/json" };
      if (session.idToken) headers.Authorization = `Bearer ${session.idToken}`;
      const apiRes = await fetch(`${BACKEND}/gemini/generateContent?model=${encodeURIComponent(data.model || "auto")}`, {
        method: "POST",
        headers,
        body: JSON.stringify({ contents: [{ parts: [{ text: ctx }] }] }),
      });
      const json = await apiRes.json();
      const reply = json?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("\n") || json?.error?.message || "No response";
      const pendingActions = extractAgentActions(reply);

      let applied = null;
      if (data.alwaysAllow) {
        applied = await executeActions(pendingActions);
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ reply, folder: attachedFolder, pendingActions, applied }));
    } catch (e) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }
  res.writeHead(404); res.end();
});

function launchIdeWindow(url) {
  if (process.platform === "win32") {
    const candidates = [
      process.env["ProgramFiles"] + "\\Google\\Chrome\\Application\\chrome.exe",
      process.env["ProgramFiles(x86)"] + "\\Google\\Chrome\\Application\\chrome.exe",
      process.env["LocalAppData"] + "\\Google\\Chrome\\Application\\chrome.exe",
      process.env["ProgramFiles(x86)"] + "\\Microsoft\\Edge\\Application\\msedge.exe",
      process.env["ProgramFiles"] + "\\Microsoft\\Edge\\Application\\msedge.exe",
    ];
    const exe = candidates.find(p => p && fs.existsSync(p));
    if (exe) {
      const child = spawn(exe, [`--app=${url}`], { detached: true, stdio: "ignore" });
      child.unref();
      return;
    }
    exec(`cmd /c start "" "${url}"`);
    return;
  }
  if (process.platform === "darwin") {
    exec(`open -a "Google Chrome" --args --app=${url} || open "${url}"`);
    return;
  }
  exec(`xdg-open "${url}"`);
}

server.on("error", (err) => {
  const url = `http://127.0.0.1:${PORT}`;
  if (err && err.code === "EADDRINUSE") {
    console.log(`PocketDev IDE is already running at ${url} — opening window...`);
    launchIdeWindow(url);
  } else {
    console.error("Server error:", err);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${PORT}`;
  console.log(`PocketDev Antigravity IDE v${APP_VERSION} running at ${url}`);
  launchIdeWindow(url);
});
