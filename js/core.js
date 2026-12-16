/* MY FINANCE · núcleo: utilidades, login, casa, dados, navegação, janelas. */
(function () {
'use strict';
var SUPABASE_URL = 'https://udgfuryjojspxeofcwbu.supabase.co';
var SUPABASE_KEY = 'sb_publishable_iGzoPW7N-MmF_YMHOYNMfA_KDWgxIqN';   // chave pública (não é segredo)
var LOGIN_DOMAIN = 'engefit.vercel.app';   // endereço técnico que o servidor exige; não é e-mail de verdade

var MF = window.MF = { S: { mes: null, contas: [], cats: [], lancs: [], saldos: {}, orc: {}, regras: [], recs: [], metas: [], aportes: [], membros: [] },
  views: {}, acts: {}, on: {}, tabs: [] };
var S = MF.S;

/* ───────── utilidades ───────── */
var $ = MF.$ = function (s, r) { return (r || document).querySelector(s); };
MF.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
MF.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
var esc = MF.esc;
var BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
MF.money = function (n) { return BRL.format(Number(n) || 0); };
MF.moneyAbs = function (n) { return BRL.format(Math.abs(Number(n) || 0)); };
MF.round2 = function (n) { return Math.round((Number(n) || 0) * 100) / 100; };
/* "1.234,56" -> 1234.56 ; "12,5" -> 12.5 */
MF.num = function (s) {
  s = String(s == null ? '' : s).replace(/[^\d.,-]/g, '');
  if (!s) return NaN;
  var c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c > -1 && p > -1) s = c > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c > -1) s = s.replace(',', '.');
  return parseFloat(s);
};
var p2 = function (n) { return (n < 10 ? '0' : '') + n; };
MF.ymd = function (d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
MF.hoje = function () { return MF.ymd(new Date()); };
MF.parseYmd = function (s) { var a = String(s).slice(0, 10).split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); };
MF.addDias = function (s, n) { var d = MF.parseYmd(s); d.setDate(d.getDate() + n); return MF.ymd(d); };
MF.diasEntre = function (a, b) { return Math.round((MF.parseYmd(b) - MF.parseYmd(a)) / 864e5); };
var MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
var DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
MF.dataCurta = function (s) {
  var h = MF.hoje();
  if (s === h) return 'Hoje';
  if (s === MF.addDias(h, -1)) return 'Ontem';
  if (s === MF.addDias(h, 1)) return 'Amanhã';
  var d = MF.parseYmd(s);
  return DIAS[d.getDay()].slice(0, 3) + ', ' + d.getDate() + ' ' + MESES[d.getMonth()];
};
MF.dataLonga = function (s) { var d = MF.parseYmd(s); return d.getDate() + ' de ' + MESES[d.getMonth()] + ' de ' + d.getFullYear(); };
MF.mesKey = function (d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1); };
MF.mesRange = function (k) { var a = k.split('-'); var y = +a[0], m = +a[1]; var n = m === 12 ? [y + 1, 1] : [y, m + 1]; return { ini: k + '-01', fim: n[0] + '-' + p2(n[1]) + '-01' }; };
MF.mesAdd = function (k, n) { var a = k.split('-'); var d = new Date(+a[0], +a[1] - 1 + n, 1); return MF.mesKey(d); };
MF.mesNome = function (k) { var a = k.split('-'); var t = new Date(+a[0], +a[1] - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };
MF.norm = function (t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); };
MF.hash = function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
MF.ago = function (iso) {
  var d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : 'há ' + d + ' dias';
};

/* ───────── avisos e janelas ───────── */
MF.toast = function (msg, ms) {
  MF.$$('.toast').forEach(function (e) { e.remove(); });
  var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t);
  setTimeout(function () { t.remove(); }, ms || 2800);
};
var sheets = [];
MF.sheet = function (html, opt) {
  var ov = document.createElement('div'); ov.className = 'ov';
  ov.innerHTML = '<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + html + '</div>';
  document.body.appendChild(ov);
  var rec = { el: ov, onclose: opt && opt.onclose };
  sheets.push(rec);
  var push = function () { try { history.pushState({ mfsheet: sheets.length }, '', location.href); } catch (e) {} };
  if (MF._skipPop) (MF._afterBack = MF._afterBack || []).push(push); else push();
  ov.addEventListener('mousedown', function (e) { if (e.target === ov) MF.closeSheet(); });
  return ov.firstChild;
};
MF.closeSheet = function (fromPop) {
  var r = sheets.pop(); if (!r) return;
  r.el.remove();
  if (r.onclose) { try { r.onclose(); } catch (e) {} }
  if (!fromPop) { MF._skipPop = true; try { history.back(); } catch (e) {} }
};
window.addEventListener('popstate', function () {
  if (MF._skipPop) { MF._skipPop = false; var q = MF._afterBack || []; MF._afterBack = []; q.forEach(function (f) { f(); }); return; }
  if (sheets.length) MF.closeSheet(true);
});
MF.confirmar = function (titulo, texto, rotulo, fn) {
  var sh = MF.sheet('<h3>' + esc(titulo) + '</h3><p class="mut" style="margin-bottom:14px">' + esc(texto) + '</p>' +
    '<div class="acts"><button class="btn sec" data-act="close">Cancelar</button><button class="btn bad" data-act="ok">' + esc(rotulo || 'Confirmar') + '</button></div>');
  sh.querySelector('[data-act=ok]').onclick = function () { MF.closeSheet(); fn(); };
};

/* ───────── eventos ───────── */
document.addEventListener('click', function (e) {
  var el = e.target.closest ? e.target.closest('[data-act]') : null;
  if (!el) return;
  var a = el.getAttribute('data-act');
  if (a === 'close') { MF.closeSheet(); return; }
  if (MF.acts[a]) { e.preventDefault(); MF.acts[a](el, e); }
});
document.addEventListener('input', function (e) { var el = e.target; var n = el.getAttribute && el.getAttribute('data-on'); if (n && MF.on[n]) MF.on[n](el, e); });
document.addEventListener('change', function (e) { var el = e.target; var n = el.getAttribute && el.getAttribute('data-ch'); if (n && MF.on[n]) MF.on[n](el, e); });
document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && sheets.length) MF.closeSheet(); });

/* ───────── acesso (login) ───────── */
function loginId(un) { return un.replace(/\./g, '-') + '@' + LOGIN_DOMAIN; }
var UNAME = /^[a-z0-9_.]{3,20}$/;
var authMode = 'login', authMsg = null;

function logoHTML() { return '<div class="logo"><i>MF</i><b>MY FINANCE</b></div>'; }
function showAuth(mode, msg) {
  authMode = mode || 'login'; authMsg = msg || null;
  var su = authMode === 'signup';
  $('#app').innerHTML = '<div class="auth">' + logoHTML() +
    '<h2>' + (su ? 'Criar acesso' : 'Entrar') + '</h2>' +
    '<p class="lead">' + (su ? 'Cada um tem o seu login. Depois vocês dois se juntam na mesma casa.' : 'As finanças de vocês dois num lugar só.') + '</p>' +
    (authMsg ? '<div class="note ' + (authMsg[0] === 'ok' ? 'ok' : 'bad') + '" role="alert" style="margin-bottom:14px">' + esc(authMsg[1]) + '</div>' : '') +
    '<form id="af" autocomplete="on">' +
    (su ? '<div class="fld"><label for="an">Seu nome</label><input id="an" type="text" maxlength="40" autocomplete="given-name" placeholder="Como quer ser chamado"></div>' : '') +
    '<div class="fld"><label for="au">Usuário</label><input id="au" type="text" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username" placeholder="ex.: lucas"></div>' +
    '<div class="fld"><label for="ap">Senha</label><input id="ap" type="password" autocomplete="' + (su ? 'new-password' : 'current-password') + '" placeholder="mínimo 6 caracteres"></div>' +
    (su ? '<div class="fld"><label for="ap2">Repita a senha</label><input id="ap2" type="password" autocomplete="new-password"></div>' : '') +
    '<button class="btn full" id="asub" type="submit">' + (su ? 'Criar acesso' : 'Entrar') + '</button></form>' +
    '<div style="text-align:center;margin-top:14px"><button class="linkbtn" data-act="auth-mode" data-v="' + (su ? 'login' : 'signup') + '">' +
    (su ? 'Já tenho acesso' : 'Primeiro acesso? Criar login') + '</button></div></div>';
}
function authErr(e) {
  var s = String((e && (e.message || e.error_description)) || e || '').toLowerCase();
  if (s.indexOf('invalid login') > -1) return 'Usuário ou senha incorretos.';
  if (s.indexOf('already') > -1 || s.indexOf('database error saving') > -1 || s.indexOf('em uso') > -1) return 'Esse usuário já existe. Escolha outro.';
  if (s.indexOf('not confirmed') > -1) return 'Conta aguardando ativação no servidor.';
  if (s.indexOf('rate limit') > -1 || s.indexOf('too many') > -1 || s.indexOf('security purposes') > -1) return 'Muitas tentativas. Espere um minuto.';
  if (s.indexOf('password') > -1) return 'Senha fraca: use pelo menos 6 caracteres.';
  if (s.indexOf('fetch') > -1 || s.indexOf('network') > -1) return 'Sem conexão. Confira a internet.';
  return 'Não deu certo. Tente de novo em instantes.';
}
MF.acts['auth-mode'] = function (el) { showAuth(el.getAttribute('data-v')); };
document.addEventListener('submit', function (e) {
  if (!e.target || e.target.id !== 'af') return;
  e.preventDefault();
  var v = function (id) { var x = $('#' + id); return x ? x.value : ''; };
  var un = v('au').trim().replace(/^@/, '').toLowerCase(), pw = v('ap'), su = authMode === 'signup', nome = v('an').trim().slice(0, 40);
  function fail(t) { authMsg = ['err', t]; showAuth(authMode, authMsg); $('#au').value = un; }
  if (!UNAME.test(un)) return fail('Usuário: 3 a 20 caracteres, só letras minúsculas, números, ponto e _.');
  if (pw.length < 6) return fail('A senha precisa de pelo menos 6 caracteres.');
  if (su && pw !== v('ap2')) return fail('As senhas não são iguais.');
  if (su && !nome) return fail('Diga seu nome.');
  var b = $('#asub'); b.disabled = true; b.textContent = 'Aguarde…';
  var p;
  if (!su) p = S.sb.auth.signInWithPassword({ email: loginId(un), password: pw }).then(function (r) { if (r.error) throw r.error; return afterLogin(r.data.user); });
  else p = S.sb.rpc('username_available', { u: un }).then(function (r) {
    if (r && r.data === false) throw { message: 'em uso' };
    return S.sb.auth.signUp({ email: loginId(un), password: pw, options: { data: { name: nome, username: un, private: true } } });
  }).then(function (r) {
    if (r.error) throw r.error;
    if (r.data.user && r.data.user.identities && r.data.user.identities.length === 0) throw { message: 'already' };
    if (!r.data.session) { authMode = 'login'; return fail('Acesso criado, mas o servidor pede confirmação. Avise quem administra.'); }
    S.nomeInicial = nome;
    return afterLogin(r.data.user);
  });
  p.catch(function (err) { fail(authErr(err)); });
});
MF.acts.sair = function () {
  MF.confirmar('Sair do MY FINANCE?', 'Você vai precisar entrar de novo com usuário e senha.', 'Sair', function () {
    S.sb.auth.signOut().then(function () { location.hash = ''; location.reload(); });
  });
};

/* ───────── casa: criar ou entrar com convite ───────── */
function showGate(msg) {
  $('#app').innerHTML = '<div class="auth">' + logoHTML() +
    '<h2>Falta juntar vocês dois</h2><p class="lead">Uma pessoa cria a casa e passa o código de convite para a outra.</p>' +
    (msg ? '<div class="note bad" role="alert" style="margin-bottom:14px">' + esc(msg) + '</div>' : '') +
    '<div class="card" style="margin-bottom:14px"><h2>Entrar com convite</h2>' +
    '<div class="fld"><label for="gn2">Seu nome</label><input id="gn2" type="text" maxlength="40" value="' + esc(S.nomeInicial || '') + '"></div>' +
    '<div class="fld"><label for="gc">Código</label><input id="gc" type="text" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="10 letras e números"></div>' +
    '<button class="btn full" data-act="entrar-casa">Entrar na casa</button></div>' +
    '<div class="card"><h2>Criar a casa (primeira pessoa)</h2>' +
    '<div class="fld"><label for="gn">Seu nome</label><input id="gn" type="text" maxlength="40" value="' + esc(S.nomeInicial || '') + '"></div>' +
    '<div class="fld"><label for="gcn">Nome da casa</label><input id="gcn" type="text" maxlength="60" placeholder="ex.: Casa Silva"></div>' +
    '<button class="btn sec full" data-act="criar-casa">Criar casa</button></div>' +
    '<div style="text-align:center;margin-top:14px"><button class="linkbtn" data-act="sair">Sair</button></div></div>';
}
var ERRO_CASA = { privado: 'A casa já foi criada. Peça o código de convite para quem criou.', codigo: 'Código não confere ou já foi usado. Peça um novo.', cheia: 'Essa casa já tem duas pessoas.', nome: 'Diga seu nome.', ja_tem_casa: 'Você já está numa casa.' };
MF.acts['criar-casa'] = function () {
  var nome = $('#gn').value.trim(), casa = $('#gcn').value.trim();
  if (!nome) return showGate('Diga seu nome.');
  S.sb.rpc('mf_criar_casa', { p_nome_casa: casa, p_meu_nome: nome }).then(function (r) {
    if (r.error) return showGate('Não foi possível criar a casa. Rodaram o SQL do MY FINANCE no Supabase?');
    if (!r.data.ok) return showGate(ERRO_CASA[r.data.erro] || 'Não foi possível criar a casa.');
    S.conviteNovo = r.data.convite; return boot();
  });
};
MF.acts['entrar-casa'] = function () {
  var nome = $('#gn2').value.trim(), cod = $('#gc').value.trim();
  if (!nome || !cod) return showGate('Preencha seu nome e o código.');
  S.sb.rpc('mf_entrar_casa', { p_codigo: cod, p_meu_nome: nome }).then(function (r) {
    if (r.error) return showGate('Não foi possível entrar. Rodaram o SQL do MY FINANCE no Supabase?');
    if (!r.data.ok) return showGate(ERRO_CASA[r.data.erro] || 'Não foi possível entrar.');
    return boot();
  });
};

function showSetup() {
  $('#app').innerHTML = '<div class="auth">' + logoHTML() + '<h2>Falta preparar o banco</h2>' +
    '<p class="lead">O app está no ar, mas o banco ainda não tem as tabelas do MY FINANCE. Rode o arquivo <b>supabase/mf_schema.sql</b> no SQL Editor do Supabase e recarregue esta página.</p>' +
    '<button class="btn full" onclick="location.reload()">Recarregar</button></div>';
}

/* ───────── dados ───────── */
function semTabela(err) { var s = String(err && (err.message || err.code) || ''); return /mf_|42P01|PGRST205|schema cache/i.test(s) && /does not exist|not find|42P01|PGRST205/i.test(s); }
MF.carregarBase = function () {
  var sb = S.sb;
  return Promise.all([
    sb.from('mf_casa').select('*').limit(1),
    sb.from('mf_membro').select('*'),
    sb.from('mf_conta').select('*').order('criada_em'),
    sb.from('mf_categoria').select('*').order('nome'),
    sb.from('mf_conta_saldo').select('*'),
    sb.from('mf_orcamento').select('*'),
    sb.from('mf_regra').select('padrao,categoria_id'),
    sb.from('mf_recorrente').select('*').order('descricao'),
    sb.from('mf_meta').select('*').order('criada_em'),
    sb.from('mf_meta_aporte').select('*').order('data')
  ]).then(function (r) {
    for (var i = 0; i < r.length; i++) if (r[i].error) { var e = new Error(r[i].error.message); e.raw = r[i].error; throw e; }
    S.casa = (r[0].data || [])[0] || {}; S.membros = r[1].data || [];
    S.contas = r[2].data || []; S.cats = r[3].data || [];
    S.saldos = {}; (r[4].data || []).forEach(function (x) { S.saldos[x.conta_id] = Number(x.saldo); });
    S.orc = {}; (r[5].data || []).forEach(function (x) { S.orc[x.categoria_id] = Number(x.limite); });
    S.regras = r[6].data || []; S.recs = r[7].data || []; S.metas = r[8].data || []; S.aportes = r[9].data || [];
    S.catById = {}; S.cats.forEach(function (c) { S.catById[c.id] = c; });
    S.contaById = {}; S.contas.forEach(function (c) { S.contaById[c.id] = c; });
    S.membroById = {}; S.membros.forEach(function (m) { S.membroById[m.user_id] = m; });
  });
};
MF.carregarMes = function (k) {
  S.mes = k || S.mes; var rg = MF.mesRange(S.mes);
  return S.sb.from('mf_lancamento').select('*').gte('data', rg.ini).lt('data', rg.fim)
    .order('data', { ascending: false }).order('criado_em', { ascending: false }).limit(3000)
    .then(function (r) { if (r.error) throw r.error; S.lancs = r.data || []; });
};
MF.recarregar = function () { return Promise.all([MF.carregarBase(), MF.carregarMes()]).then(function () { MF.render(); }); };
MF.catsDe = function (tipo) { return S.cats.filter(function (c) { return c.tipo === tipo && !c.arquivada; }); };
MF.contasAtivas = function () { return S.contas.filter(function (c) { return !c.arquivada; }); };
MF.nomePessoa = function (uid) { var m = S.membroById && S.membroById[uid]; return m ? m.nome : ''; };
/* sugere categoria pelas regras que o app já aprendeu (mesma lógica do servidor) */
MF.sugerirCat = function (desc) {
  var d = MF.norm(desc), best = null;
  S.regras.forEach(function (r) {
    var p = String(r.padrao).replace(/[^a-z0-9 ]/g, '');
    if (p && new RegExp('(^|[^a-z0-9])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(d) && (!best || p.length > best.p.length)) best = { p: p, id: r.categoria_id };
  });
  return best && S.catById[best.id] ? best.id : null;
};

/* ───────── casca do app e rotas ───────── */
var ICON = {
  inicio: '<svg viewBox="0 0 24 24"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg>',
  gastos: '<svg viewBox="0 0 24 24"><path d="M4 6h16M4 12h16M4 18h10"/></svg>',
  mercado: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 11h10.2L20 7H6.2"/><circle cx="9" cy="19.5" r="1.4"/><circle cx="17" cy="19.5" r="1.4"/></svg>',
  extrato: '<svg viewBox="0 0 24 24"><path d="M12 3v12m0 0l-4-4m4 4l4-4"/><path d="M4 17v3h16v-3"/></svg>',
  mais: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/></svg>'
};
MF.tabs = [
  { id: 'inicio', nome: 'Início' }, { id: 'gastos', nome: 'Gastos' }, { id: 'mais', nome: 'Mais' }
];
MF.rota = function () { var h = (location.hash || '#inicio').replace(/^#/, '').split('/'); return { tab: h[0] || 'inicio', sub: h.slice(1) }; };
MF.render = function () {
  var r = MF.rota(); if (!MF.views[r.tab]) { r = { tab: 'inicio', sub: [] }; }
  var v = MF.views[r.tab](r.sub) || {};
  var comMes = v.mes !== false;
  $('#app').innerHTML =
    '<header class="top"><h1>' + esc(v.titulo || 'MY FINANCE') + '</h1>' +
    (comMes ? '<div class="mes"><button data-act="mes-ant" aria-label="Mês anterior">‹</button><span>' + esc(MF.mesNome(S.mes)) + '</span><button data-act="mes-prox" aria-label="Próximo mês">›</button></div>' : '') +
    (v.topo || '') + '</header><main id="view">' + (v.html || '') + '</main>' +
    (v.semFab ? '' : '<button class="fab" data-act="novo" aria-label="Novo lançamento">+</button>') +
    '<nav class="nav"><div>' + MF.tabs.map(function (t) {
      return '<a href="#' + t.id + '" class="' + (t.id === r.tab ? 'on' : '') + '">' + (ICON[t.id] || '') + t.nome + '</a>';
    }).join('') + '</div></nav>';
  if (v.depois) v.depois();
  window.scrollTo(0, v.keepScroll ? window.scrollY : 0);
};
MF.acts['mes-ant'] = function () { MF.carregarMes(MF.mesAdd(S.mes, -1)).then(MF.render).catch(erroGeral); };
MF.acts['mes-prox'] = function () { MF.carregarMes(MF.mesAdd(S.mes, 1)).then(MF.render).catch(erroGeral); };
window.addEventListener('hashchange', function () { if (S.pronto) { while (sheets.length) { var r = sheets.pop(); r.el.remove(); } MF.render(); } });
function erroGeral(e) { console.error(e); MF.toast('Algo falhou: ' + ((e && e.message) || 'tente de novo')); }
MF.erro = erroGeral;

/* ───────── início ───────── */
function afterLogin(user) {
  S.user = user; if (!S.nomeInicial) S.nomeInicial = (user.user_metadata && user.user_metadata.name) || '';
  return S.sb.from('mf_membro').select('user_id').eq('user_id', user.id).limit(1).then(function (r) {
    if (r.error) { if (semTabela(r.error)) return showSetup(); throw r.error; }
    if (!r.data || !r.data.length) return showGate();
    return boot();
  }).catch(function (e) { console.error(e); showAuth('login', ['err', authErr(e)]); });
}
function boot() {
  return MF.carregarBase().then(function () {
    S.mes = S.mes || MF.mesKey(new Date());
    return Promise.all([MF.carregarMes(), S.sb.rpc('mf_gerar_recorrentes')]);
  }).then(function () {
    S.pronto = true;
    if (MF.depoisDeBoot) MF.depoisDeBoot();
    return MF.carregarMes();
  }).then(function () {
    if (!location.hash) { try { history.replaceState(null, '', '#inicio'); } catch (e) {} }
    MF.render();
    if (S.conviteNovo) { var c = S.conviteNovo; S.conviteNovo = null; MF.mostrarConvite(c); }
  }).catch(function (e) {
    if (semTabela(e.raw || e)) return showSetup();
    console.error(e); $('#app').innerHTML = '<div class="auth">' + logoHTML() + '<h2>Não consegui carregar</h2><p class="lead">' + esc(e.message || '') + '</p><button class="btn full" onclick="location.reload()">Tentar de novo</button></div>';
  });
}
MF.mostrarConvite = function (cod) {
  MF.sheet('<h3>Convite para sua esposa</h3><p class="mut" style="margin-bottom:12px">Ela cria o próprio login, escolhe "Entrar com convite" e digita este código. Ele vale uma vez só.</p>' +
    '<div class="codigo">' + esc(cod) + '</div><div class="acts" style="margin-top:14px"><button class="btn sec" data-act="copiar" data-v="' + esc(cod) + '">Copiar</button><button class="btn" data-act="close">Pronto</button></div>');
};
MF.acts.copiar = function (el) {
  var v = el.getAttribute('data-v');
  (navigator.clipboard ? navigator.clipboard.writeText(v) : Promise.reject()).then(function () { MF.toast('Copiado'); }, function () { MF.toast('Selecione o código e copie'); });
};

MF.iniciar = function () {
  if (!window.supabase) { $('#app').innerHTML = '<div class="auth"><h2>Sem conexão com o servidor</h2></div>'; return; }
  S.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  S.sb.auth.getSession().then(function (r) {
    var u = r.data && r.data.session && r.data.session.user;
    if (u) return afterLogin(u);
    showAuth('login');
  });
  S.sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT' && S.pronto) { S.pronto = false; showAuth('login'); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function () {});
};
MF.showAuth = showAuth;
})();
