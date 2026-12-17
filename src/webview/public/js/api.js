// Định danh Guest + gọi API. Chỉ lưu deviceId và token trong localStorage.
const DEVICE_KEY = 'deviceId';
const TOKEN_KEY = 'token';

function uuidv4() {
    if (crypto.randomUUID) return crypto.randomUUID();
    // Fallback cho http không phải localhost (không có randomUUID)
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function getDeviceId() {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
        id = uuidv4();
        localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
}

const getToken = () => localStorage.getItem(TOKEN_KEY);
const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
const clearToken = () => localStorage.removeItem(TOKEN_KEY);

class ApiError extends Error {
    constructor(status, code, message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}

async function api(path, { method = 'GET', body, headers: extra } = {}) {
    const headers = { 'X-Device-Id': getDeviceId(), ...extra };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let res;
    try {
        res = await fetch('/api' + path, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    } catch (e) {
        throw new ApiError(0, 'NETWORK_ERROR', 'Không kết nối được máy chủ');
    }

    const json = await res.json().catch(() => null);
    if (!res.ok || !json || !json.success) {
        // Token hết hạn/không hợp lệ → quay về Guest
        if (res.status === 401 && token) clearToken();
        const err = json && json.error;
        throw new ApiError(res.status, err ? err.code : 'INTERNAL_ERROR', err ? err.message : 'Lỗi không xác định');
    }
    return json.data;
}

getDeviceId();

const UNLOCKS_KEY = 'unlocks';

function getUnlocks() {
    try {
        return JSON.parse(localStorage.getItem(UNLOCKS_KEY)) || {};
    } catch (e) {
        return {};
    }
}

// Token lưu theo slug (note của người khác chỉ truy cập được qua URL)
function unlockTokenFor(note) {
    const u = getUnlocks()[note.slug];
    return u && new Date(u.expiresAt) > new Date() ? u.token : null;
}

function unlockHeaders(slug) {
    const token = unlockTokenFor({ slug });
    return token ? { 'X-Unlock-Token': token } : undefined;
}

function storeUnlock(note, token, expiresAt) {
    const all = getUnlocks();
    for (const id in all) if (new Date(all[id].expiresAt) <= new Date()) delete all[id];
    if (token) all[note.slug] = { token, expiresAt };
    else delete all[note.slug];
    localStorage.setItem(UNLOCKS_KEY, JSON.stringify(all));
}

// Áp theme theo config (dùng cho các trang login/register/config)
async function loadTheme() {
    try {
        const cfg = await api('/config');
        document.body.classList.toggle('dark-mode', cfg.theme === 'dark');
        return cfg;
    } catch (e) {
        return null;
    }
}

// Recent: tối đa 30 item xem gần nhất, chỉ lưu localStorage, xóa khi logout
const RECENT_KEY = 'recent';
const RECENT_MAX = 30;

function getRecent() {
    try {
        return JSON.parse(localStorage.getItem(RECENT_KEY)) || [];
    } catch (e) {
        return [];
    }
}

function addRecent(url, title) {
    const list = getRecent().filter((r) => r.url !== url);
    list.unshift({ url, title, viewedAt: new Date().toISOString() });
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX)));
}

const clearRecent = () => localStorage.removeItem(RECENT_KEY);
