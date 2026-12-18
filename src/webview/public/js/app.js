const editor = document.getElementById('editor');
const lineNumbers = document.getElementById('lineNumbers');
const highlightLayer = document.getElementById('highlight-layer');
const highlightCode = document.getElementById('highlight-code');
const codeWrapper = document.getElementById('codeWrapper');
const markdownPreview = document.getElementById('markdown-preview');
const languageSelect = document.getElementById('languageSelect');

const lineCountEl = document.getElementById('lineCount');
const wordCountEl = document.getElementById('wordCount');
const charCountEl = document.getElementById('charCount');
const lastUpdatedEl = document.getElementById('lastUpdated');

const mainArea = document.getElementById('mainArea');
const noteListEl = document.getElementById('noteList');
const noteEmptyEl = document.getElementById('noteEmpty');
const searchInput = document.getElementById('searchInput');

const HLJS_LIGHT = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0/styles/github.min.css';
const HLJS_DARK = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.8.0/styles/github-dark.min.css';

let currentFontSize = 16;
let currentMode = 'editor'; // 'editor' or 'markdown'

let currentUser = null;
let listState = 'loading'; // loading | ready | error
let config = { theme: 'light', fontSize: 16, autoSave: true };
let configTimer = null;

// Note chưa lưu lên server có id = null (tạo khi người dùng bắt đầu gõ)
let notes = [];
let current = null;
let pendingNote = null;
let saveTimer = null;
let saving = null;

// URL ngẫu nhiên 7 ký tự cho note nháp (server báo trùng → lưu với URL khác)
function randomSlug() {
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    return Array.from(crypto.getRandomValues(new Uint32Array(7)), (n) => chars[n % chars.length]).join('');
}

function makeNote(content = '', language = 'plaintext') {
    const now = new Date().toISOString();
    return { id: null, slug: randomSlug(), owned: true, locked: false, isPublic: config.defaultPublic !== false, title: null, content, language, createdAt: now, updatedAt: now };
}

// Note có mật khẩu nhưng chưa mở khóa trên thiết bị này (server không trả content)
const sealed = (note) => !!note && note.locked && note.content === null;

function noteTitle(note) {
    if (note.title) return note.title;
    if (note.content === null) return 'Locked note';
    const firstLine = note.content.split('\n').find((l) => l.trim());
    return firstLine ? firstLine.trim().slice(0, 60) : 'Untitled';
}

function formatTime(iso) {
    const d = new Date(iso);
    return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ' + d.toLocaleDateString('en-GB');
}

function setStatus(text) {
    lastUpdatedEl.textContent = text;
}

// Khởi tạo dữ liệu
async function init() {
    // Sidebar: nhớ trạng thái trong localStorage; browser mới / mobile mặc định đóng
    if (window.innerWidth > 768 && localStorage.getItem(SIDEBAR_KEY) === 'open') {
        mainArea.classList.remove('sidebar-hidden');
    }
    applyConfig();
    setStatus('Loading...');

    try {
        // Token sai/hết hạn → api() xóa token → tiếp tục ở chế độ Guest
        if (getToken()) currentUser = await api('/auth/me').catch(() => null);
        renderUserArea();
        renderNoteList();
        const [cfg, list] = await Promise.all([api('/config'), api('/items')]);
        config = cfg;
        applyConfig();
        notes = list;
        listState = 'ready';
    } catch (e) {
        listState = 'error';
        renderNoteList();
        setStatus('Failed to load data');
        showToast('Failed to load data: ' + e.message);
        return;
    }

    const hashData = window.location.hash.substring(1);
    if (hashData) {
        history.replaceState(null, '', window.location.pathname);
        try {
            const shared = makeNote(decodeURIComponent(escape(atob(hashData))));
            notes.push(shared);
            await selectNote(shared);
            markDirty(shared);
            saveNow();
            return;
        } catch (e) {}
    }

    // "/" → luôn mở note mới với URL riêng
    const slug = decodeURIComponent(window.location.pathname.slice(1));
    if (!slug) return openDraft();

    const own = notes.find((n) => n.slug === slug);
    if (own) return selectNote(own);

    // Note public của người khác mở qua URL; note private cần đăng nhập đúng chủ sở hữu
    try {
        const item = await api(`/items/s/${encodeURIComponent(slug)}`, { headers: unlockHeaders(slug) });
        const note = { ...item };
        notes.push(note);
        return selectNote(note);
    } catch (e) {
        if (e.status === 404) return openDraft(slug);
        await openDraft();
        if (e.code === 'LOGIN_REQUIRED') return promptLogin(slug);
        showToast(e.message);
    }
}

// URL chưa có note → note nháp giữ URL đó (chỉ tạo trên server khi bắt đầu gõ)
function openDraft(slug) {
    const note = makeNote();
    if (slug) note.slug = slug;
    notes.push(note);
    return selectNote(note);
}

function promptLogin(slug) {
    openModal({
        title: 'Login required',
        message: `Note /${slug} belongs to an account. Log in to view and edit it.`,
        submitLabel: 'Log in',
        onSubmit: () => {
            location.href = '/login?next=' + encodeURIComponent('/' + slug);
        },
    });
}

// Đồng bộ thanh địa chỉ với URL rút gọn của note đang mở
function syncUrl() {
    const path = current && current.slug ? '/' + current.slug : '/';
    if (window.location.pathname !== path) history.replaceState(null, '', path);
}

function noteUrl(note) {
    return `${window.location.origin}/${note.slug}`;
}

function sortedNotes() {
    return [...notes].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function renderNoteList() {
    const q = searchInput.value.trim().toLowerCase();
    const visible = sortedNotes().filter(
        (n) => !q || noteTitle(n).toLowerCase().includes(q) || (n.content || '').toLowerCase().includes(q),
    );

    noteListEl.replaceChildren(
        ...visible.map((n) => {
            const li = document.createElement('li');
            li.className = 'note-item' + (n === current ? ' active' : '');
            li.onclick = () => selectNote(n);

            const title = document.createElement('div');
            title.className = 'note-title';
            title.textContent = noteTitle(n);

            const meta = document.createElement('div');
            meta.className = 'note-meta';
            meta.textContent = n.id === null ? 'Not saved' : formatTime(n.updatedAt);
            if (n.locked) meta.insertAdjacentHTML('afterbegin', '<i class="fas fa-lock"></i>');
            if (!n.owned) meta.insertAdjacentHTML('afterbegin', '<i class="fas fa-share-alt" title="Note opened via URL"></i>');

            const del = document.createElement('button');
            del.className = 'tool-btn note-delete';
            del.title = 'Delete note';
            del.innerHTML = '<i class="fas fa-trash"></i>';
            del.onclick = (e) => {
                e.stopPropagation();
                deleteNote(n);
            };

            li.append(title, meta);
            if (n.owned) li.append(del);
            else if (currentUser) {
                // Note của người khác: Clone thành note của mình (cùng vị trí nút Xóa)
                const clone = document.createElement('button');
                clone.className = 'tool-btn note-delete';
                clone.title = 'Clone as your own note';
                clone.innerHTML = '<i class="fas fa-clone"></i>';
                clone.onclick = (e) => {
                    e.stopPropagation();
                    cloneNote(n);
                };
                li.append(clone);
            }
            return li;
        }),
    );
    noteEmptyEl.textContent =
        listState === 'loading' ? 'Loading...'
        : listState === 'error' ? 'Failed to load data. Please reload the page.'
        : q ? 'No notes found'
        : 'No notes';
    noteEmptyEl.style.display = visible.length ? 'none' : 'block';
}

function renderUserArea() {
    const area = document.getElementById('userArea');
    document.getElementById('configBtn').hidden = !currentUser;
    document.getElementById('visibilityBtn').hidden = !currentUser;
    if (currentUser) {
        const name = document.createElement('span');
        name.className = 'user-name';
        name.title = currentUser.username;
        name.innerHTML = '<i class="fas fa-user"></i>';
        name.append(currentUser.username);

        const out = document.createElement('button');
        out.className = 'tool-btn';
        out.title = 'Log out';
        out.innerHTML = '<i class="fas fa-sign-out-alt"></i>';
        out.onclick = logout;
        area.replaceChildren(name, out);
    } else {
        const login = document.createElement('a');
        login.className = 'outline-btn';
        login.href = '/login';
        login.onclick = () => {
            login.href = '/login?next=' + encodeURIComponent(window.location.pathname);
        };
        login.textContent = 'Log in';
        area.replaceChildren(login);
    }
}

// Logout: xóa token, giữ deviceId → quay về Guest
async function logout() {
    await saveNow();
    try {
        await api('/auth/logout', { method: 'POST' });
    } catch (e) {}
    clearToken();
    clearRecent();
    // Về "/" → note mới (không mở lại note của tài khoản vừa đăng xuất)
    location.replace('/');
}

async function selectNote(note) {
    if (note !== current) await saveNow();
    current = note;
    renderCurrent();
    renderNoteList();
    if (window.innerWidth <= 768) mainArea.classList.add('sidebar-hidden');
    if (sealed(note)) await openSealed(note);
}

const EDITOR_PLACEHOLDER = editor.placeholder;

function renderCurrent() {
    const note = current;
    const isSealed = sealed(note);
    editor.value = note.content ?? '';
    editor.readOnly = isSealed;
    editor.placeholder = isSealed ? 'This note is locked. Click the 🔒 icon to enter the password.' : EDITOR_PLACEHOLDER;
    languageSelect.value = note.language || 'plaintext';
    document.title = noteTitle(note) + ' - Notepad';
    syncUrl();
    applyLanguageMode();
    updateEditorState();
    updateLockBtn();
    updateVisibilityBtn();
    setStatus(note.id === null ? 'Not saved' : formatTime(note.updatedAt));
    if (currentMode === 'markdown') setViewMode('markdown');
    trackRecent(note);
}

function trackRecent(note) {
    if (note.id === null) return;
    const url = '/' + note.slug;
    // Note đang khóa: giữ tiêu đề đã lưu thay vì "Ghi chú đã khóa"
    const prev = sealed(note) && getRecent().find((r) => r.url === url);
    addRecent(url, prev ? prev.title : noteTitle(note));
}

// ---- Public/Private: public → ai có URL cũng xem/sửa được ----
function updateVisibilityBtn() {
    const btn = document.getElementById('visibilityBtn');
    const isPublic = !current || current.isPublic;
    btn.innerHTML = isPublic ? '<i class="fas fa-globe-asia"></i>' : '<i class="fas fa-user-lock"></i>';
    btn.classList.toggle('active', !isPublic);
    btn.title = isPublic ? 'Public: anyone with the URL can view/edit' : 'Private: only the owner can view/edit';
}

async function toggleVisibility() {
    const note = current;
    if (!note) return;
    if (!note.owned) return showToast('Only the owner can change public/private');
    if (sealed(note)) return promptUnlock(note);
    // Note nháp: lưu trước để có item trên server
    if (note.id === null) markDirty(note);
    await saveNow();
    if (note.id === null) return;
    try {
        const item = await noteApi(note, '', { method: 'PUT', body: { isPublic: !note.isPublic } });
        note.isPublic = item.isPublic;
        if (note === current) updateVisibilityBtn();
        showToast(item.isPublic ? 'Switched to Public' : 'Switched to Private');
    } catch (e) {
        showToast('Failed to change visibility: ' + e.message);
    }
}

// ---- Khóa bằng mật khẩu: unlock token lưu localStorage, hiệu lực 1 ngày (server kiểm tra) ----
function noteApi(note, path = '', options = {}) {
    const base = note.owned ? `/items/${note.id}` : `/items/s/${encodeURIComponent(note.slug)}`;
    return api(base + path, { ...options, headers: note.locked ? unlockHeaders(note.slug) : undefined });
}

function applyItem(note, item) {
    note.locked = item.locked;
    note.updatedAt = item.updatedAt;
    // Giữ nội dung đang sửa dở nếu chưa lưu
    if (pendingNote !== note) note.content = item.content;
    if (note === current) renderCurrent();
    renderNoteList();
}

function updateLockBtn() {
    const btn = document.getElementById('lockBtn');
    const locked = !!(current && current.locked);
    btn.innerHTML = locked ? '<i class="fas fa-lock"></i>' : '<i class="fas fa-unlock"></i>';
    btn.classList.toggle('active', locked);
    btn.title = locked ? 'Note is password-locked' : 'Set a password for this note';
}

async function openSealed(note) {
    if (unlockTokenFor(note)) {
        try {
            const item = await noteApi(note);
            if (item.content !== null) return applyItem(note, item);
        } catch (e) {
            return showToast('Failed to load note: ' + e.message);
        }
        storeUnlock(note, null);
    }
    if (note === current) promptUnlock(note);
}

function promptUnlock(note) {
    openModal({
        title: 'Locked note',
        label: 'Enter the password to open',
        type: 'password',
        submitLabel: 'Unlock',
        hint: 'This device stays unlocked for 1 day.',
        maxLength: 72,
        onSubmit: async (password) => {
            if (!password) return 'Please enter the password';
            try {
                const r = await noteApi(note, '/unlock', { method: 'POST', body: { password } });
                storeUnlock(note, r.unlockToken, r.expiresAt);
                applyItem(note, r.item);
                showToast('Unlocked');
            } catch (e) {
                return e.message;
            }
        },
    });
}

function checkNewPassword(password, confirm) {
    if (password.length < 4) return 'Password must be at least 4 characters';
    if (new TextEncoder().encode(password).length > 72) return 'Password must be at most 72 bytes';
    if (password !== confirm) return 'Passwords do not match';
}

async function lockNote() {
    if (!current) return;
    const note = current;
    if (sealed(note)) return promptUnlock(note);
    if (!note.owned) return showToast('Only the owner can set a password');
    if (note.id === null) markDirty(note);
    await saveNow();
    if (note.id === null) return;

    const wasLocked = note.locked;
    const setPassword = async (password, confirm) => {
        const error = checkNewPassword(password, confirm);
        if (error) return error;
        try {
            await saveNow();
            const r = await noteApi(note, '/lock', { method: 'PUT', body: { password } });
            storeUnlock(note, r.unlockToken, r.expiresAt);
            applyItem(note, r.item);
            showToast(wasLocked ? 'Password changed' : 'Note locked');
        } catch (e) {
            return e.message;
        }
    };

    if (!note.locked) {
        return openModal({
            title: 'Lock note',
            label: 'Password',
            label2: 'Confirm password',
            type: 'password',
            submitLabel: 'Lock',
            hint: 'The password is required to open this note; once entered, the device stays unlocked for 1 day.',
            maxLength: 72,
            onSubmit: setPassword,
        });
    }

    openModal({
        title: 'Note is locked',
        label: 'New password',
        label2: 'Confirm new password',
        type: 'password',
        submitLabel: 'Change password',
        maxLength: 72,
        onSubmit: setPassword,
        extras: [
            {
                label: 'Remove lock',
                onClick: async () => {
                    try {
                        await saveNow();
                        const item = await noteApi(note, '/lock', { method: 'DELETE' });
                        storeUnlock(note, null);
                        applyItem(note, item);
                        showToast('Lock removed');
                    } catch (e) {
                        return e.message;
                    }
                },
            },
            {
                label: 'Re-lock now',
                onClick: async () => {
                    await saveNow();
                    if (pendingNote === note) return 'Content not saved yet, try again later';
                    storeUnlock(note, null);
                    note.content = null;
                    if (note === current) renderCurrent();
                    renderNoteList();
                    showToast('Re-locked');
                },
            },
        ],
    });
}

// ---- Lưu note: debounce, chỉ 1 request tại một thời điểm ----
function markDirty(note) {
    note.updatedAt = new Date().toISOString();
    pendingNote = note;
    setStatus('Not saved');
    renderNoteList();
    clearTimeout(saveTimer);
    if (config.autoSave) saveTimer = setTimeout(saveNow, 800);
}

async function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    while (saving) await saving;

    const note = pendingNote;
    if (!note) return;
    pendingNote = null;
    if (note === current) setStatus('Saving...');

    const body = { title: note.title, content: note.content, language: note.language };
    if (note.id === null && note.slug) body.slug = note.slug;
    if (sealed(note)) return;
    saving = (async () => {
        try {
            const saved = note.id === null
                ? await api('/items', { method: 'POST', body })
                : await noteApi(note, '', { method: 'PUT', body });
            note.id = saved.id;
            note.slug = saved.slug;
            note.isPublic = saved.isPublic;
            if (note === current) {
                syncUrl();
                updateVisibilityBtn();
            }
            note.createdAt = saved.createdAt;
            note.updatedAt = saved.updatedAt;
            if (note === current && pendingNote !== note) setStatus(formatTime(saved.updatedAt));
            renderNoteList();
        } catch (e) {
            if (!pendingNote) pendingNote = note;
            // URL đã thuộc người khác → bỏ URL, server tạo URL ngẫu nhiên ở lần lưu sau
            if (body.slug && (e.status === 409 || e.status === 400)) {
                note.slug = null;
                showToast(`URL /${body.slug} is unavailable, a new URL was created`);
                return;
            }
            if (note === current) setStatus('Save failed');
            showToast('Save failed: ' + e.message);
            // Unlock token hết hạn → nhập lại mật khẩu (giữ nội dung đang sửa)
            if (e.code === 'LOCKED') {
                storeUnlock(note, null);
                if (note === current) promptUnlock(note);
            }
        } finally {
            saving = null;
        }
    })();
    await saving;
    if (pendingNote === note && note.id === null && !note.slug && !saveTimer) await saveNow();
}

window.addEventListener('beforeunload', (e) => {
    if (pendingNote || saving) {
        e.preventDefault();
        e.returnValue = '';
    }
});

// ---- Config ----
function applyConfig() {
    const isDark = config.theme === 'dark';
    document.body.classList.toggle('dark-mode', isDark);
    document.getElementById('hljs-theme').href = isDark ? HLJS_DARK : HLJS_LIGHT;
    currentFontSize = config.fontSize;
    editor.style.fontSize = currentFontSize + 'px';
    highlightLayer.style.fontSize = currentFontSize + 'px';
    lineNumbers.style.fontSize = currentFontSize + 'px';
}

function saveConfig(patch, delay = 0) {
    Object.assign(config, patch);
    applyConfig();
    clearTimeout(configTimer);
    configTimer = setTimeout(() => {
        api('/config', { method: 'PUT', body: config }).catch((e) => showToast('Failed to save settings: ' + e.message));
    }, delay);
}

// Cập nhật số dòng, thống kê và highlight code
function updateEditorState() {
    const text = editor.value;

    // 1. Tính số dòng (Lines)
    const lines = text.split('\n');
    const totalLines = lines.length;
    lineCountEl.textContent = totalLines;

    // Render cột số dòng bên trái
    let lineNumbersHTML = '';
    for (let i = 1; i <= totalLines; i++) {
        lineNumbersHTML += i + '<br>';
    }
    lineNumbers.innerHTML = lineNumbersHTML;

    // 2. Tính số từ (Words) & số ký tự (Chars)
    const trimmed = text.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    wordCountEl.textContent = words;
    charCountEl.textContent = text.length;

    // 3. Tô màu cú pháp nếu chọn ngôn ngữ code
    const lang = languageSelect.value;
    if (lang !== 'plaintext') {
        // Thêm ký tự khoảng trắng cuối nếu dòng cuối trống để giữ chiều cao đồng bộ
        const displayCode = text.endsWith('\n') ? text + ' ' : text;
        highlightCode.textContent = displayCode;
        highlightCode.className = `language-${lang}`;
        delete highlightCode.dataset.highlighted;
        hljs.highlightElement(highlightCode);
    } else {
        highlightCode.textContent = '';
    }
}

function onEditorChange() {
    updateEditorState();
    if (!current) return;
    current.content = editor.value;
    markDirty(current);
}

// Đồng bộ thanh cuộn giữa textarea, highlight layer và số dòng
editor.addEventListener('scroll', () => {
    lineNumbers.scrollTop = editor.scrollTop;
    highlightLayer.scrollTop = editor.scrollTop;
    highlightLayer.scrollLeft = editor.scrollLeft;
});

editor.addEventListener('input', onEditorChange);

// Hỗ trợ phím Tab khi gõ code
editor.addEventListener('keydown', function(e) {
    if (e.key === 'Tab') {
        e.preventDefault();
        if (this.readOnly) return;
        const start = this.selectionStart;
        const end = this.selectionEnd;
        this.value = this.value.substring(0, start) + "    " + this.value.substring(end);
        this.selectionStart = this.selectionEnd = start + 4;
        onEditorChange();
    }
});

// Ctrl/Cmd + S: lưu ngay (dùng khi tắt auto-save)
document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveNow();
    }
});

// Thay đổi ngôn ngữ từ dropdown
languageSelect.addEventListener('change', () => {
    applyLanguageMode();
    updateEditorState();
    if (sealed(current)) {
        languageSelect.value = current.language;
        return;
    }
    if (current) {
        current.language = languageSelect.value;
        markDirty(current);
    }
    if (currentMode === 'markdown') {
        setViewMode('editor');
    }
});

searchInput.addEventListener('input', renderNoteList);

function applyLanguageMode() {
    const lang = languageSelect.value;
    if (lang === 'plaintext') {
        codeWrapper.classList.remove('code-mode');
        highlightLayer.style.display = 'none';
    } else {
        codeWrapper.classList.add('code-mode');
        highlightLayer.style.display = 'block';
    }
}

// Các chức năng thanh công cụ
async function createNewNote() {
    if (current && current.id === null && current.content === '') {
        editor.focus();
        return;
    }
    const note = makeNote();
    notes.push(note);
    searchInput.value = '';
    await selectNote(note);
    if (currentMode === 'markdown') setViewMode('editor');
    editor.focus();
}

async function deleteNote(note) {
    if (sealed(note)) {
        showToast('Unlock the note before deleting');
        if (note === current) promptUnlock(note);
        return;
    }
    const preview = document.createElement('div');
    preview.className = 'delete-preview';
    const name = document.createElement('span');
    name.textContent = noteTitle(note);
    preview.innerHTML = '<i class="fas fa-file-alt"></i>';
    preview.append(name);
    const warn = document.createElement('div');
    warn.className = 'delete-warning';
    warn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> This note will be permanently deleted and cannot be recovered.';
    const message = document.createDocumentFragment();
    message.append(preview, warn);
    openModal({
        title: 'Delete note?',
        message,
        submitLabel: 'Delete',
        danger: true,
        onSubmit: () => removeNote(note),
    });
}

async function removeNote(note) {
    if (pendingNote === note) {
        pendingNote = null;
        clearTimeout(saveTimer);
    }
    while (saving) await saving;

    if (note.id !== null) {
        try {
            await noteApi(note, '', { method: 'DELETE' });
        } catch (e) {
            if (e.status !== 404) return 'Delete failed: ' + e.message;
        }
    }

    notes = notes.filter((n) => n !== note);
    if (notes.length === 0) notes.push(makeNote());
    if (note === current) await selectNote(sortedNotes()[0]);
    else renderNoteList();
    showToast('Note deleted');
}

// Clone note của người khác thành note mới của mình, mở luôn note mới
async function cloneNote(note) {
    if (sealed(note)) {
        showToast('Unlock the note before cloning');
        if (note === current) promptUnlock(note);
        return;
    }
    await saveNow();
    try {
        const item = await api('/items', {
            method: 'POST',
            body: { title: note.title, content: note.content, language: note.language },
        });
        const copy = { ...item };
        notes.push(copy);
        await selectNote(copy);
        showToast('Note cloned');
    } catch (e) {
        showToast('Clone failed: ' + e.message);
    }
}

function clearFormatting() {
    if (editor.readOnly) return;
    editor.value = '';
    onEditorChange();
}

const SIDEBAR_KEY = 'sidebar';

function toggleSidebar() {
    const hidden = mainArea.classList.toggle('sidebar-hidden');
    localStorage.setItem(SIDEBAR_KEY, hidden ? 'closed' : 'open');
}

// ---- Popup sửa tiêu đề / URL ----
const modal = document.getElementById('modal');
const modalForm = document.getElementById('modalForm');
const modalInput = document.getElementById('modalInput');
const modalError = document.getElementById('modalError');
const modalSubmit = document.getElementById('modalSubmit');
const modalInput2 = document.getElementById('modalInput2');
const modalField2 = document.getElementById('modalField2');
const modalExtras = document.getElementById('modalExtras');
let modalOptions = null;

function openModal(options) {
    modalOptions = options;
    document.getElementById('modalTitle').textContent = options.title;
    document.getElementById('modalLabel').textContent = options.label;
    document.getElementById('modalPrefix').textContent = options.prefix || '';
    document.getElementById('modalHint').textContent = options.hint || '';
    const message = document.getElementById('modalMessage');
    if (options.message instanceof Node) message.replaceChildren(options.message);
    else message.textContent = options.message || '';
    message.hidden = !options.message;
    modalSubmit.classList.toggle('danger-btn', !!options.danger);
    document.getElementById('modalField').hidden = !options.label;
    modalInput.type = options.type || 'text';
    modalInput.autocomplete = options.type === 'password' ? (options.label2 ? 'new-password' : 'current-password') : 'off';
    modalInput.value = options.value || '';
    modalInput.maxLength = options.maxLength;
    modalField2.hidden = !options.label2;
    document.getElementById('modalLabel2').textContent = options.label2 || '';
    document.getElementById('modalPrefix2').textContent = options.prefix2 || '';
    modalInput2.type = options.type2 || 'password';
    modalInput2.autocomplete = modalInput2.type === 'password' ? 'new-password' : 'off';
    modalInput2.value = options.value2 || '';
    modalInput2.maxLength = options.maxLength2 || options.maxLength;
    modalSubmit.textContent = options.submitLabel || 'Save';
    modalError.textContent = '';
    modalExtras.replaceChildren(
        ...(options.extras || []).map((extra) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'action-link-btn';
            btn.textContent = extra.label;
            btn.onclick = () => runModalAction(() => extra.onClick(), extra.keepOpen);
            return btn;
        }),
    );
    modal.hidden = false;
    if (options.label) {
        modalInput.focus();
        modalInput.select();
    } else {
        modalSubmit.focus();
    }
}

function closeModal() {
    modal.hidden = true;
    modalOptions = null;
}

// onSubmit trả về chuỗi lỗi để giữ popup mở
async function runModalAction(action, keepOpen) {
    if (!modalOptions || modalSubmit.disabled) return;
    const options = modalOptions;
    modalSubmit.disabled = true;
    try {
        const error = await action();
        if (modalOptions !== options) return;
        if (error) modalError.textContent = error;
        else if (!keepOpen) closeModal();
    } finally {
        modalSubmit.disabled = false;
    }
}

modalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    runModalAction(() => modalOptions.onSubmit(modalInput.value, modalInput2.value));
});
document.getElementById('modalCancel').onclick = closeModal;
modal.addEventListener('mousedown', (e) => {
    if (e.target === modal) closeModal();
});
modal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
});

const recentModal = document.getElementById('recentModal');
const recentSearch = document.getElementById('recentSearch');
const recentList = document.getElementById('recentList');

function openRecent() {
    recentSearch.value = '';
    renderRecent();
    recentModal.hidden = false;
    recentSearch.focus();
}

function renderRecent() {
    const q = recentSearch.value.trim().toLowerCase();
    const items = getRecent().filter((r) => r.title.toLowerCase().includes(q));
    if (!items.length) {
        const empty = document.createElement('li');
        empty.className = 'recent-empty';
        empty.textContent = q ? 'No results' : 'No items yet';
        recentList.replaceChildren(empty);
        return;
    }
    recentList.replaceChildren(
        ...items.map((r) => {
            const li = document.createElement('li');
            li.className = 'note-item';
            const title = document.createElement('div');
            title.className = 'note-title';
            title.textContent = r.title;
            const meta = document.createElement('div');
            meta.className = 'note-meta';
            meta.textContent = formatTime(r.viewedAt);
            const url = document.createElement('div');
            url.className = 'note-meta recent-url';
            url.textContent = location.host + r.url;
            li.append(title, url, meta);
            li.onclick = () => {
                recentModal.hidden = true;
                const note = notes.find((n) => '/' + n.slug === r.url);
                if (note) selectNote(note);
                else location.href = r.url;
            };
            return li;
        }),
    );
}

recentSearch.addEventListener('input', renderRecent);
document.getElementById('recentClose').onclick = () => (recentModal.hidden = true);
recentModal.addEventListener('mousedown', (e) => {
    if (e.target === recentModal) recentModal.hidden = true;
});
recentModal.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') recentModal.hidden = true;
});

const SLUG_RE = /^[a-zA-Z0-9_-]{3,64}$/;

// Popup đổi tiêu đề + URL (URL chỉ chủ sở hữu được đổi)
function renameNote() {
    if (!current) return;
    const note = current;
    if (sealed(note)) return promptUnlock(note);
    const canEditUrl = note.owned;
    openModal({
        title: canEditUrl ? 'Change title / URL' : 'Change title',
        label: 'Note title',
        value: note.title || '',
        maxLength: 200,
        label2: canEditUrl ? 'Note URL' : '',
        type2: 'text',
        prefix2: window.location.host + '/',
        value2: note.slug || '',
        maxLength2: 64,
        hint: 'Leave the title empty to use the first line of the note.' +
            (canEditUrl ? ' URL may only contain letters, numbers, "_" or "-" (3–64 characters).' : ''),
        extras: note.id === null ? [] : [
            {
                label: 'Copy URL',
                keepOpen: true,
                onClick: () => navigator.clipboard.writeText(noteUrl(note)).then(() => showToast('URL copied!')),
            },
        ],
        onSubmit: async (titleValue, slugValue) => {
            const title = titleValue.trim().slice(0, 200) || null;
            const slug = slugValue.trim();
            const slugChanged = canEditUrl && slug !== (note.slug || '');
            if (slugChanged && !SLUG_RE.test(slug)) return 'URL may only contain letters, numbers, "_" or "-" (3–64 characters)';
            if (!slugChanged && title === note.title) return;

            if (slugChanged && note.id !== null) {
                await saveNow();
                try {
                    const saved = await noteApi(note, '', { method: 'PUT', body: { slug, title } });
                    note.slug = saved.slug;
                    note.title = saved.title;
                    note.updatedAt = saved.updatedAt;
                } catch (e) {
                    return e.message;
                }
            } else {
                // Note nháp: URL gửi kèm khi tạo trên server
                if (slugChanged) note.slug = slug;
                note.title = title;
                markDirty(note);
            }
            if (note === current) {
                syncUrl();
                document.title = noteTitle(note) + ' - Notepad';
            }
            renderNoteList();
            showToast('Changes saved');
        },
    });
}

function toggleLineNumbers() {
    lineNumbers.classList.toggle('hidden');
}

function toggleMonospace() {
    codeWrapper.classList.toggle('code-mode');
    showToast('Font toggled');
}

function toggleDarkMode() {
    saveConfig({ theme: config.theme === 'dark' ? 'light' : 'dark' });
}

function downloadNote() {
    const extMap = {
        plaintext: 'txt', javascript: 'js', typescript: 'ts', python: 'py',
        html: 'html', css: 'css', sql: 'sql', json: 'json', java: 'java',
        cpp: 'cpp', csharp: 'cs', php: 'php', bash: 'sh'
    };
    const ext = extMap[languageSelect.value] || 'txt';
    const blob = new Blob([editor.value], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `notepad_${new Date().getTime()}.${ext}`;
    a.click();
}

function toggleFullscreen() {
    document.getElementById('notepadWrapper').classList.toggle('fullscreen');
}

function changeFontSize(delta) {
    saveConfig({ fontSize: Math.min(28, Math.max(11, currentFontSize + delta)) }, 500);
}

function setViewMode(mode) {
    currentMode = mode;
    const btnMarkdown = document.getElementById('btnMarkdown');
    const btnCode = document.getElementById('btnCode');

    if (mode === 'markdown') {
        codeWrapper.style.display = 'none';
        lineNumbers.style.display = 'none';
        markdownPreview.style.display = 'block';
        markdownPreview.innerHTML = DOMPurify.sanitize(marked.parse(editor.value));
        btnMarkdown.classList.add('active');
        btnCode.classList.remove('active');
    } else {
        codeWrapper.style.display = 'block';
        lineNumbers.style.display = '';
        markdownPreview.style.display = 'none';
        btnCode.classList.add('active');
        btnMarkdown.classList.remove('active');
    }
}

function copyShareLink(type) {
    if (type === 'view') return copyViewLink();
    return copyCurrentLink();
}

// Copy Link: URL hiện tại của note (note nháp được lưu trước để link dùng được)
async function copyCurrentLink() {
    if (!current) return;
    const note = current;
    if (note.id === null) markDirty(note);
    await saveNow();
    if (note.id === null) return;
    const url = noteUrl(note);
    navigator.clipboard.writeText(url).then(
        () => showToast('Link copied!'),
        () => showToast(url),
    );
}

// Share Link: trang chỉ xem domain/share/<slug> (note nháp được lưu trước để link dùng được)
async function copyViewLink() {
    if (!current) return;
    const note = current;
    if (note.id === null) markDirty(note);
    await saveNow();
    if (note.id === null) return;
    const url = `${window.location.origin}/share/${note.slug}`;
    navigator.clipboard.writeText(url).then(
        () => showToast('Share Link copied!'),
        () => showToast(url),
    );
}

function showToast(msg) {
    const toast = document.getElementById('toast');
    toast.textContent = msg;
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 2200);
}

// Chạy khởi tạo
init();
