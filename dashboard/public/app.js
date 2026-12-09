let csrf = '';
const $ = (id) => document.getElementById(id);
async function api(url, options = {}) {
  const headers = { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...(options.method && options.method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}), ...options.headers };
  const response = await fetch(url, { ...options, headers, credentials: 'same-origin' });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || 'Falha na solicitação');
  return response.status === 204 ? null : response.json();
}
function showDashboard() { $('login').hidden = true; $('dashboard').hidden = false; $('logout').hidden = false; void refresh(); }
async function refresh() {
  try {
    const [status, stats, groups, usage] = await Promise.all([api('/api/status'), api('/api/stats'), api('/api/groups'), api('/api/usage')]);
    $('connection').textContent = status.connected ? 'Conectado' : 'Desconectado';
    $('users').textContent = stats.users; $('groups').textContent = stats.groups; $('commands').textContent = stats.commandsToday;
    $('group-list').innerHTML = groups.map((g) => `<tr><td>${escapeHtml(g.name)}</td><td>${escapeHtml(g.jid)}</td><td>${g.antilink ? 'Ativo' : 'Não'}</td><td>${g.antispam ? 'Ativo' : 'Não'}</td></tr>`).join('');
    $('usage-list').innerHTML = usage.map((u) => `<tr><td>${escapeHtml(u.command)}</td><td>${escapeHtml(u.user_jid)}</td><td>${escapeHtml(u.created_at)}</td></tr>`).join('');
  } catch (error) { $('error').textContent = error.message; }
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
$('login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  try {
    const result = await api('/api/login', { method: 'POST', body: JSON.stringify({ username: form.get('username'), password: form.get('password') }) });
    csrf = result.csrf;
    showDashboard();
  } catch (error) { $('error').textContent = error.message; }
});
$('show-qr').addEventListener('click', async () => {
  try {
    const result = await api('/api/qr');
    $('pairing-code').textContent = result.pairingCode ? `Código de pareamento: ${result.pairingCode}` : '';
    $('qr').hidden = !result.dataUrl;
    if (result.dataUrl) $('qr').src = result.dataUrl;
  }
  catch (error) { $('error').textContent = error.message; }
});
$('backup').addEventListener('click', async () => {
  try { const result = await api('/api/backup', { method: 'POST', body: '{}' }); $('backup-result').textContent = `Backup criado: ${result.file}`; }
  catch (error) { $('backup-result').textContent = error.message; }
});
$('logout').addEventListener('click', async () => { await api('/api/logout', { method: 'POST', body: '{}' }); location.reload(); });
void api('/api/session').then((result) => { csrf = result.csrf; showDashboard(); }).catch(() => {});
setInterval(() => { if (!$('dashboard').hidden) void refresh(); }, 30_000);
