function accountElement<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function accountMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

"use strict";
// Account/session lifecycle. Kept in classic-script form for app.js compatibility.
let restoreAccountDone = false;
/** 用户是否已经主动选过登录/注册页签；恢复登录态不得覆盖用户的选择。 */
let authTabTouched = false;
// 改密返回新凭证前，旧 WS 已可能被撤销；先等待 HTTP 轮换完成再恢复原席位。
let accountTokenUpdatePending = false;
let deferredAuthExpiry: string | null = null;
let recoveryRotationPending = false;
let accountModalReturnFocus: HTMLElement | null = null;

function rememberAccountModalFocus() {
    if (document.querySelector('.account-security-modal.show'))
        return;
    const active = document.activeElement as HTMLElement | null;
    accountModalReturnFocus = active && active !== document.body ? active : null;
    document.body.classList.add('modal-open');
}
function restoreAccountModalFocus() {
    if (document.querySelector('.account-security-modal.show'))
        return;
    document.body.classList.remove('modal-open');
    const target = accountModalReturnFocus;
    accountModalReturnFocus = null;
    if (target && document.contains(target) && target.getClientRects().length)
        target.focus({ preventScroll: true });
}
// ============ 账号体系 ============
function authHeaders(): Record<string, string> {
    return guestToken ? { Authorization: 'Bearer ' + guestToken } : {};
}
let passwordAutoUpgradeNotice = false;
function setAccountHint(text: string, isError = false) {
    const hint = accountElement('account-hint');
    if (hint) {
        hint.textContent = text || '';
        hint.style.color = isError ? 'var(--red)' : 'var(--text-dim)';
    }
}
function setLoginStatus(text: string, isError = false) {
    const el = accountElement('login-sub-status');
    if (el) {
        el.textContent = text || '';
        el.style.color = isError ? 'var(--red)' : 'var(--green)';
    }
}
function setAccountSecurityStatus(text: string, isError = false) {
    const el = accountElement('account-security-status');
    if (!el)
        return;
    el.textContent = text || '';
    el.style.color = isError ? 'var(--red)' : 'var(--green)';
}
function renderAccountSecurityIdentity() {
    const el = accountElement('account-security-identity');
    if (!el || !accountInfo)
        return;
    const username = accountInfo.username || '—';
    const nickname = accountInfo.nickname || username;
    el.textContent = '账号 ' + username + ' · 昵称 ' + nickname;
}
function openAccountSecurity() {
    if (!accountInfo || !guestToken)
        return;
    // 新手引导层级高于登录页；打开账号弹层前先收起，避免遮住表单。
    const onboarding = accountElement('onboard-overlay');
    if (onboarding)
        onboarding.classList.remove('show');
    const modal = accountElement('account-security-modal');
    if (!modal)
        return;
    rememberAccountModalFocus();
    renderAccountSecurityIdentity();
    setAccountSecurityStatus('');
    ['old', 'new', 'confirm'].forEach(part => {
        const input = accountElement<HTMLInputElement>('account-' + part + '-password');
        if (input)
            input.value = '';
    });
    resetRecoveryRotation();
    document.body.classList.add('modal-open');
    modal.classList.add('show');
    const first = accountElement('account-old-password');
    if (first)
        setTimeout(() => first.focus(), 30);
}
function closeAccountSecurity() {
    const modal = accountElement('account-security-modal');
    if (modal)
        modal.classList.remove('show');
    ['old', 'new', 'confirm'].forEach(part => {
        const input = accountElement<HTMLInputElement>('account-' + part + '-password');
        if (input)
            input.value = '';
    });
    resetRecoveryRotation();
    restoreAccountModalFocus();
}
function resetRecoveryRotation() {
    const panel = accountElement('recovery-rotate-panel');
    const trigger = accountElement('account-rotate-recovery');
    const input = accountElement<HTMLInputElement>('account-rotate-password');
    if (panel)
        panel.hidden = true;
    if (trigger)
        trigger.setAttribute('aria-expanded', 'false');
    if (input) {
        input.value = '';
        input.disabled = false;
    }
}
function accountSecurityBusy(busy: boolean) {
    ['account-password-submit', 'account-logout-others', 'account-rotate-recovery',
        'account-rotate-cancel', 'account-rotate-submit'].forEach(id => {
        const button = accountElement<HTMLButtonElement>(id);
        if (button)
            button.disabled = !!busy;
    });
}
function setRecoveryStatus(id: string, text: string, isError = false) {
    const el = accountElement(id);
    if (!el)
        return;
    el.textContent = text || '';
    el.style.color = isError ? 'var(--red)' : 'var(--green)';
}
/** 恢复码按 4 位分组展示，便于用户抄写；服务端接收时忽略分隔符。 */
function formatRecoveryCode(code: string) {
    return (code || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().replace(/(.{4})/g, '$1-').replace(/-$/, '');
}
function showRecoveryCode(code: string) {
    const value = accountElement('recovery-code-value');
    if (value)
        value.textContent = formatRecoveryCode(code);
    setRecoveryStatus('recovery-code-status', '');
    const modal = accountElement('recovery-code-modal');
    if (modal) {
        rememberAccountModalFocus();
        document.body.classList.add('modal-open');
        modal.classList.add('show');
    }
}
function closeRecoveryCode() {
    const modal = accountElement('recovery-code-modal');
    if (modal)
        modal.classList.remove('show');
    const value = accountElement('recovery-code-value');
    if (value)
        value.textContent = '';
    restoreAccountModalFocus();
}
async function copyRecoveryCode() {
    const value = accountElement('recovery-code-value');
    const code = value ? value.textContent.trim() : '';
    if (!code)
        return;
    try {
        await navigator.clipboard.writeText(code);
        setRecoveryStatus('recovery-code-status', '已复制。请粘贴到安全的地方保存。');
    }
    catch (_) {
        setRecoveryStatus('recovery-code-status', '复制失败，请手动抄写。', true);
    }
}
function openPasswordRecovery() {
    const onboarding = accountElement('onboard-overlay');
    if (onboarding)
        onboarding.classList.remove('show');
    const modal = accountElement('account-recovery-modal');
    if (!modal)
        return;
    rememberAccountModalFocus();
    const username = accountElement<HTMLInputElement>('account-username').value.trim();
    const target = accountElement<HTMLInputElement>('account-recovery-username');
    if (username)
        target.value = username;
    ['recovery-code', 'recovery-password', 'recovery-confirm'].forEach(part => {
        const input = accountElement<HTMLInputElement>('account-' + part);
        if (input)
            input.value = '';
    });
    setRecoveryStatus('account-recovery-status', '');
    document.body.classList.add('modal-open');
    modal.classList.add('show');
    setTimeout(() => (target.value ? accountElement('account-recovery-code') : target).focus(), 30);
}
function closePasswordRecovery() {
    const modal = accountElement('account-recovery-modal');
    if (modal)
        modal.classList.remove('show');
    ['recovery-code', 'recovery-password', 'recovery-confirm'].forEach(part => {
        const input = accountElement<HTMLInputElement>('account-' + part);
        if (input)
            input.value = '';
    });
    setRecoveryStatus('account-recovery-status', '');
    restoreAccountModalFocus();
}
async function recoverAccountWithCode() {
    const username = accountElement<HTMLInputElement>('account-recovery-username').value.trim();
    const recoveryCode = accountElement<HTMLInputElement>('account-recovery-code').value.trim();
    const password = accountElement<HTMLInputElement>('account-recovery-password').value || '';
    const confirm = accountElement<HTMLInputElement>('account-recovery-confirm').value || '';
    if (!username)
        return setRecoveryStatus('account-recovery-status', '请输入用户名', true);
    if (!recoveryCode)
        return setRecoveryStatus('account-recovery-status', '请输入恢复码', true);
    const problem = accountPasswordProblem(password);
    if (problem)
        return setRecoveryStatus('account-recovery-status', problem, true);
    if (password !== confirm)
        return setRecoveryStatus('account-recovery-status', '两次输入的新密码不一致', true);
    const button = accountElement<HTMLButtonElement>('account-recovery-submit');
    if (button)
        button.disabled = true;
    accountTokenUpdatePending = true;
    const tokenBeforeUpdate = guestToken;
    setRecoveryStatus('account-recovery-status', '正在验证恢复码…');
    try {
        const response = await fetch('/api/account/recover-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(15000),
            body: JSON.stringify({ username, recoveryCode, newPassword: password })
        });
        const data: AccountSessionPayload = await response.json().catch(() => ({}));
        if (!response.ok)
            throw new Error(data.message || '找回失败，请重试');
        adoptAccountSession(data);
        closePasswordRecovery();
        switchAuthTab('guest');
        setLoginStatus('密码已重置，所有旧设备已退出');
        if (data.recoveryCode)
            showRecoveryCode(data.recoveryCode);
        loadFriends();
    }
    catch (error: unknown) {
        setRecoveryStatus('account-recovery-status', accountMessage(error, '找回失败，请重试'), true);
    }
    finally {
        finishAccountTokenUpdate(tokenBeforeUpdate);
        if (button)
            button.disabled = false;
    }
}
function openRecoveryRotation() {
    if (!guestToken || recoveryRotationPending)
        return;
    const panel = accountElement('recovery-rotate-panel');
    const trigger = accountElement<HTMLButtonElement>('account-rotate-recovery');
    const input = accountElement<HTMLInputElement>('account-rotate-password');
    if (!panel || !input)
        return;
    input.value = '';
    panel.hidden = false;
    if (trigger)
        trigger.setAttribute('aria-expanded', 'true');
    setAccountSecurityStatus('');
    requestAnimationFrame(() => input.focus({ preventScroll: true }));
}
function cancelRecoveryRotation() {
    if (recoveryRotationPending)
        return;
    resetRecoveryRotation();
    setAccountSecurityStatus('');
    const trigger = accountElement<HTMLButtonElement>('account-rotate-recovery');
    if (trigger && !trigger.disabled)
        trigger.focus({ preventScroll: true });
}
/** 已登录时轮换恢复码：旧码立即失效，新码只展示一次。 */
async function rotateRecoveryCode(event: Event) {
    if (event)
        event.preventDefault();
    if (!guestToken || recoveryRotationPending)
        return;
    const input = accountElement<HTMLInputElement>('account-rotate-password');
    const panel = accountElement('recovery-rotate-panel');
    const password = input ? input.value : '';
    if (!password) {
        setAccountSecurityStatus('请输入当前密码', true);
        input?.focus({ preventScroll: true });
        return;
    }
    recoveryRotationPending = true;
    accountSecurityBusy(true);
    if (input)
        input.disabled = true;
    if (panel)
        panel.setAttribute('aria-busy', 'true');
    setAccountSecurityStatus('正在生成新的恢复码…');
    try {
        const data = await accountSecurityRequest('/api/account/rotate-recovery-code', { password });
        // 轮换接口只会一次性返回明文；响应缺字段或损坏时不能把表单关闭并误报成功。
        if (!data || typeof data.recoveryCode !== 'string' || !/^[A-Za-z0-9]{20}$/.test(data.recoveryCode)) {
            throw new Error('未收到有效的新恢复码，请重试生成并保存');
        }
        resetRecoveryRotation();
        showRecoveryCode(data.recoveryCode);
        setAccountSecurityStatus('新的恢复码已生成，旧码已失效');
    }
    catch (error: unknown) {
            setAccountSecurityStatus(accountMessage(error, '生成失败，请重试'), true);
        if (input) {
            input.disabled = false;
            input.focus({ preventScroll: true });
        }
    }
    finally {
        recoveryRotationPending = false;
        if (panel)
            panel.removeAttribute('aria-busy');
        accountSecurityBusy(false);
    }
}
function accountPasswordProblem(password: string): string {
    if (!password || password.length < 8)
        return '新密码至少 8 位';
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        return '新密码需同时包含字母和数字';
    }
    return '';
}
async function accountSecurityRequest(path: string, body?: Record<string, unknown>): Promise<AccountSessionPayload> {
    if (!guestToken)
        throw new Error('请先登录账号');
    const options: RequestInit & { body?: string } = {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()),
        signal: AbortSignal.timeout(10000)
    };
    if (body)
        options.body = JSON.stringify(body);
    const response = await fetch(path, options);
    let data: AccountSessionPayload = {};
    try {
        data = await response.json();
    }
    catch (_) { }
    if (!response.ok)
        throw new Error(data.message || '操作失败，请重试');
    return data;
}
function adoptAccountSession(data: AccountSessionPayload) {
    if (!data || !data.token)
        return;
    guestToken = typeof data.token === 'string' ? data.token : null;
    if (guestToken) savePreference('gomoku_guest', guestToken);
    if (typeof data.username === 'string') {
        accountInfo = Object.assign({}, accountInfo || {}, data);
        accountElement('account-state').textContent =
            '已登录：' + (accountInfo.nickname || accountInfo.username);
        renderAccountSecurityIdentity();
    }
    if (ws?.readyState === WebSocket.OPEN)
        send({ type: 'HALL_BIND', playerName: myName, guestToken });
}
function finishAccountTokenUpdate(previousToken: string | null) {
    accountTokenUpdatePending = false;
    const expired = deferredAuthExpiry;
    deferredAuthExpiry = null;
    if (expired && guestToken === previousToken)
        expireAccountSession(expired);
}
async function changeAccountPassword() {
    const oldPassword = accountElement<HTMLInputElement>('account-old-password').value || '';
    const newPassword = accountElement<HTMLInputElement>('account-new-password').value || '';
    const confirmPassword = accountElement<HTMLInputElement>('account-confirm-password').value || '';
    if (!oldPassword)
        return setAccountSecurityStatus('请输入当前密码', true);
    const problem = accountPasswordProblem(newPassword);
    if (problem)
        return setAccountSecurityStatus(problem, true);
    if (newPassword !== confirmPassword)
        return setAccountSecurityStatus('两次输入的新密码不一致', true);
    if (newPassword === oldPassword)
        return setAccountSecurityStatus('新密码不能与当前密码相同', true);
    accountSecurityBusy(true);
    accountTokenUpdatePending = true;
    const tokenBeforeUpdate = guestToken;
    setAccountSecurityStatus('正在更新…');
    try {
        const data = await accountSecurityRequest('/api/account/password', {
            oldPassword, newPassword
        });
        adoptAccountSession(data);
        ['old', 'new', 'confirm'].forEach(part => {
            const input = accountElement<HTMLInputElement>('account-' + part + '-password');
            if (input)
                input.value = '';
        });
        setAccountSecurityStatus('密码已更新，其他设备已退出');
        setLoginStatus('密码已更新，其他设备已退出');
        if (data.recoveryCode)
            showRecoveryCode(data.recoveryCode);
    }
    catch (error: unknown) {
        setAccountSecurityStatus(accountMessage(error, '改密失败，请重试'), true);
    }
    finally {
        finishAccountTokenUpdate(tokenBeforeUpdate);
        accountSecurityBusy(false);
    }
}
async function logoutOtherAccountSessions() {
    accountSecurityBusy(true);
    setAccountSecurityStatus('正在撤销其他设备…');
    try {
        const data = await accountSecurityRequest('/api/account/logout-others');
        const count = Number(data.revoked || 0);
        setAccountSecurityStatus(count > 0 ? '已退出 ' + count + ' 个其他会话' : '当前没有其他会话');
    }
    catch (error: unknown) {
        setAccountSecurityStatus(accountMessage(error, '撤销失败，请重试'), true);
    }
    finally {
        accountSecurityBusy(false);
    }
}
function switchAuthTab(mode: 'guest' | 'login' | 'register') {
    authTabTouched = true;
    authMode = mode;
    ['guest', 'login', 'register'].forEach(m => {
        const tab = accountElement('tab-' + m);
        if (tab) {
            tab.classList.toggle('active', m === mode);
            tab.setAttribute('aria-selected', String(m === mode));
            tab.tabIndex = m === mode ? 0 : -1;
        }
    });
    const fields = accountElement('account-fields');
    const button = accountElement<HTMLButtonElement>('join-button');
    const pw = accountElement<HTMLInputElement>('account-password');
    if (mode === 'guest') {
        fields.hidden = true;
        button.textContent = '进入大厅';
    }
    else {
        fields.hidden = false;
        button.textContent = mode === 'register' ? '注册并进入' : '登录并进入';
        if (pw)
            pw.autocomplete = mode === 'register' ? 'new-password' : 'current-password';
    }
    setAccountHint(mode === 'register'
        ? '用当前游客身份注册，历史战绩与等级会完整保留。'
        : (mode === 'login' ? '登录已有账号，换设备也能找回战绩。' : ''));
    setLoginStatus('');
}

function bindAuthTabKeyboard(): void {
    const tabs = [...document.querySelectorAll<HTMLButtonElement>('.account-tabs [role="tab"]')];
    tabs.forEach((tab, index) => tab.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return;
        event.preventDefault();
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
            : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
        tabs[next].focus({ preventScroll: true });
        tabs[next].click();
    }));
}
bindAuthTabKeyboard();
/** 页面加载时恢复登录态：有账号 token 就把它显示出来 */
async function restoreAccount() {
    const tokenAtRequest = guestToken;
    if (!tokenAtRequest) {
        restoreAccountDone = true;
        return;
    }
    try {
        const response = await fetch('/api/account/me', {
            headers: { Authorization: 'Bearer ' + tokenAtRequest }
        });
        // 请求期间用户可能已登录、退出或换号，旧响应不能覆盖新会话。
        if (guestToken !== tokenAtRequest)
            return;
        if (!response.ok)
            return;
        const data: AccountSessionPayload = await response.json();
        if (guestToken !== tokenAtRequest)
            return;
        accountInfo = data;
        accountElement<HTMLInputElement>('player-name').value = accountInfo.nickname || accountInfo.username || '';
        accountElement('account-state').textContent = '已登录：' + (accountInfo.nickname || accountInfo.username);
        accountElement('account-security').hidden = false;
        accountElement('account-logout').hidden = false;
        accountElement<HTMLInputElement>('player-name').readOnly = true;
        if (accountInfo.passwordScheme && accountInfo.passwordScheme !== 'pbkdf2-sha256') {
            passwordAutoUpgradeNotice = true;
        }
        // restoreAccount 是异步的：若用户在请求返回前已经点了「注册/登录」，
        // 不能把它切回游客态，否则输入框会突然消失。authMode 的初始值本来就是
        // 'guest'，因此必须看用户是否真的操作过页签，而不是看当前模式。
        if (!authTabTouched) {
            switchAuthTab('guest');
            setAccountHint(passwordAutoUpgradeNotice
                ? '账号已登录。下次登录会自动升级密码保护，无需操作。'
                : '账号已登录，直接进入即可延续战绩。');
        }
    }
    catch (_) { /* 网络异常时仍可按游客进入 */ }
    finally {
        restoreAccountDone = true;
    }
}
/** 注册或登录，成功后把返回的 token 作为统一身份凭证 */
async function authenticateAccount() {
    const username = (accountElement<HTMLInputElement>('account-username').value || '').trim();
    const password = accountElement<HTMLInputElement>('account-password').value || '';
    if (!username || !password) {
        setAccountHint('请输入用户名和密码', true);
        return false;
    }
    if (authMode === 'register' && (password.length < 8 || !/[^A-Za-z0-9]/.test(password))) {
        setAccountHint('建议密码 8 位以上并包含符号/数字，提高账号安全', true);
    }
    const endpoint = authMode === 'register' ? '/api/account/register' : '/api/account/login';
    const body = { username, password, nickname: accountElement<HTMLInputElement>('player-name').value.trim() };
    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()),
            body: JSON.stringify(body)
        });
        const data: AccountSessionPayload = await response.json();
        if (!response.ok) {
            setAccountHint(data.message || '操作失败，请重试', true);
            return false;
        }
        guestToken = typeof data.token === 'string' ? data.token : null;
        if (guestToken) savePreference('gomoku_guest', guestToken);
        accountInfo = data;
        accountElement<HTMLInputElement>('player-name').value = data.nickname || data.username || '';
        accountElement('account-state').textContent = '已登录：' + (data.nickname || data.username);
        accountElement('account-security').hidden = false;
        accountElement('account-logout').hidden = false;
        accountElement<HTMLInputElement>('player-name').readOnly = true;
        passwordAutoUpgradeNotice = typeof data.passwordScheme === 'string'
            && data.passwordScheme !== 'pbkdf2-sha256';
        const successMessage = authMode === 'register' ? '注册成功，战绩已保留' : '登录成功';
        // 凭证已落 localStorage，切回游客态：否则按钮仍是「注册并进入」，再点会重复注册报 409。
        switchAuthTab('guest');
        setLoginStatus(passwordAutoUpgradeNotice
            ? successMessage + '，密码保护已升级'
            : successMessage);
        // 恢复码只在注册时明文返回一次；登录不会重复下发，避免长期留着可被截获的凭证。
        if (data.recoveryCode)
            showRecoveryCode(data.recoveryCode);
        // 身份变了（游客升级为账号或换号登录），好友列表按新身份重取
        loadFriends();
        return true;
    }
    catch (_) {
        setAccountHint('连接失败，请稍后重试', true);
        return false;
    }
}
async function accountLogout() {
    const token = guestToken;
    stopConnection();
    if (accountInfo && token) {
        try {
            await fetch('/api/account/logout', {
                method: 'POST',
                headers: { Authorization: 'Bearer ' + token },
                signal: AbortSignal.timeout(5000)
            });
        }
    catch (_) {
            // 网络中断时仍清掉本机凭证；服务端会按会话过期/后续撤销处理。
        }
    }
    clearAccountSession();
    switchAuthTab('guest');
    setAccountHint('已退出账号，接下来为游客身份。');
    // 退出账号回到游客身份，好友面板按游客身份重取
    loadFriends();
}
function stopConnection() {
    cancelWaitingActions();
    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }
    const oldSocket = ws;
    ws = null;
    if (oldSocket)
        oldSocket.close();
    if (typeof hideReconnectUi === 'function')
        hideReconnectUi();
    else
        accountElement('reconnect-bar').classList.remove('show');
}
function clearAccountSession() {
    stopConnection();
    if (typeof closeMyReports === 'function')
        closeMyReports();
    guestToken = null;
    resetPersonalStats();
    accountInfo = null;
    mySessionId = null;
    clearPersistedSession();
    reconnectAttempts = 0;
    deferredAuthExpiry = null;
    try {
        localStorage.removeItem('gomoku_guest');
    }
    catch (_) { }
    accountElement('account-state').textContent = '当前：游客身份（战绩仅存在本浏览器）';
    accountElement('account-security').hidden = true;
    accountElement('account-logout').hidden = true;
    accountElement<HTMLInputElement>('player-name').readOnly = false;
    closeAccountSecurity();
    closePasswordRecovery();
    closeRecoveryCode();
    stopMatchWait(true);
    updateRematchState(null);
    if (replayMode)
        exitReplay();
    gameState = 'LOBBY';
    roomId = '';
    myId = null;
    myStone = 0;
    players = {};
    board = [];
    rpgView = null;
    actionVersion = null;
    moveSeq = 0;
    moveCount = 0;
    hideSettlementEntry();
    showLogin();
    setStatus(false, '未连接');
}
function expireAccountSession(message: string) {
    if (accountTokenUpdatePending) {
        deferredAuthExpiry = message;
        return;
    }
    clearAccountSession();
    switchAuthTab('login');
    setAccountHint(message || '登录已失效，请重新登录。', true);
    setLoginStatus('登录已失效，请重新登录。', true);
}
