import { createClient } from '@supabase/supabase-js';
import QRCode from 'qrcode';
import { boardData, categories } from './board-data.js';

const get = (id) => document.getElementById(id);
const home = new URL('./discussion.html', location.href);
const publicHome = import.meta.env.VITE_SITE_URL
  ? new URL('discussion.html', import.meta.env.VITE_SITE_URL.replace(/\/?$/, '/'))
  : home;
const projectUrl = import.meta.env.VITE_SUPABASE_URL;
const projectKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const client = projectUrl && projectKey?.startsWith('sb_publishable_')
  ? createClient(projectUrl, projectKey)
  : null;
const data = boardData(client);
const dateFormatter = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
});
const validId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
let session = null;
let member = null;
let authReady = false;
let joinAction = null;
let route = currentRoute();
let generation = 0;
let topics = [];
let replies = [];
let activeThread;

function currentRoute(url = new URL(location.href)) {
  const category = url.searchParams.get('category');
  const id = url.searchParams.get('thread') ?? '';
  return { category: Object.hasOwn(categories, category) ? category : '', id: validId.test(id) ? id : '' };
}

function href(category = '', id = '') {
  const url = new URL(home);
  if (category) url.searchParams.set('category', category);
  if (id) url.searchParams.set('thread', id);
  return url.href;
}

function notice(message = '') {
  get('notice').textContent = message;
  get('notice').hidden = !message;
}

function addLink(item, label, target, selected) {
  const a = document.createElement('a');
  a.href = target;
  a.dataset.route = '';
  if (selected) a.setAttribute('aria-current', 'page');
  const title = document.createElement('strong');
  title.textContent = label;
  a.append(title);
  item.append(a);
  return a;
}

function drawTopics() {
  get('topics').replaceChildren(...topics.map(thread => {
    const li = document.createElement('li');
    const link = addLink(li, thread.title, href(route.category, thread.id), thread.id === route.id);
    const meta = document.createElement('small');
    meta.textContent = `${categories[thread.category]} · ${thread.nickname}`;
    link.append(meta);
    return li;
  }));
}

function metaText(row) {
  return `${row.nickname} · ${dateFormatter.format(new Date(row.created_at))}`;
}

function drawReplies() {
  get('replies').replaceChildren(...replies.map(row => {
    const item = document.createElement('li');
    const meta = document.createElement('p');
    meta.className = 'meta';
    meta.textContent = metaText(row);
    const message = document.createElement('p');
    message.className = 'message';
    message.textContent = row.body;
    item.append(meta, message);
    return item;
  }));
}

function updateAuth() {
  get('auth').hidden = !authReady;
  get('auth').textContent = member ? '離開課堂' : '加入課堂';
  get('create').hidden = !authReady;
  get('reply-login').hidden = !authReady || !activeThread || Boolean(member);
  get('reply-form').hidden = !activeThread || !member;
  for (const name of document.querySelectorAll('[data-nickname]')) {
    name.textContent = member ? `發文身分：${member.nickname}` : '';
  }
}

async function loadTopics(version, offset = 0) {
  get('more-topics').hidden = true;
  try {
    const result = await data.threads(route.category, offset);
    if (version !== generation) return;
    topics = offset ? [...topics, ...result.rows] : result.rows;
    drawTopics();
    get('list-status').textContent = topics.length ? '' : '目前沒有討論。';
    get('more-topics').hidden = !result.more;
  } catch {
    if (version !== generation) return;
    get('list-status').textContent = '讀取討論失敗。';
    get('more-topics').hidden = false;
  }
}

async function loadReplies(version, offset = 0) {
  get('more-replies').hidden = true;
  try {
    const result = await data.replies(route.id, offset);
    if (version !== generation) return;
    replies = offset ? [...replies, ...result.rows] : result.rows;
    drawReplies();
    get('reply-status').textContent = replies.length ? '' : '目前沒有回覆。';
    get('more-replies').hidden = !result.more;
  } catch {
    if (version !== generation) return;
    get('reply-status').textContent = '讀取回覆失敗，請重試。';
    get('more-replies').hidden = false;
  }
}

async function loadThread(version) {
  try {
    const row = await data.thread(route.id);
    if (version !== generation) return;
    if (!row) {
      get('thread-title').textContent = '找不到討論串';
      get('thread-status').textContent = '這個討論串可能已移除或隱藏。';
      return;
    }
    activeThread = row;
    get('thread-title').textContent = row.title;
    get('thread-meta').textContent = metaText(row);
    get('thread-body').textContent = row.body;
    get('thread-status').textContent = '';
    get('thread-content').hidden = false;
    updateAuth();
    await loadReplies(version);
  } catch {
    if (version === generation) get('thread-status').textContent = '讀取討論失敗，請重新整理頁面。';
  }
}

function renderRoute(focus = false) {
  const version = ++generation;
  route = currentRoute();
  activeThread = null;
  topics = [];
  replies = [];
  get('topics').replaceChildren();
  get('replies').replaceChildren();
  get('thread-content').hidden = true;
  get('reply-body').value = '';
  get('reply-form').querySelector('.feedback').textContent = '';
  get('reply-status').textContent = '載入回覆中…';
  get('list-status').textContent = '載入討論中…';
  get('thread-title').textContent = route.id ? '載入討論串…' : '選擇討論串';
  get('thread-status').textContent = route.id ? '' : '從清單選一個主題，查看內容與回覆。';
  get('board').dataset.view = route.id ? 'detail' : 'list';
  get('back').href = href(route.category);
  for (const link of document.querySelectorAll('[data-category]')) {
    if (link.dataset.category === route.category) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  updateAuth();
  if (focus) get(route.id ? 'thread-title' : 'topics-title').focus();
  void loadTopics(version);
  if (route.id) void loadThread(version);
}

function go(url) {
  history.pushState(null, '', url);
  renderRoute(true);
}

async function refreshMembership() {
  if (!session?.user.is_anonymous) return null;
  const { data: membership, error } = await client.rpc('classroom_membership');
  if (error) throw error;
  return membership;
}

async function initializeAuth() {
  try {
    const { data: result, error } = await client.auth.getSession();
    if (error) throw error;
    session = result.session;
    member = await refreshMembership();
  } catch {
    notice('目前無法確認加入狀態，仍可閱讀討論。');
  } finally {
    authReady = true;
    updateAuth();
  }
  client.auth.onAuthStateChange((event, nextSession) => {
    session = nextSession;
    if (event === 'SIGNED_OUT') {
      member = null;
      updateAuth();
    }
  });
}

const joinDialog = get('join-dialog');
const joinForm = get('join-form');

function openJoin(action = null) {
  joinAction = action;
  joinForm.querySelector('.feedback').textContent = '';
  joinDialog.showModal();
}

function openPost() {
  get('post-category').value = route.category || 'standard-form';
  get('post-dialog').showModal();
}

async function joinClass(event) {
  event.preventDefault();
  const button = joinForm.querySelector('button[type=submit]');
  if (button.disabled) return;
  const feedback = joinForm.querySelector('.feedback');
  const { code, nickname } = Object.fromEntries(new FormData(joinForm));
  if (!/^[0-9a-f]{12}$/i.test(code.replace(/[\s-]+/g, '')) || !nickname.trim()) {
    feedback.textContent = '請確認班級碼是 12 位英數字元，並填寫暱稱。';
    return;
  }
  const action = joinAction;
  button.disabled = true;
  feedback.textContent = '正在驗證班級碼…';
  try {
    if (!session?.user.is_anonymous) {
      const { data: result, error } = await client.auth.signInAnonymously();
      if (error) throw error;
      session = result.session;
    }
    const { data: result, error } = await client.rpc('join_classroom', {
      input_code: code.trim(), input_nickname: nickname.trim(),
    });
    if (error) throw error;
    if (result?.status !== 'joined') {
      feedback.textContent = result?.status === 'rate_limited'
        ? '嘗試次數過多，請等 10 分鐘後再試。'
        : '班級碼無效或已過期，請向老師確認。';
      return;
    }
    member = result;
    const stillOpen = joinDialog.open;
    if (stillOpen) joinDialog.close();
    updateAuth();
    notice('已加入課堂。');
    if (stillOpen && action === 'post') openPost();
    if (stillOpen && action === 'reply' && activeThread) get('reply-body').focus();
  } catch (error) {
    const messages = {
      anonymous_provider_disabled: '課堂加入功能尚未啟用，目前可閱讀討論。',
      over_request_rate_limit: '目前有太多人加入，請稍後再試。',
    };
    feedback.textContent = messages[error.code] ?? '暫時無法加入課堂，請稍後再試。';
  } finally {
    button.disabled = false;
  }
}

joinForm.addEventListener('submit', joinClass);
joinDialog.addEventListener('close', () => {
  get('class-code').value = '';
  joinAction = null;
});
get('auth').addEventListener('click', async () => {
  if (!member) return openJoin();
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error) notice('暫時無法離開課堂，請重試。');
  else {
    member = null;
    updateAuth();
    notice('已離開課堂。');
  }
});
get('reply-login').addEventListener('click', () => openJoin('reply'));
get('create').addEventListener('click', () => {
  if (!member) return openJoin('post');
  openPost();
});

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-category], a[data-route], #back');
  if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  go(link.href);
});
window.addEventListener('popstate', () => renderRoute(true));
get('more-topics').addEventListener('click', () => loadTopics(generation, topics.length));
get('more-replies').addEventListener('click', () => loadReplies(generation, replies.length));

async function submit(form, send, onSuccess) {
  if (!member) return;
  const button = form.querySelector('button[type=submit]');
  if (button.disabled) return;
  const feedback = form.querySelector('.feedback');
  const payload = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  if (Object.values(payload).some(value => !value)) {
    feedback.textContent = '請填寫所有欄位，內容須包含文字。';
    return;
  }
  button.disabled = true;
  feedback.textContent = '送出中…';
  try {
    const result = await send({ ...payload, nickname: member.nickname });
    form.reset();
    feedback.textContent = '';
    onSuccess(result);
  } catch (error) {
    if (error.code === '42501') {
      let expired = false;
      try {
        member = await refreshMembership();
        expired = !member;
      } catch {
        // Retain the draft while the membership status cannot be verified.
      }
      if (expired) {
        if (get('post-dialog').open) get('post-dialog').close();
        notice('班級碼已失效或發文已關閉。請向老師確認。');
      } else {
        feedback.textContent = '目前無法在這裡發文或回覆。';
      }
    } else {
      feedback.textContent = '送出失敗，請確認網路後再試。';
    }
  } finally {
    button.disabled = false;
    updateAuth();
  }
}

get('post-form').addEventListener('submit', event => {
  event.preventDefault();
  void submit(event.currentTarget, data.createThread, row => {
    get('post-dialog').close();
    go(href(row.category, row.id));
    notice('已發表討論。');
  });
});
get('reply-form').addEventListener('submit', event => {
  event.preventDefault();
  const id = route.id;
  void submit(event.currentTarget, payload => data.createReply(id, payload), () => {
    if (id === route.id) void loadReplies(generation);
    notice('已送出回覆。');
  });
});

for (const button of document.querySelectorAll('[data-close]')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
const shareDialog = get('share-dialog');
const shareStatus = shareDialog.querySelector('.feedback');
get('share').addEventListener('click', async () => {
  const canvas = get('qr');
  get('share-url').value = publicHome.href;
  shareStatus.textContent = '';
  canvas.hidden = true;
  shareDialog.showModal();
  try {
    await QRCode.toCanvas(canvas, publicHome.href, { width: 240, margin: 4, errorCorrectionLevel: 'M' });
    canvas.hidden = false;
  } catch {
    shareStatus.textContent = '無法顯示 QR Code，請使用下方連結。';
  }
});
get('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(get('share-url').value);
    shareStatus.textContent = '已複製連結。';
  } catch {
    get('share-url').select();
    shareStatus.textContent = '已選取連結，可用鍵盤複製。';
  }
});

get('demo-note').hidden = Boolean(client);
renderRoute();
if (client) void initializeAuth();
