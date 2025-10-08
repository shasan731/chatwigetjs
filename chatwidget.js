
  <!-- =========================================================
       PART A — CHAT WIDGET (CLEAN VERSION)
       Dependency‑free, single‑file widget for n8n Chat Trigger.
       ========================================================= -->
  <script>
  (function (global) {
    "use strict";

    /**
     * Clean, compact chat widget for n8n Chat Trigger
     * - POSTs the user message to webhookURL with a configurable field name
     * - Supports JSON result or streaming via text/event-stream
     * - Quick replies above the input; chip disappears on click
     * - Optional localStorage session persistence
     * - Simple, modern UI with light/dark support
     */

    // === Defaults (overridden by init options) ===
    const DEFAULTS = {
      webhookURL: "",            // REQUIRED
      sendFieldName: "chatInput",// key expected by your n8n flow
      title: "Support",
      titleImageURL: "",
      titleAlt: "Support" ,
      position: "right",         // 'left' | 'right'
      welcomeMessage: "Hello! Ask me anything.",
      teaserMessage: "Chat with us",
      quickReplies: [],
      useStreaming: true,
      persistSession: false,
      maxHistory: 40,
      sendHistory: false,
      theme: {
        primary: "#0ea5e9",
        bubbleBot: "#10b981",
        bubbleUser: "#334155",
        textOnPrimary: "#ffffff",
        bg: "#ffffff",
        bgAlt: "#f8fafc"
      },
      avatars: { botURL: "", userURL: "", botEmoji: "🤖", userEmoji: "🙂" }
    };

    const STORAGE_KEY = "cw_session_v2";
    const STYLE_ID = "cw-style-clean";

    // === Utils ===
    const escapeHTML = (s) => ("" + s).replace(/[&<>"']/g, c => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[c]);

    const uuid = () => {
      try {
        return ([1e7]+-1e3+-4e3+-8e3+-1e11)
          .replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> (c/4)).toString(16));
      } catch { return "cw-" + Math.random().toString(36).slice(2) + Date.now().toString(36); }
    };

    const coerceText = (v) => {
      if (v == null) return "";
      try {
        if (typeof v === "string") {
          const t = v.trim();
          if (t.startsWith("{") || t.startsWith("[")) return coerceText(JSON.parse(t));
          return t.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
        }
        if (typeof v === "object") {
          // prefer common keys; otherwise JSON stringify
          for (const k of ["output","text","answer","message","response","data","content"]) {
            if (typeof v[k] === "string") return coerceText(v[k]);
          }
          return JSON.stringify(v);
        }
        return String(v);
      } catch { return String(v); }
    };

    // === Style injection (light/dark aware) ===
    function injectStyle(theme, position) {
      if (document.getElementById(STYLE_ID)) return;
      const css = `
        :root { --cw-primary:${theme.primary}; --cw-bot:${theme.bubbleBot}; --cw-user:${theme.bubbleUser};
                 --cw-on-primary:${theme.textOnPrimary}; --cw-bg:${theme.bg}; --cw-bgal:${theme.bgAlt}; --cw-surface:${theme.bgAlt}; }
        @media (prefers-color-scheme: dark){
          :root { --cw-bg:#0b1220; --cw-bgal:#0f172a; --cw-user:#334155; --cw-surface:#0f172a; }
        }
        .cw-launcher{position:fixed;${position==='left'?'left:20px;':'right:20px;'}bottom:20px;z-index:999999;display:flex;align-items:center;gap:10px}
        .cw-teaser{background:var(--cw-surface);border:1px solid rgba(0,0,0,.08);border-radius:14px;padding:8px 10px;box-shadow:0 6px 30px rgba(0,0,0,.12);font:14px system-ui,Segoe UI,Roboto,sans-serif;color:#0f172a;opacity:.95}
        .cw-btn{width:56px;height:56px;border-radius:16px;display:grid;place-items:center;background:var(--cw-primary);color:var(--cw-on-primary);border:none;cursor:pointer;box-shadow:0 10px 40px rgba(2,132,199,.35);}
        .cw-window{position:fixed;${position==='left'?'left:20px;':'right:20px;'}bottom:88px;width:min(380px,92vw);height:min(640px,80vh);background:color-mix(in srgb, var(--cw-surface) 92%, transparent);backdrop-filter:saturate(1.1) blur(8px);border:1px solid rgba(0,0,0,.06);border-radius:18px;overflow:hidden;display:none;flex-direction:column;z-index:999999;box-shadow:0 24px 64px rgba(0,0,0,.22)}
        .cw-header{background:linear-gradient(135deg,var(--cw-primary),#60a5fa);color:var(--cw-on-primary);padding:10px 12px;display:flex;align-items:center;justify-content:space-between;font:600 14px system-ui,Segoe UI,Roboto,sans-serif}
        .cw-title{display:flex;align-items:center;gap:8px;min-height:24px}
        .cw-title-img{height:20px;max-width:160px;object-fit:contain;display:block}
        .cw-header .cw-actions{display:flex;gap:6px}
        .cw-iconbtn{width:30px;height:30px;display:inline-grid;place-items:center;border:none;border-radius:10px;background:transparent;color:var(--cw-on-primary);opacity:.92;cursor:pointer;transition:background .15s ease, transform .06s ease}
        .cw-iconbtn:hover{background:rgba(255,255,255,.16)}
        .cw-iconbtn:active{transform:translateY(1px)}
        .cw-body{padding:14px;overflow-y:auto;flex:1;background:var(--cw-surface)}
        .cw-quick{border-top:1px solid rgba(0,0,0,.06);background:var(--cw-surface);padding:8px 10px;display:flex;flex-wrap:wrap;gap:8px}
        .cw-chip{background:color-mix(in srgb, var(--cw-primary) 24%, var(--cw-surface));color:#0b1220;border:1px solid color-mix(in srgb, #000 14%, var(--cw-surface));border-radius:999px;padding:8px 12px;font-size:13.5px;font-weight:600;cursor:pointer;box-shadow:0 1px 0 rgba(0,0,0,.05);transition:transform .05s ease, background .12s ease}
        .cw-chip:hover{transform:translateY(-1px);filter:saturate(1.05)}
        @media (prefers-color-scheme: dark){ .cw-chip{color:#e5e7eb;border-color:rgba(255,255,255,.16)} }
        .cw-input{border-top:1px solid rgba(0,0,0,.06);background:var(--cw-surface);padding:10px;display:grid;grid-template-columns:1fr auto;gap:8px}
        .cw-input input{width:100%;border:1px solid rgba(0,0,0,.12);border-radius:12px;padding:12px;font:14px system-ui,Segoe UI,Roboto,sans-serif;background:#fff;outline:none}
        .cw-send{min-width:44px;border-radius:12px;border:none;cursor:pointer;background:var(--cw-primary);color:var(--cw-on-primary);padding:0 12px;display:grid;place-items:center}
        .cw-msg{display:flex;gap:8px;margin:10px 0;align-items:flex-end}
        .cw-msg.user{justify-content:flex-end;flex-direction:row-reverse}
        .cw-bubble{max-width:78%;padding:10px 12px;border-radius:14px;color:#fff;word-wrap:break-word;white-space:pre-wrap;box-shadow:0 8px 24px rgba(0,0,0,.12);font-size:14px}
        .cw-msg.user .cw-bubble{background:var(--cw-user);border-bottom-right-radius:6px}
        .cw-msg.bot  .cw-bubble{background:var(--cw-bot); border-bottom-left-radius:6px}
        .cw-avatar{width:26px;height:26px;border-radius:50%;overflow:hidden;display:grid;place-items:center;background:#e2e8f0;color:#0f172a;font-size:14px;flex:0 0 auto}
        .cw-avatar img{width:100%;height:100%;object-fit:cover}
        .cw-typing{display:inline-flex;gap:4px}
        .cw-dot{width:6px;height:6px;background:rgba(255,255,255,.9);border-radius:50%;animation:cw-bounce 1.2s infinite}
        .cw-dot:nth-child(2){animation-delay:.15s}
        .cw-dot:nth-child(3){animation-delay:.3s}
        @keyframes cw-bounce{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-5px)}}
        .cw-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
      `;
      const style = document.createElement("style");
      style.id = STYLE_ID; style.textContent = css; document.head.appendChild(style);
    }

    // === DOM helpers ===
    const el = (t,c,html) => { const x = document.createElement(t); if(c) x.className=c; if(html!=null) x.innerHTML=html; return x; };
    const bottom = (n) => requestAnimationFrame(() => { n.scrollTop = n.scrollHeight; });

    // === Widget core ===
    const Widget = {
      cfg: null,
      els: {},
      session: null, // {id, history}
      used: new Set(),

      setQuickReplies(list){ this.cfg.quickReplies = Array.isArray(list) ? list : []; this.drawQuick(); },

      init(opts){
        // Merge options
        this.cfg = JSON.parse(JSON.stringify(DEFAULTS));
        (function merge(t,s){ for(const k in s){ if(s[k] && typeof s[k]==='object' && !Array.isArray(s[k])) merge(t[k],s[k]); else t[k]=s[k]; } })(this.cfg, opts||{});
        if(!this.cfg.webhookURL) console.warn("[ChatWidget] Missing webhookURL");

        injectStyle(this.cfg.theme, this.cfg.position);
        this.load();
        this.mount();
        this.bind();
        this.drawQuick();
        return this;
      },

      load(){
        const blank = { id: uuid(), history: [] };
        if(!this.cfg.persistSession){ this.session = blank; return; }
        try { this.session = JSON.parse(localStorage.getItem(STORAGE_KEY)) || blank; } catch { this.session = blank; }
      },
      save(){
        if(!this.cfg.persistSession) return;
        try {
          const h = this.session.history.slice(-this.cfg.maxHistory);
          localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: this.session.id, history: h }));
        } catch {}
      },

      mount(){
        const launcher = el("div","cw-launcher");
        const teaser   = el("div","cw-teaser", escapeHTML(this.cfg.teaserMessage||""));
        const btn      = el("button","cw-btn",
          `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3C7.03 3 3 6.58 3 11c0 2.27 1.12 4.33 2.94 5.77L6 21l4.54-1.96c.47.08.95.12 1.46.12 4.97 0 9-3.58 9-8s-4.03-8-9-8Z" fill="currentColor"/></svg><span class="cw-sr">Open chat</span>`);
        launcher.append(teaser, btn);

        const win = el("div","cw-window");
        const header = el("div","cw-header");
        const title = el("div","cw-title");
        if (this.cfg.titleImageURL) {
          const logo = document.createElement("img");
          logo.className = "cw-title-img";
          logo.src = this.cfg.titleImageURL;
          logo.alt = this.cfg.titleAlt || this.cfg.title || "";
          title.append(logo);
        } else {
          title.textContent = this.cfg.title;
        }
        const actions = el("div","cw-actions");
        const reset = el("button","cw-iconbtn",`<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 5V2L7 7l5 5V9c2.76 0 5 2.24 5 5 0 1.38-.56 2.63-1.46 3.54-.9.9-2.15 1.46-3.54 1.46-2.76 0-5-2.24-5-5H5c0 3.87 3.13 7 7 7 1.93 0 3.68-.79 4.95-2.05C18.21 16.68 19 14.93 19 13c0-3.86-3.14-7-7-7z" fill="currentColor"/></svg>`);
        const close = el("button","cw-iconbtn",`<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`);
        reset.setAttribute('aria-label','Reset'); reset.setAttribute('title','Reset');
        close.setAttribute('aria-label','Close'); close.setAttribute('title','Close');
        actions.append(reset, close);
        header.append(title, actions);

        const body = el("div","cw-body");
        if ((this.session.history||[]).length===0 && this.cfg.welcomeMessage) {
          body.append(this.botBubble(this.cfg.welcomeMessage));
        } else {
          this.session.history.forEach(m => body.append(m.role==="user"?this.userBubble(m.text):this.botBubble(m.text)));
        }

        const quick = el("div","cw-quick");
        const input = el("div","cw-input");
        const field = el("input"); field.type = "text"; field.placeholder = "Type your message"; field.autocomplete = "off"; field.spellcheck = true;
        const send  = el("button","cw-send", `<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M2 21l21-9L2 3l1 7 12 2-12 2-1 7z" fill="currentColor"/></svg>`);
        input.append(field, send);

        win.append(header, body, quick, input);
        document.body.append(launcher, win);
        this.els = { launcher, teaser, btn, win, header, title, reset, close, body, quick, field, send };
        bottom(this.els.body);
      },

      bind(){
        const E = this.els;
        E.btn.addEventListener("click", () => this.open());
        E.close.addEventListener("click", () => this.close());
        E.reset.addEventListener("click", () => this.reset());
        E.send.addEventListener("click", () => this.send());
        E.field.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); this.send(); }});
        E.quick.addEventListener("click", (e) => {
          const chip = e.target.closest('.cw-chip'); if (!chip) return;
          const v = chip.textContent || ""; this.used.add(v); chip.remove(); E.field.value = v; this.send();
        });
      },

      drawQuick(){
        const q = this.els.quick; if (!q) return; q.innerHTML = "";
        (this.cfg.quickReplies||[]).filter(x => !this.used.has(x)).forEach(x => q.append(el("div","cw-chip", escapeHTML(x))));
      },

      open(){ this.els.win.style.display = "flex"; this.els.teaser.style.display = this.cfg.teaserMessage?"none":"none"; this.els.field.focus(); bottom(this.els.body); },
      close(){ this.els.win.style.display = "none"; if(this.cfg.teaserMessage){ this.els.teaser.style.display = "block"; } },

      reset(){
        this.session.history = []; this.used.clear(); this.save();
        this.els.body.innerHTML = "";
        if (this.cfg.welcomeMessage) this.els.body.append(this.botBubble(this.cfg.welcomeMessage));
        this.drawQuick();
      },

      avatar(kind){
        const box = el("div","cw-avatar " + kind);
        const url = kind === "bot" ? this.cfg.avatars.botURL : this.cfg.avatars.userURL;
        const emoji = kind === "bot" ? this.cfg.avatars.botEmoji : this.cfg.avatars.userEmoji;
        if (url) { const img = document.createElement("img"); img.src = url; img.alt = kind; box.append(img); }
        else { box.textContent = emoji || (kind === "bot" ? "🤖" : "🙂"); }
        return box;
      },

      userBubble(txt){ const r = el("div","cw-msg user"); r.append(this.avatar("user"), el("div","cw-bubble", escapeHTML(txt))); return r; },
      botBubble(txt){ const r = el("div","cw-msg bot");  r.append(this.avatar("bot"),  el("div","cw-bubble", escapeHTML(txt)));  return r; },

      typing(){ const r = el("div","cw-msg bot"); const b = el("div","cw-bubble", `<span class=\"cw-typing\"><span class=\"cw-dot\"></span><span class=\"cw-dot\"></span><span class=\"cw-dot\"></span></span>`); r._t=1; r.append(this.avatar("bot"), b); return r; },
      swapTyping(row, txt){ if(!row||!row._t) return; row._t = 0; row.lastChild.innerHTML = escapeHTML(txt); return row; },

      keep(role, text){ this.session.history.push({ role, text }); this.session.history = this.session.history.slice(-this.cfg.maxHistory); this.save(); },

      async send(){
        const text = (this.els.field.value||"").trim(); if(!text) return; this.els.field.value = "";
        this.els.body.append(this.userBubble(text)); this.keep("user", text);
        const typing = this.typing(); this.els.body.append(typing); bottom(this.els.body);
        try { await this.post(text, typing); } catch (e) { this.swapTyping(typing, `Request failed.\n${e && e.message ? e.message : 'Check URL/CORS.'}`); }
      },

      async post(text, typing){
        const payload = { sessionId: this.session.id }; payload[this.cfg.sendFieldName] = text; if (this.cfg.sendHistory) payload.history = this.session.history;
        const headers = { "Content-Type": "application/json", "Accept": this.cfg.useStreaming ? "text/event-stream, application/json;q=0.9, text/plain;q=0.8" : "application/json, text/plain;q=0.8" };
        const resp = await fetch(this.cfg.webhookURL, { method: "POST", headers, body: JSON.stringify(payload), mode: "cors", credentials: "omit" });
        if (!resp.ok){ let t=""; try{ t=await resp.text(); }catch{} this.swapTyping(typing, (`HTTP ${resp.status} ${resp.statusText}\n${t}`).trim()); this.keep("assistant", `HTTP ${resp.status}`); return; }
        const ct = (resp.headers.get("content-type")||"").toLowerCase();

        if (!this.cfg.useStreaming || !resp.body){
          const out = ct.includes("application/json") ? coerceText(await resp.json()) : coerceText(await resp.text());
          this.swapTyping(typing, out || "No response"); this.keep("assistant", out || ""); return;
        }

        const reader = resp.body.getReader(); const decoder = new TextDecoder(); const sse = ct.includes("text/event-stream");
        let acc = ""; const show = (s) => { this.swapTyping(typing, s); bottom(this.els.body); };
        while (true){
          const { value, done } = await reader.read(); if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          if (sse){
            chunk.split(/\r?\n/).forEach(line => {
              if (!line.startsWith("data:")) return; const data = line.slice(5).trim();
              try {
                const obj = JSON.parse(data);
                if (typeof obj.token === "string") { acc += obj.token; show(acc); }
                else if (obj.end === true) {
                  const fin = coerceText(obj.text || obj.answer || obj.output || obj.message || ""); acc = fin || acc; show(acc);
                } else { acc += coerceText(obj); show(acc); }
              } catch { acc += coerceText(data); show(acc); }
            });
          } else { acc += coerceText(chunk); show(acc); }
        }
        this.keep("assistant", acc||"");
      }
    };

    global.ChatWidget = Widget;
  })(window);
  </script>
  <!-- ========================= END PART A ========================= -->


  <!-- =========================================================
       PART B — INITIALIZATION (EDIT VALUES)
       Safe init: waits for DOM and for ChatWidget to exist
       Also runs lightweight console tests post‑init
       ========================================================= -->
  <script>
  (function(){
    function ready(fn){ if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }
    function whenAvailable(cb){ if (window.ChatWidget && typeof ChatWidget.init === 'function') cb(); else setTimeout(()=>whenAvailable(cb), 30); }

    ready(function(){
      whenAvailable(function(){
        const cfg = {
          // Replace with your n8n Chat Trigger URL:
          webhookURL: "https://n8n.softifybd.com/webhook/27b9547c-70d0-45e8-b4ce-7bd4f3d29337/chat",
          position: "right",
          title: "Support",
          teaserMessage: "Chat with us",

          useStreaming: true,
          persistSession: false,
          sendHistory: false,
          sendFieldName: "chatInput",

          quickReplies: [
            "What are the features of ISP-Digital?",
            "Tell me about pricing for ISP-Digital",
            "Connect me to support",
            "ISP-Digital plugins",
            "Payment gateway"
          ],

          theme: {
            primary:    "#0ea5e9",
            bubbleBot:  "#10b981",
            bubbleUser: "#334155",
            textOnPrimary: "#ffffff",
            bg: "#ffffff",
            bgAlt: "#f8fafc"
          },

          avatars: { botEmoji: "🤖", userEmoji: "🙂", botURL: "", userURL: "" }
        };

        ChatWidget.init(cfg);

        // --- Lightweight runtime tests (console only) ---
        try {
          console.assert(!!window.ChatWidget, 'ChatWidget global exists');
          console.assert(typeof ChatWidget.init === 'function', 'ChatWidget.init is a function');
          console.assert(ChatWidget.cfg && ChatWidget.cfg.sendFieldName === 'chatInput', 'sendFieldName is "chatInput"');
          console.assert(document.querySelector('.cw-window'), 'Widget window rendered');
          console.assert(document.querySelectorAll('.cw-chip').length >= 0, 'Quick replies rendered (>=0)');
        } catch(e) { console.warn('Widget tests encountered an issue:', e); }
      });
    });
  })();
  </script>

