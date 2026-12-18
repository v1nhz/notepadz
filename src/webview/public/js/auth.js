const form = document.getElementById('authForm');
const errorEl = document.getElementById('formError');
const submitBtn = form.querySelector('button[type="submit"]');
const mode = form.dataset.mode;
const submitLabel = submitBtn.textContent;

loadTheme();

// Đã đăng nhập → về trang chính
if (getToken()) {
    api('/auth/me').then(() => location.replace(nextPath())).catch(() => {});
}

const ERROR_MESSAGES = {
    CONFLICT: 'Username already exists',
    UNAUTHORIZED: 'Incorrect username or password',
    NETWORK_ERROR: 'Cannot connect to the server',
};

function showError(msg) {
    errorEl.textContent = msg;
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showError('');

    const fd = new FormData(form);
    const username = String(fd.get('username') || '').trim();
    const password = String(fd.get('password') || '');
    const body = { username, password };

    if (!username || !password) return showError('Please enter username and password');

    if (mode === 'register') {
        if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(username)) return showError('Username must be 3–32 characters: letters, numbers, _ . -');
        if (password.length < 8) return showError('Password must be at least 8 characters');
        if (password !== fd.get('confirmPassword')) return showError('Passwords do not match');
        body.syncCurrentData = fd.get('syncCurrentData') === 'on';
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Processing...';
    try {
        const data = await api(mode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body });
        setToken(data.token);
        location.replace(nextPath());
    } catch (err) {
        showError(ERROR_MESSAGES[err.code] || err.message);
        submitBtn.disabled = false;
        submitBtn.textContent = submitLabel;
    }
});

// Chỉ cho phép đường dẫn nội bộ (chặn open redirect)
function nextPath() {
    const next = new URLSearchParams(location.search).get('next') || '/';
    return /^\/(?!\/)[^\\]*$/.test(next) ? next : '/';
}
