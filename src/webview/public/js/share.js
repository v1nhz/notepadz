// Trang chỉ xem: /share/<slug>; /h/<slug>: chạy nội dung như HTML
const htmlMode = location.pathname.startsWith('/h/');
const slug = decodeURIComponent(location.pathname.replace(/^\/(share|h)\//, ''));
const shareView = document.getElementById('shareView');
const shareCode = document.getElementById('shareCode');
const markdownPreview = document.getElementById('markdown-preview');
const statusEl = document.getElementById('shareStatus');
const unlockForm = document.getElementById('unlockForm');

const HLJS_DARK = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0/styles/github-dark.min.css';

let item = null;
let mode = 'code';
let fontSize = 16;
let lineNumbers = localStorage.getItem('shareLineNumbers') !== 'off';

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Tách HTML đã highlight thành từng dòng, đóng/mở lại <span> bị cắt ngang dòng
function splitLines(html) {
    const lines = [];
    const open = [];
    let line = '';
    for (const [, openTag, closeTag, newline, text] of html.matchAll(/(<span[^>]*>)|(<\/span>)|(\n)|([^<\n]+)/g)) {
        if (openTag) {
            open.push(openTag);
            line += openTag;
        } else if (closeTag) {
            open.pop();
            line += closeTag;
        } else if (newline) {
            lines.push(line + '</span>'.repeat(open.length));
            line = open.join('');
        } else {
            line += text;
        }
    }
    lines.push(line + '</span>'.repeat(open.length));
    return lines;
}

function toggleLineNumbers() {
    lineNumbers = !lineNumbers;
    localStorage.setItem('shareLineNumbers', lineNumbers ? 'on' : 'off');
    applyLineNumbers();
}

function applyLineNumbers() {
    shareView.classList.toggle('numbered', lineNumbers);
    document.getElementById('btnLineNumbers').classList.toggle('active', lineNumbers);
}

function showStatus(text, link) {
    statusEl.textContent = text;
    if (link) {
        const a = document.createElement('a');
        a.href = link.href;
        a.textContent = link.text;
        statusEl.append(document.createElement('br'), a);
    }
    statusEl.hidden = false;
}

// Sandbox không có allow-same-origin → origin riêng: script của note không đọc được
// localStorage (token đăng nhập), DOM trang cha hay gọi API bằng quyền người xem
function renderHtml() {
    const frame = document.createElement('iframe');
    frame.className = 'html-frame';
    frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-modals');
    frame.title = document.title;
    frame.srcdoc = item.content;
    document.body.className = 'html-page';
    document.body.replaceChildren(frame);
}

function render() {
    const title = (item.title || item.content.split('\n').find((l) => l.trim()) || 'Untitled').trim().slice(0, 60);
    document.title = title + ' - Notepad';
    addRecent(location.pathname, title);
    if (htmlMode) return renderHtml();
    statusEl.hidden = true;
    unlockForm.hidden = true;
    document.getElementById('viewControls').hidden = false;
    applyLineNumbers();
    setViewMode(mode);
}

function setViewMode(next) {
    mode = next;
    document.getElementById('btnMarkdown').classList.toggle('active', mode === 'markdown');
    document.getElementById('btnCode').classList.toggle('active', mode === 'code');
    if (!item) return;
    shareView.hidden = mode !== 'code';
    markdownPreview.style.display = mode === 'markdown' ? 'block' : 'none';
    if (mode === 'markdown') {
        markdownPreview.innerHTML = DOMPurify.sanitize(marked.parse(item.content));
        return;
    }
    const isCode = item.language !== 'plaintext' && hljs.getLanguage(item.language);
    shareView.classList.toggle('code-mode', !!isCode);
    const html = isCode ? hljs.highlight(item.content, { language: item.language }).value : escapeHtml(item.content);
    // Mỗi dòng là 1 span inline nối bằng "\n" thật → copy giữ nguyên nội dung
    shareCode.innerHTML = splitLines(html).map((l) => `<span class="ln">${l}</span>`).join('\n');
}

function changeFontSize(delta) {
    fontSize = Math.min(28, Math.max(11, fontSize + delta));
    shareView.style.fontSize = markdownPreview.style.fontSize = fontSize + 'px';
}

async function load() {
    try {
        const cfg = await loadTheme();
        if (cfg) {
            fontSize = cfg.fontSize;
            changeFontSize(0);
            if (cfg.theme === 'dark') document.getElementById('hljs-theme').href = HLJS_DARK;
        }
        item = await api(`/items/s/${encodeURIComponent(slug)}`, { headers: unlockHeaders(slug) });
    } catch (e) {
        if (e.code === 'LOGIN_REQUIRED') {
            return showStatus('Ghi chú thuộc về một tài khoản, yêu cầu đăng nhập.', {
                href: '/login?next=' + encodeURIComponent(location.pathname),
                text: 'Đăng nhập',
            });
        }
        return showStatus(e.status === 404 ? 'Không tìm thấy ghi chú.' : e.message);
    }
    if (item.content !== null) return render();
    storeUnlock(item, null);
    statusEl.hidden = true;
    unlockForm.hidden = false;
    document.getElementById('unlockPassword').focus();
}

unlockForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = document.getElementById('unlockPassword').value;
    const error = document.getElementById('unlockError');
    if (!password) return (error.textContent = 'Vui lòng nhập mật khẩu');
    try {
        const r = await api(`/items/s/${encodeURIComponent(slug)}/unlock`, { method: 'POST', body: { password } });
        storeUnlock(item, r.unlockToken, r.expiresAt);
        item = r.item;
        render();
    } catch (err) {
        error.textContent = err.message;
    }
});

load();
