// NOTE: Demo only. Data is stored in localStorage; real OTP/SMS/calls need a backend (e.g. Firebase, WebRTC server).
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)) }
};
let users = store.get('tc_users', []), me = store.get('tc_me', null);
let chats = [], tab = 'chat', cur = null, pending = null, otpCode = null, timer = null, stream = null;

const toast = m => { const t = $('#toast'); t.textContent = m; t.className = 'show'; setTimeout(() => t.className = '', 3800) };
const hash = s => btoa(unescape(encodeURIComponent(s)));
const ini = n => (n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
const hhmm = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const saveChats = () => store.set('tc_chats_' + me.phone, chats);

/* ---------- AUTH ---------- */
function showForm(id) {
  ['fLogin', 'fSignup', 'fOtp'].forEach(f => $('#' + f).hidden = f !== id);
  $('#tLogin').classList.toggle('on', id === 'fLogin');
  $('#tSignup').classList.toggle('on', id !== 'fLogin');
}
$('#tLogin').onclick = () => showForm('fLogin');
$('#tSignup').onclick = () => showForm('fSignup');

$('#fLogin').onsubmit = e => {
  e.preventDefault();
  const u = users.find(x => x.phone === $('#lPhone').value.replace(/\s/g, '') && x.pass === hash($('#lPass').value));
  if (!u) return toast(users.some(x => x.phone === $('#lPhone').value.replace(/\s/g, '')) ? 'Password ভুল' : 'Account নেই, আগে Sign Up করুন');
  me = u; store.set('tc_me', me); start();
};

$('#fSignup').onsubmit = e => {
  e.preventDefault();
  const phone = $('#sPhone').value.replace(/\s/g, ''), mail = $('#sMail').value.trim();
  if (!/^\+?\d{7,15}$/.test(phone)) return toast('সঠিক phone number দিন');
  if (!/^[^\s@]+@gmail\.com$/i.test(mail)) return toast('একটি Gmail address দিন');
  if (users.some(u => u.phone === phone)) return toast('এই number আগে থেকেই আছে');
  pending = { phone, mail, first: $('#sFirst').value.trim(), last: $('#sLast').value.trim(), pass: hash($('#sPass').value), premium: false };
  otpCode = String(Math.floor(100000 + Math.random() * 900000));
  $('#otpMail').textContent = mail;
  showForm('fOtp');
  toast('যেকোনো OTP লিখে Verify করুন');
};

$('#fOtp').onsubmit = e => {
  e.preventDefault();
  // যেকোনো OTP গ্রহণযোগ্য (demo)
  users.push(pending); store.set('tc_users', users);
  me = pending; store.set('tc_me', me); pending = null; start();
};

$('#btnOut').onclick = () => { me = null; localStorage.removeItem('tc_me'); cur = null; $('#app').hidden = true; $('#auth').hidden = false; showForm('fLogin'); document.body.classList.remove('open') };

/* ---------- APP ---------- */
const seed = () => [
  { id: 1, type: 'chat', name: 'Rahim', arch: false, msgs: [{ t: 'আসসালামু আলাইকুম!', me: false, time: Date.now() - 3600e3 }] },
  { id: 2, type: 'chat', name: 'Sadia', arch: false, msgs: [{ t: 'কাল দেখা হবে?', me: false, time: Date.now() - 7200e3 }] },
  { id: 3, type: 'channel', name: 'TeleChat News', arch: false, ro: true, msgs: [{ t: 'TeleChat-এ স্বাগতম! 🎉', me: false, time: Date.now() - 86400e3 }] },
  { id: 4, type: 'group', name: 'Friends Group', arch: false, msgs: [{ t: 'Who is coming today?', me: false, time: Date.now() - 1800e3, from: 'Tanvir' }] },
  { id: 5, type: 'chat', name: 'Old Contact', arch: true, msgs: [{ t: 'Hi', me: false, time: Date.now() - 9e8 }] }
];

function start() {
  chats = store.get('tc_chats_' + me.phone, null) || seed();
  saveChats();
  $('#auth').hidden = true; $('#app').hidden = false;
  const full = me.first + ' ' + me.last;
  $('#meAv').textContent = ini(full);
  $('#meName').innerHTML = '';
  $('#meName').append(full + (me.premium ? ' ' : ''));
  if (me.premium) { const s = document.createElement('span'); s.className = 'star'; s.textContent = '★'; $('#meName').append(s) }
  renderList();
}

function renderList() {
  const q = $('#search').value.toLowerCase();
  const items = chats.filter(c => (tab === 'archive' ? c.arch : !c.arch && c.type === tab) && c.name.toLowerCase().includes(q));
  const ul = $('#list'); ul.innerHTML = '';
  if (!items.length) { ul.innerHTML = '<div class="nores">এখানে কিছু নেই</div>'; return }
  items.sort((a, b) => (b.msgs.at(-1)?.time || 0) - (a.msgs.at(-1)?.time || 0)).forEach(c => {
    const li = document.createElement('li'); if (cur === c.id) li.className = 'act';
    const last = c.msgs.at(-1);
    li.innerHTML = '<span class="av"></span><div class="row"><div class="top"><b></b><small></small></div><p></p></div>';
    li.querySelector('.av').textContent = ini(c.name);
    li.querySelector('b').textContent = c.name;
    li.querySelector('small').textContent = last ? hhmm(last.time) : '';
    li.querySelector('p').textContent = last ? (last.me ? 'You: ' : '') + last.t : 'No messages';
    li.onclick = () => openChat(c.id);
    ul.append(li);
  });
}

$$('#tabs button').forEach(b => b.onclick = () => {
  $$('#tabs button').forEach(x => x.classList.remove('on')); b.classList.add('on'); tab = b.dataset.t; renderList();
});
$('#search').oninput = renderList;

function openChat(id) {
  cur = id; const c = chats.find(x => x.id === id);
  $('#empty').hidden = true; $('#pane').hidden = false;
  $('#cAv').textContent = ini(c.name); $('#cName').textContent = c.name;
  $('#cSub').textContent = { chat: 'online', channel: 'channel', group: 'group' }[c.type];
  $('#btnArch').title = c.arch ? 'Unarchive' : 'Archive';
  $('#send').hidden = !!c.ro;
  $('#btnAudio').hidden = $('#btnVideo').hidden = c.type === 'channel';
  document.body.classList.add('open');
  renderMsgs(); renderList();
}

function renderMsgs() {
  const c = chats.find(x => x.id === cur), box = $('#msgs'); box.innerHTML = '';
  c.msgs.forEach(m => {
    const d = document.createElement('div'); d.className = 'm' + (m.me ? ' me' : '');
    if (m.from && !m.me) { const f = document.createElement('small'); f.style.textAlign = 'left'; f.textContent = m.from; d.append(f) }
    d.append(m.t);
    const s = document.createElement('small'); s.textContent = hhmm(m.time); d.append(s);
    box.append(d);
  });
  box.scrollTop = box.scrollHeight;
}

$('#send').onsubmit = e => {
  e.preventDefault();
  const v = $('#msgIn').value.trim(); if (!v) return;
  const c = chats.find(x => x.id === cur);
  c.msgs.push({ t: v, me: true, time: Date.now() }); $('#msgIn').value = '';
  saveChats(); renderMsgs(); renderList();
  const id = cur;
  setTimeout(() => { // demo auto-reply
    const cc = chats.find(x => x.id === id);
    cc.msgs.push({ t: ['ঠিক আছে 👍', 'বুঝেছি!', 'Okay, noted.', 'পরে কথা বলি'][Math.floor(Math.random() * 4)], me: false, time: Date.now(), from: cc.type === 'group' ? 'Tanvir' : null });
    saveChats(); if (cur === id) renderMsgs(); renderList();
  }, 1200);
};

$('#back').onclick = () => document.body.classList.remove('open');
$('#btnArch').onclick = () => {
  const c = chats.find(x => x.id === cur); c.arch = !c.arch; saveChats();
  toast(c.arch ? 'Archived' : 'Unarchived'); renderList();
};

$('#btnNew').onclick = () => {
  const owned = chats.filter(c => c.type === 'group' && c.owner).length;
  if (!me.premium && owned >= 2) { toast('Free plan-এ সর্বোচ্চ ২টি group। Premium নিন।'); return $('#prem').hidden = false }
  const name = prompt('Group name?'); if (!name || !name.trim()) return;
  chats.push({ id: Date.now(), type: 'group', name: name.trim(), arch: false, owner: true, msgs: [{ t: 'Group created', me: false, time: Date.now() }] });
  saveChats(); tab = 'group'; $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === 'group')); renderList();
};

/* ---------- CALLS ---------- */
async function startCall(video) {
  const c = chats.find(x => x.id === cur);
  $('#call').hidden = false; $('#callName').textContent = c.name; $('#callAv').textContent = ini(c.name);
  $('#callState').textContent = 'Calling…'; $('#vid').hidden = !video;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true, video });
    if (video) $('#vid').srcObject = stream;
  } catch { toast('Mic/Camera permission পাওয়া যায়নি (demo চলবে)') }
  setTimeout(() => {
    if ($('#call').hidden) return;
    let s = 0; $('#callState').textContent = '00:00';
    timer = setInterval(() => { s++; $('#callState').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') }, 1000);
  }, 2000);
}
function endCall() {
  clearInterval(timer); stream?.getTracks().forEach(t => t.stop()); stream = null;
  $('#vid').srcObject = null; $('#call').hidden = true;
}
$('#btnAudio').onclick = () => startCall(false);
$('#btnVideo').onclick = () => startCall(true);
$('#end').onclick = endCall;
$('#mute').onclick = e => {
  const t = stream?.getAudioTracks()[0]; if (t) t.enabled = !t.enabled;
  e.target.textContent = t && !t.enabled ? '🔇' : '🎤';
};

/* ---------- PREMIUM ---------- */
$('#btnPrem').onclick = () => $('#prem').hidden = false;
$('#premClose').onclick = () => $('#prem').hidden = true;
$$('.plan').forEach(p => p.onclick = () => {
  me.premium = true; me.plan = p.dataset.p; store.set('tc_me', me);
  users = users.map(u => u.phone === me.phone ? me : u); store.set('tc_users', users);
  $('#prem').hidden = true; toast('Premium চালু হয়েছে (demo payment)'); start();
});

if (me) start();
