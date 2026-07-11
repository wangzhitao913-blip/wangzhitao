/* ============================================================
   AI 学习助手 - 前端交互（含对话持久化）
   ============================================================ */

// ---------- 状态 ----------
let sessionId = "session-" + Date.now();
let currentMode = "qa";
let isSending = false;
let currentMessages = [];   // 当前对话的消息记录
const STORAGE_KEY = "ai-assistant-history";
const MAX_HISTORY = 50;     // 最多保存 50 条对话

const MODES = {
    qa:       { label: "智能问答", hint: "智能问答模式", promptPrefix: "" },
    learn:    { label: "知识学习", hint: "知识学习模式", promptPrefix: "请以教学方式讲解以下知识点，给出概念定义、原理说明、代码示例和学习建议：" },
    code:     { label: "代码分析", hint: "代码分析模式", promptPrefix: "请作为代码审查专家，分析以下代码的质量问题、潜在风险并给出改进建议：" },
    practice: { label: "练习巩固", hint: "练习巩固模式", promptPrefix: "请围绕以下主题出几道练习题（含参考答案与解析），帮助我巩固理解：" }
};

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const chatMessages = $("chatMessages");
const userInput = $("userInput");
const sendBtn = $("sendBtn");
const clearBtn = $("clearBtn");
const welcomeScreen = $("welcomeScreen");
const statusDot = $("statusDot");
const statusText = $("statusText");
const topbarMode = $("topbarMode");
const hintMode = $("hintMode");
const charCounter = $("charCounter");
const historyList = $("historyList");
const imageInput = $("imageInput");
const imagePreview = $("imagePreview");
const previewImg = $("previewImg");
const removeImageBtn = $("removeImageBtn");
const uploadBtn = $("uploadBtn");

// 移动端遮罩层
const sidebarOverlay = $("sidebarOverlay");

// 当前选中的图片（base64 含 data: 前缀）
let selectedImage = null;

// ---------- 工具函数 ----------
function escapeHtml(text) {
    if (text == null) return "";
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function nowTime() {
    const d = new Date();
    return d.getHours().toString().padStart(2, "0") + ":" +
           d.getMinutes().toString().padStart(2, "0");
}

function formatDate(ts) {
    const d = new Date(ts);
    const now = new Date();
    const diff = now - d;
    if (diff < 60000) return "刚刚";
    if (diff < 3600000) return Math.floor(diff / 60000) + " 分钟前";
    if (d.toDateString() === now.toDateString()) return "今天 " + nowTime.call(d);
    if (d.toDateString() === new Date(now - 86400000).toDateString()) return "昨天";
    return (d.getMonth() + 1) + "/" + d.getDate() + " " + nowTime.call(d);
}

// ---------- 对话持久化 ----------
function getHistory() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch (e) { return []; }
}

function saveHistory(history) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    } catch (e) {
        console.warn("保存对话失败:", e);
    }
}

function saveCurrentConversation() {
    if (currentMessages.length === 0) return;

    const history = getHistory();
    const title = currentMessages.find(m => m.type === "message" && m.role === "user");
    const titleText = title ? title.content.substring(0, 30) : "新对话";

    const existingIdx = history.findIndex(c => c.id === sessionId);
    const conv = {
        id: sessionId,
        title: titleText,
        mode: currentMode,
        updatedAt: Date.now(),
        messages: currentMessages
    };

    if (existingIdx >= 0) {
        conv.createdAt = history[existingIdx].createdAt;
        history[existingIdx] = conv;
    } else {
        conv.createdAt = Date.now();
        history.unshift(conv);
    }

    // 限制数量
    if (history.length > MAX_HISTORY) {
        history.length = MAX_HISTORY;
    }

    saveHistory(history);
    renderHistoryList();
}

function loadConversation(convId) {
    const history = getHistory();
    const conv = history.find(c => c.id === convId);
    if (!conv) return;

    // 先保存当前对话
    if (currentMessages.length > 0) saveCurrentConversation();

    // 切换到目标对话
    sessionId = conv.id;
    currentMode = conv.mode || "qa";
    switchMode(currentMode);
    currentMessages = conv.messages;

    // 清空聊天区
    const msgs = chatMessages.querySelectorAll(".message, .collapsible, .typing-indicator");
    msgs.forEach(m => m.remove());

    if (currentMessages.length === 0) {
        showWelcome();
    } else {
        hideWelcome();
        // 重新渲染所有消息
        currentMessages.forEach(entry => {
            if (entry.type === "message") {
                renderMessage(entry.role, entry.content, entry.time, entry.image);
            } else if (entry.type === "thinking") {
                renderCollapsible("thinking", "思考过程", renderMarkdown(entry.content));
            } else if (entry.type === "tool") {
                renderToolCallsBlock(entry.toolCalls);
            } else if (entry.type === "source") {
                renderSourcesBlock(entry.sources);
            }
        });
        scrollToBottom();
    }
    setStatus("ok");
    highlightHistoryItem(convId);
    closeSidebarOnMobile();
}

function deleteConversation(convId) {
    let history = getHistory();
    history = history.filter(c => c.id !== convId);
    saveHistory(history);
    renderHistoryList();

    // 如果删除的是当前对话，清空聊天区
    if (convId === sessionId) {
        newChat();
    }
}

function clearAllHistory() {
    if (!confirm("确定要清空所有历史对话吗？此操作不可撤销。")) return;
    localStorage.removeItem(STORAGE_KEY);
    renderHistoryList();
    newChat();
}

function renderHistoryList() {
    if (!historyList) return;
    const history = getHistory();

    if (history.length === 0) {
        historyList.innerHTML = '<div class="history-empty">暂无历史对话<br><span class="history-empty-sub">发送消息后会自动保存</span></div>';
        return;
    }

    // 按日期分组
    const groups = { today: [], yesterday: [], week: [], older: [] };
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const yesterdayStart = todayStart - 86400000;
    const weekStart = todayStart - 7 * 86400000;

    history.forEach(conv => {
        const t = conv.updatedAt || conv.createdAt || Date.now();
        if (t >= todayStart) groups.today.push(conv);
        else if (t >= yesterdayStart) groups.yesterday.push(conv);
        else if (t >= weekStart) groups.week.push(conv);
        else groups.older.push(conv);
    });

    const groupLabels = { today: "今天", yesterday: "昨天", week: "7 天内", older: "更早" };
    const modeIcons = { qa: "💬", learn: "📚", code: "🔍", practice: "✍️" };

    let html = "";
    for (const key of ["today", "yesterday", "week", "older"]) {
        if (groups[key].length === 0) continue;
        html += '<div class="history-group-label">' + groupLabels[key] + '</div>';
        groups[key].forEach(conv => {
            const active = conv.id === sessionId ? " active" : "";
            const icon = modeIcons[conv.mode] || "💬";
            const msgCount = conv.messages.filter(m => m.type === "message").length;
            html += '<div class="history-item' + active + '" data-id="' + conv.id + '" onclick="loadConversation(\'' + conv.id + '\')">';
            html += '<span class="history-item-icon">' + icon + '</span>';
            html += '<div class="history-item-info">';
            html += '<div class="history-item-title">' + escapeHtml(conv.title) + '</div>';
            html += '<div class="history-item-meta"><span>' + formatDate(conv.updatedAt) + '</span><span class="dot-sep">·</span><span>' + msgCount + ' 条</span></div>';
            html += '</div>';
            html += '<button class="history-item-del" onclick="event.stopPropagation();deleteConversation(\'' + conv.id + '\')" title="删除"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg></button>';
            html += '</div>';
        });
    }

    html += '<button class="history-clear-all" onclick="clearAllHistory()">清空全部历史</button>';
    historyList.innerHTML = html;
}

function highlightHistoryItem(convId) {
    document.querySelectorAll(".history-item").forEach(item => {
        item.classList.toggle("active", item.dataset.id === convId);
    });
}

// 暴露给 onclick
window.loadConversation = loadConversation;
window.deleteConversation = deleteConversation;
window.clearAllHistory = clearAllHistory;

// ---------- Markdown 渲染 ----------
function renderMarkdown(text) {
    if (!text) return "";
    let html = escapeHtml(text);

    // 代码块 ```lang\ncode```
    html = html.replace(/```(\w*)\n?([\s\S]*?)```/g, (m, lang, code) => {
        const language = lang || "text";
        const safeCode = escapeHtml(code.replace(/\n$/, ""));
        const displayLang = language === "text" ? "代码" : language;
        return '<div class="code-block">' +
            '<div class="code-block-header">' +
            '<span class="code-block-lang">' + escapeHtml(displayLang) + '</span>' +
            '<button class="code-block-copy" onclick="copyCode(this)">复制</button>' +
            '</div>' +
            '<pre><code>' + safeCode + '</code></pre>' +
            '</div>';
    });

    // 表格
    html = html.replace(/((?:^\|.*\|\s*\n)+)/gm, (m, table) => {
        const lines = table.trim().split("\n");
        if (lines.length < 2) return m;
        const header = lines[0].split("|").map(s => s.trim()).filter(s => s !== "");
        let out = '<table><thead><tr>';
        header.forEach(h => { out += '<th>' + h + '</th>'; });
        out += '</tr></thead><tbody>';
        for (let i = 2; i < lines.length; i++) {
            const cells = lines[i].split("|").map(s => s.trim()).filter(s => s !== "");
            if (cells.length === 0) continue;
            out += '<tr>';
            cells.forEach(c => { out += '<td>' + c + '</td>'; });
            out += '</tr>';
        }
        out += '</tbody></table>';
        return out;
    });

    // 标题
    html = html.replace(/^######\s+(.+)$/gm, '<h6>$1</h6>');
    html = html.replace(/^#####\s+(.+)$/gm, '<h5>$1</h5>');
    html = html.replace(/^####\s+(.+)$/gm, '<h4>$1</h4>');
    html = html.replace(/^###\s+(.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^##\s+(.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^#\s+(.+)$/gm, '<h1>$1</h1>');

    // 引用块
    html = html.replace(/^&gt;\s?(.+)$/gm, '<blockquote>$1</blockquote>');

    // 无序列表
    html = html.replace(/^(\s*)[-*+]\s+(.+)$/gm, '$1<li>$2</li>');
    html = html.replace(/(<li>[\s\S]*?<\/li>)(?!\s*<li>)/g, '<ul>$1</ul>');

    // 有序列表
    html = html.replace(/^\d+\.\s+(.+)$/gm, '<li class="ol-item">$1</li>');

    // 粗体 / 斜体
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>');

    // 行内代码
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // 链接
    html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');

    // 换行
    html = html.replace(/\n/g, '<br>');

    // 清理列表/标题/引用/表格中的多余 <br>
    html = html.replace(/<\/li><br>/g, '</li>');
    html = html.replace(/<br><li/g, '<li');
    html = html.replace(/<\/ul><br>/g, '</ul>');
    html = html.replace(/<\/h([1-6])><br>/g, '</h$1>');
    html = html.replace(/<br><h([1-6])/g, '<h$1');
    html = html.replace(/<\/blockquote><br>/g, '</blockquote>');
    html = html.replace(/<br><blockquote/g, '<blockquote');
    html = html.replace(/<\/table><br>/g, '</table>');
    html = html.replace(/<br><table/g, '<table');

    return html;
}

// ---------- 复制代码 ----------
window.copyCode = function(btn) {
    const codeEl = btn.closest(".code-block").querySelector("pre code");
    const text = codeEl.textContent;
    navigator.clipboard.writeText(text).then(() => {
        const original = btn.textContent;
        btn.textContent = "已复制 ✓";
        btn.classList.add("copied");
        setTimeout(() => { btn.textContent = original; btn.classList.remove("copied"); }, 1800);
    }).catch(() => {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand("copy"); btn.textContent = "已复制 ✓"; btn.classList.add("copied"); } catch (e) {}
        document.body.removeChild(ta);
        setTimeout(() => { btn.textContent = "复制"; btn.classList.remove("copied"); }, 1800);
    });
};

// ---------- 消息渲染（仅 DOM，不记录） ----------
function renderMessage(role, content, time, image) {
    const div = document.createElement("div");
    div.className = "message " + role;
    const avatarMap = { user: "🧑", assistant: "🤖", system: "💡", error: "⚠️" };
    const nameMap = { user: "我", assistant: "AI 学习助手", system: "系统", error: "错误" };

    let bubbleHtml = "";
    if (image) {
        bubbleHtml += '<img class="msg-image" src="' + image + '" alt="用户上传的图片" onclick="window.open(\'' + image + '\')">';
    }
    if (content) {
        bubbleHtml += role === "user" ? escapeHtml(content).replace(/\n/g, "<br>") : renderMarkdown(content);
    }

    div.innerHTML =
        '<div class="msg-avatar">' + (avatarMap[role] || "💬") + '</div>' +
        '<div class="msg-body">' +
            '<div class="msg-meta">' +
                '<span class="msg-name">' + (nameMap[role] || "") + '</span>' +
                '<span class="msg-time">' + (time || nowTime()) + '</span>' +
            '</div>' +
            '<div class="msg-bubble msg-content">' + bubbleHtml + '</div>' +
        '</div>';
    chatMessages.appendChild(div);
    return div;
}

function renderCollapsible(type, title, bodyHtml) {
    const div = document.createElement("div");
    div.className = "collapsible " + type + " collapsed";
    const iconMap = { thinking: "🧠", tool: "🔧", source: "📚" };
    div.innerHTML =
        '<div class="collapsible-inner">' +
            '<div class="collapsible-header" onclick="toggleCollapsible(this.parentElement.parentElement)">' +
                '<span>' + (iconMap[type] || "▸") + '</span>' +
                '<span>' + escapeHtml(title) + '</span>' +
                '<span class="collapsible-chevron">▼</span>' +
            '</div>' +
            '<div class="collapsible-body">' + bodyHtml + '</div>' +
        '</div>';
    chatMessages.appendChild(div);
    return div;
}

function renderToolCallsBlock(toolCalls) {
    let html = "";
    toolCalls.forEach(tc => {
        html += '<div class="tool-call-item">';
        html += '<div><span class="tc-label">工具:</span> <code>' + escapeHtml(tc.toolName) + '</code></div>';
        html += '<div><span class="tc-label">参数:</span> <code>' + escapeHtml(tc.arguments) + '</code></div>';
        html += '<div><span class="tc-label">状态:</span> ' + (tc.success ? '<span class="tc-status-ok">✓ 成功</span>' : '<span class="tc-status-fail">✗ 失败</span>') + '</div>';
        html += '<div><span class="tc-label">返回:</span></div>';
        html += '<pre>' + escapeHtml(tc.result) + '</pre>';
        html += '</div>';
    });
    return html;
}

function renderSourcesBlock(sources) {
    let html = "";
    sources.forEach((src, i) => {
        const preview = src.length > 200 ? src.substring(0, 200) + "…" : src;
        html += '<div class="source-item">';
        html += '<span class="src-idx">#' + (i + 1) + '</span>';
        html += escapeHtml(preview).replace(/\n/g, "<br>");
        html += '</div>';
    });
    return html;
}

// ---------- 消息渲染 + 记录 ----------
function addMessage(role, content, image) {
    hideWelcome();
    const time = nowTime();
    renderMessage(role, content, time, image);
    currentMessages.push({ type: "message", role, content, time, image });
    scrollToBottom();
}

window.toggleCollapsible = function(el) { el.classList.toggle("collapsed"); };

function addThinkingBlock(thinking) {
    if (!thinking || !thinking.trim()) return;
    renderCollapsible("thinking", "思考过程", renderMarkdown(thinking));
    currentMessages.push({ type: "thinking", content: thinking });
    scrollToBottom();
}

function addToolCallsBlock(toolCalls) {
    if (!toolCalls || !toolCalls.length) return;
    renderCollapsible("tool", "工具调用（" + toolCalls.length + " 次）", renderToolCallsBlock(toolCalls));
    currentMessages.push({ type: "tool", toolCalls });
    scrollToBottom();
}

function addSourcesBlock(sources) {
    if (!sources || !sources.length) return;
    renderCollapsible("source", "知识来源（" + sources.length + " 条）", renderSourcesBlock(sources));
    currentMessages.push({ type: "source", sources });
    scrollToBottom();
}

// ---------- 加载指示 ----------
function showTyping() {
    const div = document.createElement("div");
    div.className = "typing-indicator";
    div.id = "typingIndicator";
    div.innerHTML =
        '<div class="msg-avatar" style="background:var(--accent-soft);border:1px solid var(--accent);">🤖</div>' +
        '<div class="typing-bubble">' +
            '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>' +
        '</div>';
    chatMessages.appendChild(div);
    scrollToBottom();
}

function hideTyping() {
    const el = $("typingIndicator");
    if (el) el.remove();
}

// ---------- 状态指示 ----------
function setStatus(state) {
    statusDot.className = "status-dot" + (state === "thinking" ? " thinking" : state === "error" ? " error" : "");
    statusText.textContent = state === "thinking" ? "思考中…" : state === "error" ? "出错" : "就绪";
}

// ---------- 滚动 ----------
function scrollToBottom() {
    requestAnimationFrame(() => { chatMessages.scrollTop = chatMessages.scrollHeight; });
}

function hideWelcome() {
    if (welcomeScreen && !welcomeScreen.classList.contains("hidden")) {
        welcomeScreen.classList.add("hidden");
    }
}

function showWelcome() {
    if (welcomeScreen) welcomeScreen.classList.remove("hidden");
}

// ---------- 发送消息 ----------
async function sendMessage(rawMessage) {
    const message = (rawMessage != null ? rawMessage : userInput.value).trim();
    const image = selectedImage;
    if ((!message && !image) || isSending) return;

    const prefix = MODES[currentMode].promptPrefix;
    const finalMessage = prefix && message ? prefix + "\n\n" + message : (message || (image ? "请仔细识别图片中的所有文字、公式或代码，然后解答图片中的问题。如果图片中有题目，请先完整抄录题目原文，再逐步解答。" : ""));

    addMessage("user", message || "", image);
    userInput.value = "";
    autoResize();
    updateCounter();
    // 清除已选图片
    clearSelectedImage();
    isSending = true;
    sendBtn.disabled = true;
    setStatus("thinking");
    showTyping();

    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: finalMessage, sessionId: sessionId, image: image })
        });

        hideTyping();

        if (!response.ok) {
            const err = await response.text();
            addMessage("error", "请求失败：" + err);
            setStatus("error");
        } else {
            const data = await response.json();
            if (data.thinking) addThinkingBlock(data.thinking);
            if (data.toolCalls && data.toolCalls.length) addToolCallsBlock(data.toolCalls);
            if (data.sources && data.sources.length) addSourcesBlock(data.sources);
            addMessage("assistant", data.answer || JSON.stringify(data));
            setStatus("ok");
        }
    } catch (err) {
        hideTyping();
        addMessage("error", "网络错误：" + err.message + "。请确保后端服务已启动。");
        setStatus("error");
    }

    // 保存对话
    saveCurrentConversation();

    isSending = false;
    sendBtn.disabled = false;
    userInput.focus();
}

// ---------- 清除会话 ----------
async function clearSession() {
    try {
        await fetch("/api/chat/clear", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId: sessionId })
        });
    } catch (e) { /* 忽略 */ }

    // 删除当前对话的历史记录
    if (currentMessages.length > 0) {
        let history = getHistory();
        history = history.filter(c => c.id !== sessionId);
        saveHistory(history);
    }

    startNewChat();
    renderHistoryList();
}

// ---------- 新建对话 ----------
function newChat() {
    // 保存当前对话
    if (currentMessages.length > 0) saveCurrentConversation();
    startNewChat();
}

function startNewChat() {
    sessionId = "session-" + Date.now();
    currentMessages = [];
    const msgs = chatMessages.querySelectorAll(".message, .collapsible, .typing-indicator");
    msgs.forEach(m => m.remove());
    showWelcome();
    setStatus("ok");
    highlightHistoryItem("");
    userInput.focus();
}

// ---------- 导出对话 ----------
function exportConversation() {
    if (currentMessages.length === 0) {
        alert("当前没有对话内容可导出。");
        return;
    }
    let text = "AI 学习助手 - 对话记录\n";
    text += "导出时间：" + new Date().toLocaleString("zh-CN") + "\n";
    text += "=".repeat(50) + "\n\n";

    currentMessages.forEach(entry => {
        if (entry.type === "message") {
            const nameMap = { user: "我", assistant: "AI 学习助手", system: "系统", error: "错误" };
            text += "【" + (nameMap[entry.role] || entry.role) + "】 " + (entry.time || "") + "\n" + entry.content + "\n\n" + "-".repeat(40) + "\n\n";
        }
    });

    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "AI学习助手-对话记录-" + Date.now() + ".txt";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// ---------- 模式切换 ----------
function switchMode(mode) {
    currentMode = mode;
    document.querySelectorAll(".mode-item").forEach(item => {
        item.classList.toggle("active", item.dataset.mode === mode);
    });
    topbarMode.textContent = MODES[mode].label;
    hintMode.textContent = MODES[mode].hint;
    const placeholders = {
        qa: "输入你的问题，开始学习之旅…",
        learn: "输入想学习的知识点，如「动态规划」「Transformer 原理」…",
        code: "粘贴要分析的代码片段（支持 Java/Python/JS/Go/C++）…",
        practice: "输入想练习的主题，如「二叉树遍历」「SQL 优化」…"
    };
    userInput.placeholder = placeholders[mode];
}

// ---------- 主题切换 ----------
function toggleTheme() {
    const body = document.body;
    const current = body.dataset.theme;
    const next = current === "dark" ? "light" : "dark";
    body.dataset.theme = next;
    $("themeIcon").textContent = next === "dark" ? "☀️" : "🌙";
    $("themeLabel").textContent = next === "dark" ? "浅色" : "深色";
}

// ---------- 侧边栏切换 ----------
function toggleSidebar() {
    const sidebar = $("sidebar");
    const collapsed = sidebar.classList.toggle("collapsed");
    // 遮罩层随侧边栏展开/收起
    if (sidebarOverlay) {
        sidebarOverlay.classList.toggle("active", !collapsed && isMobile());
    }
}

// 判断是否为移动端
function isMobile() {
    return window.innerWidth <= 860;
}

// 移动端收起侧边栏
function closeSidebarOnMobile() {
    if (!isMobile()) return;
    const sidebar = $("sidebar");
    if (!sidebar.classList.contains("collapsed")) {
        sidebar.classList.add("collapsed");
        if (sidebarOverlay) sidebarOverlay.classList.remove("active");
    }
}

// 移动端展开侧边栏
function openSidebarOnMobile() {
    if (!isMobile()) return;
    const sidebar = $("sidebar");
    sidebar.classList.remove("collapsed");
    if (sidebarOverlay) sidebarOverlay.classList.add("active");
}

// ---------- 输入框自适应 ----------
function autoResize() {
    userInput.style.height = "auto";
    userInput.style.height = Math.min(userInput.scrollHeight, 160) + "px";
}

function updateCounter() {
    charCounter.textContent = userInput.value.length;
}

// ---------- 图片上传 ----------
function handleImageSelect(file) {
    if (!file || !file.type.startsWith("image/")) {
        alert("请选择图片文件。");
        return;
    }
    if (file.size > 10 * 1024 * 1024) {
        alert("图片大小不能超过 10MB。");
        return;
    }

    const reader = new FileReader();
    reader.onload = function(e) {
        selectedImage = e.target.result;
        previewImg.src = selectedImage;
        imagePreview.style.display = "inline-block";
    };
    reader.readAsDataURL(file);
}

function clearSelectedImage() {
    selectedImage = null;
    imageInput.value = "";
    imagePreview.style.display = "none";
    previewImg.src = "";
}

// ---------- 事件绑定 ----------
sendBtn.addEventListener("click", () => sendMessage());
clearBtn.addEventListener("click", clearSession);

userInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

userInput.addEventListener("input", () => { autoResize(); updateCounter(); });

// 图片上传
uploadBtn.addEventListener("click", () => imageInput.click());
imageInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) handleImageSelect(e.target.files[0]);
});
removeImageBtn.addEventListener("click", clearSelectedImage);

// 粘贴图片
userInput.addEventListener("paste", (e) => {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
        if (item.type.startsWith("image/")) {
            const file = item.getAsFile();
            if (file) handleImageSelect(file);
            break;
        }
    }
});

document.querySelectorAll(".quick-card").forEach(card => {
    card.addEventListener("click", () => sendMessage(card.dataset.question));
});

document.querySelectorAll(".topic-item").forEach(item => {
    item.addEventListener("click", () => { closeSidebarOnMobile(); sendMessage(item.dataset.question); });
});

document.querySelectorAll(".mode-item").forEach(item => {
    item.addEventListener("click", () => { switchMode(item.dataset.mode); closeSidebarOnMobile(); });
});

$("sidebarToggle").addEventListener("click", toggleSidebar);
$("menuBtn").addEventListener("click", toggleSidebar);
$("newChatBtn").addEventListener("click", () => { closeSidebarOnMobile(); newChat(); });
$("exportBtn").addEventListener("click", exportConversation);
$("themeBtn").addEventListener("click", toggleTheme);

// 遮罩层点击关闭侧边栏
if (sidebarOverlay) {
    sidebarOverlay.addEventListener("click", closeSidebarOnMobile);
}

// 窗口大小变化时同步状态
window.addEventListener("resize", () => {
    const sidebar = $("sidebar");
    if (!isMobile()) {
        // 切换到桌面端：移除收起状态和遮罩
        sidebar.classList.remove("collapsed");
        if (sidebarOverlay) sidebarOverlay.classList.remove("active");
    } else {
        // 切换到移动端：自动收起
        if (!sidebar.classList.contains("collapsed")) {
            sidebar.classList.add("collapsed");
        }
        if (sidebarOverlay) sidebarOverlay.classList.remove("active");
    }
});

// 页面卸载前保存
window.addEventListener("beforeunload", () => {
    if (currentMessages.length > 0) saveCurrentConversation();
});

// 初始化
switchMode("qa");
autoResize();
renderHistoryList();

// 移动端默认收起侧边栏，避免遮住主界面
if (isMobile()) {
    $("sidebar").classList.add("collapsed");
}
