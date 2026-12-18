const form = document.getElementById('configForm');
const errorEl = document.getElementById('formError');
const ownerEl = document.getElementById('configOwner');
const submitBtn = form.querySelector('button[type="submit"]');

function setMessage(msg, success = false) {
    errorEl.textContent = msg;
    errorEl.classList.toggle('form-success', success);
}

function fill(cfg) {
    form.querySelector(`input[name="theme"][value="${cfg.theme}"]`).checked = true;
    form.fontSize.value = cfg.fontSize;
    form.autoSave.checked = cfg.autoSave;
    form.defaultPublic.checked = cfg.defaultPublic;
    document.body.classList.toggle('dark-mode', cfg.theme === 'dark');
}

async function load() {
    try {
        const user = getToken() ? await api('/auth/me').catch(() => null) : null;
        ownerEl.textContent = user ? `Saved for account: ${user.username}` : 'Saved for this browser (Guest)';
        fill(await api('/config'));
        submitBtn.disabled = false;
    } catch (e) {
        ownerEl.textContent = '';
        setMessage('Failed to load settings: ' + e.message);
    }
}

// Xem trước theme ngay khi chọn
form.addEventListener('change', (e) => {
    if (e.target.name === 'theme') document.body.classList.toggle('dark-mode', e.target.value === 'dark');
});

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setMessage('');
    const fontSize = Number(form.fontSize.value);
    if (!Number.isInteger(fontSize) || fontSize < 11 || fontSize > 28) return setMessage('Font size must be between 11 and 28');

    submitBtn.disabled = true;
    try {
        const cfg = await api('/config', {
            method: 'PUT',
            body: { theme: form.theme.value, fontSize, autoSave: form.autoSave.checked, defaultPublic: form.defaultPublic.checked },
        });
        fill(cfg);
        setMessage('Saved', true);
    } catch (err) {
        setMessage('Save failed: ' + err.message);
    } finally {
        submitBtn.disabled = false;
    }
});

load();
