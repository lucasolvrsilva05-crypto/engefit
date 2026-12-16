/* MY FINANCE · telas: início, gastos, novo lançamento, contas, categorias, orçamento, fixos, metas, ajustes. */
(function () {
'use strict';
var MF = window.MF, S = MF.S, esc = MF.esc, money = MF.money, $ = MF.$;
var CORES = ['#0e8a68', '#5b7fd6', '#e5794a', '#d6a73a', '#8b6bd6', '#d65b7a', '#4aa3c7', '#7a9a3f', '#c05bd6', '#a57a4a'];

/* ───────── cálculos do mês ───────── */
MF.calc = function () {
  var rec = 0, desp = 0, prevRec = 0, prevDesp = 0, porCat = {}, semCat = 0;
  S.lancs.forEach(function (l) {
    if (l.tipo === 'transferencia') return;
    var c = S.catById[l.categoria_id]; if (c && c.fora_do_orcamento) return;
    var v = Number(l.valor);
    if (l.status === 'previsto') { if (l.tipo === 'receita') prevRec += v; else prevDesp += v; return; }
    if (l.tipo === 'receita') rec += v;
    else { desp += v; var k = l.categoria_id || '_sem'; porCat[k] = (porCat[k] || 0) + v; if (!l.categoria_id) semCat++; }
  });
  var lista = Object.keys(porCat).map(function (k) { return { id: k, total: porCat[k], cat: S.catById[k] }; }).sort(function (a, b) { return b.total - a.total; });
  return { rec: rec, desp: desp, prevRec: prevRec, prevDesp: prevDesp, porCat: porCat, lista: lista, semCat: semCat };
};
function saldoTotal() {
  var s = 0, cartoes = 0;
  MF.contasAtivas().forEach(function (c) { var v = S.saldos[c.id] || 0; if (c.tipo === 'cartao') cartoes += v; else s += v; });
  return { contas: s, cartoes: cartoes };
}
function donut(lista, total) {
  if (!lista.length || total <= 0) return '';
  var top = lista.slice(0, 6), resto = lista.slice(6).reduce(function (a, x) { return a + x.total; }, 0);
  var segs = top.map(function (x, i) { return { nome: x.cat ? x.cat.nome : 'Sem categoria', ico: x.cat ? x.cat.icone : '?', total: x.total, cor: x.cat ? x.cat.cor : '#8892a6' }; });
  if (resto > 0) segs.push({ nome: 'Outras', ico: '', total: resto, cor: '#aab2bd' });
  var C = 2 * Math.PI * 40, off = 0, arcs = '';
  segs.forEach(function (s) { var d = s.total / total * C; arcs += '<circle r="40" cx="60" cy="60" fill="none" stroke="' + s.cor + '" stroke-width="18" stroke-dasharray="' + d.toFixed(2) + ' ' + (C - d).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) + '" transform="rotate(-90 60 60)"/>'; off += d; });
  return '<div class="donut"><svg viewBox="0 0 120 120" role="img" aria-label="Gastos por categoria">' + arcs + '</svg><div class="leg">' +
    segs.map(function (s) { return '<div><i style="background:' + s.cor + '"></i><span>' + esc(s.nome) + '</span><b class="num">' + Math.round(s.total / total * 100) + '%</b></div>'; }).join('') + '</div></div>';
}
function linhaLanc(l, opt) {
  var c = S.catById[l.categoria_id], t = l.tipo, conta = S.contaById[l.conta_id];
  var ico = t === 'transferencia' ? '🔁' : c ? c.icone : '❔';
  var sinal = t === 'receita' ? '+' : t === 'despesa' ? '−' : '';
  var cls = t === 'receita' ? 'pos' : t === 'despesa' ? '' : 'mut';
  var quem = MF.nomePessoa(l.pago_por);
  var sub = [c ? c.nome : (t === 'transferencia' ? 'Transferência' : null), conta ? conta.nome : '', S.membros.length > 1 && quem ? quem : ''].filter(Boolean).join(' · ');
  if (l.parcela_total) sub += ' · ' + l.parcela_n + '/' + l.parcela_total;
  var semc = t === 'despesa' && !l.categoria_id;
  return '<button class="item' + (l.status === 'previsto' ? ' prev' : '') + '" data-act="editar" data-id="' + l.id + '">' +
    '<span class="ico">' + ico + '</span><span class="grow"><span class="t" style="display:block">' + esc(l.descricao || (c ? c.nome : 'Sem descrição')) + '</span>' +
    '<span class="s" style="display:block">' + (semc ? '<span class="tag warn">Sem categoria</span> ' : '') + (l.status === 'previsto' ? '<span class="tag">previsto</span> ' : '') + esc(sub) + '</span></span>' +
    '<span class="num bold ' + cls + '">' + sinal + ' ' + MF.moneyAbs(l.valor) + '</span></button>' +
    (opt && opt.dia ? '' : '');
}

/* ───────── INÍCIO ───────── */
MF.views.inicio = function () {
  var k = MF.calc(), sd = saldoTotal(), hoje = MF.hoje();
  var res = k.rec - k.desp;
  var h = '<section class="card hero"><div class="lbl">Saldo em contas</div><div class="big num">' + money(sd.contas) + '</div>' +
    '<div class="sub"><div>Cartões a pagar<b class="num">' + money(Math.abs(Math.min(sd.cartoes, 0))) + '</b></div>' +
    '<div>Previsto no mês<b class="num">' + money(k.prevRec - k.prevDesp) + '</b></div></div></section>';
  h += '<div class="grid2"><div class="kpi"><div class="l">Entrou</div><div class="v num pos">' + money(k.rec) + '</div></div>' +
    '<div class="kpi"><div class="l">Saiu</div><div class="v num">' + money(k.desp) + '</div></div></div>';
  h += '<div class="kpi"><div class="l">Sobrou no mês</div><div class="v num ' + (res < 0 ? 'neg' : 'pos') + '">' + money(res) + '</div></div>';
  if (k.semCat) h += '<button class="note" style="text-align:left" data-act="filtro" data-v="semcat">' + k.semCat + (k.semCat > 1 ? ' gastos estão' : ' gasto está') + ' sem categoria. Toque para organizar.</button>';
  if (S.extraInicio) h += S.extraInicio();
  var orc = Object.keys(S.orc).map(function (id) { var c = S.catById[id]; if (!c) return null; var g = k.porCat[id] || 0; return { c: c, lim: S.orc[id], g: g, p: S.orc[id] ? g / S.orc[id] : 0 }; }).filter(Boolean).sort(function (a, b) { return b.p - a.p; });
  if (orc.length) {
    h += '<section class="card"><h2>Orçamento do mês</h2>' + orc.slice(0, 5).map(function (o) {
      var cl = o.p >= 1 ? 'bad' : o.p >= .8 ? 'warn' : '';
      return '<div style="margin-bottom:12px"><div class="row sm" style="margin-bottom:5px"><span class="grow bold">' + o.c.icone + ' ' + esc(o.c.nome) + '</span><span class="num mut">' + money(o.g) + ' / ' + money(o.lim) + '</span></div>' +
        '<div class="bar ' + cl + '"><i style="width:' + Math.min(100, Math.round(o.p * 100)) + '%"></i></div>' +
        (o.p >= 1 ? '<div class="xs neg" style="margin-top:3px">Passou ' + money(o.g - o.lim) + '</div>' : o.p >= .8 ? '<div class="xs" style="margin-top:3px;color:var(--warn)">Já usou ' + Math.round(o.p * 100) + '%</div>' : '') + '</div>';
    }).join('') + '<a class="btn ghost" href="#mais/orcamento">Ajustar limites</a></section>';
  }
  if (k.desp > 0) h += '<section class="card"><h2>Para onde foi o dinheiro</h2>' + donut(k.lista, k.desp) + '</section>';
  var prox = S.lancs.filter(function (l) { return l.status === 'previsto' && l.data >= hoje; }).sort(function (a, b) { return a.data < b.data ? -1 : 1; }).slice(0, 4);
  if (prox.length) h += '<section class="card"><h2>Próximos</h2>' + prox.map(function (l) { return '<div class="item"><span class="ico">' + (S.catById[l.categoria_id] ? S.catById[l.categoria_id].icone : '🗓️') + '</span><span class="grow"><span class="t" style="display:block">' + esc(l.descricao) + '</span><span class="s">' + MF.dataCurta(l.data) + '</span></span><span class="num bold ' + (l.tipo === 'receita' ? 'pos' : '') + '">' + money(l.valor) + '</span></div>'; }).join('') + '</section>';
  var rec = S.lancs.filter(function (l) { return l.status !== 'previsto'; }).slice(0, 6);
  h += '<section class="card"><h2>Últimos lançamentos</h2>' + (rec.length ? rec.map(function (l) { return linhaLanc(l); }).join('') + '<a class="btn ghost" href="#gastos">Ver todos</a>' :
    '<div class="empty"><b>Nada lançado neste mês</b>Toque no + para o primeiro gasto ou receita.</div>') + '</section>';
  return { titulo: 'MY FINANCE', html: h };
};

/* ───────── GASTOS ───────── */
S.filtro = S.filtro || { q: '', tipo: 'todos', conta: '' };
MF.views.gastos = function () {
  var f = S.filtro;
  var h = '<div class="fld" style="margin:0"><input type="search" id="fq" data-on="fq" placeholder="Buscar descrição" value="' + esc(f.q) + '"></div>' +
    '<div class="chips">' + [['todos', 'Tudo'], ['despesa', 'Saídas'], ['receita', 'Entradas'], ['semcat', 'Sem categoria'], ['previsto', 'Previstos']].map(function (c) {
      return '<button class="chip' + (f.tipo === c[0] ? ' on' : '') + '" data-act="filtro" data-v="' + c[0] + '">' + c[1] + '</button>'; }).join('') + '</div>';
  if (MF.contasAtivas().length > 1) h += '<div class="fld" style="margin:0"><select data-ch="fconta"><option value="">Todas as contas</option>' + MF.contasAtivas().map(function (c) { return '<option value="' + c.id + '"' + (f.conta === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('') + '</select></div>';
  h += '<div id="glista">' + listaGastos() + '</div>';
  return { titulo: 'Gastos', html: h };
};
function listaGastos() {
  var f = S.filtro, q = MF.norm(f.q);
  var ls = S.lancs.filter(function (l) {
    if (f.conta && l.conta_id !== f.conta && l.conta_destino_id !== f.conta) return false;
    if (f.tipo === 'despesa' && l.tipo !== 'despesa') return false;
    if (f.tipo === 'receita' && l.tipo !== 'receita') return false;
    if (f.tipo === 'semcat' && !(l.tipo !== 'transferencia' && !l.categoria_id)) return false;
    if (f.tipo === 'previsto' && l.status !== 'previsto') return false;
    if (q && MF.norm(l.descricao + ' ' + ((S.catById[l.categoria_id] || {}).nome || '')).indexOf(q) < 0) return false;
    return true;
  });
  if (!ls.length) return '<div class="empty"><b>Nenhum lançamento</b>Mude o filtro ou toque no + para adicionar.</div>';
  var out = '', dia = '', tot = 0;
  ls.forEach(function (l) {
    if (l.data !== dia) { dia = l.data; out += '<div class="dia">' + MF.dataCurta(dia) + '</div>'; }
    out += linhaLanc(l);
  });
  return '<section class="card" style="padding-top:4px">' + out + '</section>';
}
MF.acts.filtro = function (el) { S.filtro.tipo = el.getAttribute('data-v'); if (MF.rota().tab !== 'gastos') location.hash = '#gastos'; else MF.render(); };
MF.on.fq = function (el) { S.filtro.q = el.value; var g = $('#glista'); if (g) g.innerHTML = listaGastos(); };
MF.on.fconta = function (el) { S.filtro.conta = el.value; MF.render(); };

/* ───────── NOVO / EDITAR LANÇAMENTO ───────── */
var F = null;
function catsGrid(tipo, sel) {
  if (tipo === 'transferencia') return '';
  return '<div class="fld"><label>Categoria</label><div class="catgrid">' + MF.catsDe(tipo).filter(function (c) { return !c.fora_do_orcamento || tipo === 'despesa'; }).map(function (c) {
    return '<button type="button" class="cat' + (sel === c.id ? ' on' : '') + '" data-act="f-cat" data-id="' + c.id + '"><span>' + c.icone + '</span>' + esc(c.nome) + '</button>'; }).join('') + '</div></div>';
}
function contaOpts(sel, ignorar) {
  return MF.contasAtivas().filter(function (c) { return c.id !== ignorar; }).map(function (c) { return '<option value="' + c.id + '"' + (sel === c.id ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('');
}
MF.abrirForm = function (l, pre) {
  pre = pre || {};
  var novo = !l; l = l || {};
  F = { id: l.id || null, tipo: l.tipo || pre.tipo || 'despesa', cat: l.categoria_id || null, catManual: !!l.categoria_id, nota: l.nota_id || null, grupo: l.parcela_grupo || null };
  var contas = MF.contasAtivas();
  if (!contas.length) { MF.toast('Crie uma conta primeiro (Mais > Contas)'); return; }
  var contaSel = l.conta_id || pre.conta_id || S.ultimaConta || (contas.filter(function (c) { return c.tipo !== 'cartao'; })[0] || contas[0]).id;
  var h = '<h3>' + (novo ? 'Novo lançamento' : 'Editar lançamento') + '</h3>' +
    '<div class="seg" id="f-seg">' + [['despesa', 'Saída'], ['receita', 'Entrada'], ['transferencia', 'Transferência']].map(function (t) {
      return '<button type="button" data-act="f-tipo" data-v="' + t[0] + '" class="' + (F.tipo === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</div>' +
    '<div class="fld"><input id="f-valor" class="valor" type="text" inputmode="decimal" placeholder="0,00" autocomplete="off" value="' + (l.valor ? String(l.valor).replace('.', ',') : '') + '"></div>' +
    '<div class="fld"><label for="f-desc">Descrição</label><input id="f-desc" type="text" maxlength="160" data-on="f-desc" placeholder="Ex.: Mercado da semana" value="' + esc(l.descricao || pre.descricao || '') + '"></div>' +
    '<div id="f-cats">' + catsGrid(F.tipo, F.cat) + '</div>' +
    '<div class="fld"><label for="f-conta">' + (F.tipo === 'transferencia' ? 'Sai da conta' : 'Conta ou cartão') + '</label><select id="f-conta">' + contaOpts(contaSel) + '</select></div>' +
    '<div class="fld" id="f-destw" ' + (F.tipo === 'transferencia' ? '' : 'hidden') + '><label for="f-dest">Vai para</label><select id="f-dest">' + contaOpts(l.conta_destino_id, contaSel) + '</select></div>' +
    '<div class="fld"><label for="f-data">Data</label><input id="f-data" type="date" value="' + (l.data || pre.data || MF.hoje()) + '"></div>';
  if (S.membros.length > 1) h += '<div class="fld"><label for="f-pago">Quem pagou</label><select id="f-pago">' + S.membros.map(function (m) { return '<option value="' + m.user_id + '"' + ((l.pago_por || S.user.id) === m.user_id ? ' selected' : '') + '>' + esc(m.nome) + '</option>'; }).join('') + '</select></div>';
  h += '<div class="fld"><label class="row" style="font-weight:600;font-size:14px;color:var(--ink)"><input type="checkbox" id="f-prev" style="width:20px;height:20px"' + (l.status === 'previsto' ? ' checked' : '') + '> Ainda vai acontecer (previsto)</label></div>';
  if (novo) h += '<div class="fld"><label for="f-rep">Repetir</label><select id="f-rep" data-ch="f-rep"><option value="">Só desta vez</option><option value="mensal"' + (pre.rep === 'mensal' ? ' selected' : '') + '>Todo mês (conta fixa)</option><option value="parcelar">Parcelado</option></select></div>' +
    '<div class="fld" id="f-nw" hidden><label for="f-n">Em quantas parcelas? (o valor acima é o total)</label><input id="f-n" type="text" inputmode="numeric" value="3"></div>';
  h += '<div class="acts">' + (!novo ? '<button class="btn bad" data-act="f-del" style="flex:0 0 auto">Excluir</button>' : '') + '<button class="btn" data-act="f-salvar">Salvar</button></div>';
  if (F.nota && MF.acts['nota-ver']) h += '<div style="margin-top:10px"><button class="btn sec full" data-act="nota-ver" data-id="' + F.nota + '">Ver itens da nota fiscal</button></div>';
  MF.sheet(h);
  if (novo) setTimeout(function () { var v = $('#f-valor'); if (v) v.focus(); }, 250);
};
MF.acts.novo = function () { MF.abrirForm(null); };
MF.acts.editar = function (el, ev) {
  var id = el.getAttribute('data-id'); var l = S.lancs.filter(function (x) { return x.id === id; })[0]; if (!l) return;
  if (ev && ev.target.closest && ev.target.closest('.tag.warn') && !l.categoria_id && l.tipo !== 'transferencia') { MF.categorizarRapido(id); return; }
  MF.abrirForm(l);
};
MF.acts['f-tipo'] = function (el) {
  F.tipo = el.getAttribute('data-v'); F.cat = null; F.catManual = false;
  MF.$$('#f-seg button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === F.tipo); });
  $('#f-cats').innerHTML = catsGrid(F.tipo, null);
  $('#f-destw').hidden = F.tipo !== 'transferencia';
  var rep = $('#f-rep'); if (rep) { MF.$$('#f-rep option').forEach(function (o) { if (o.value === 'parcelar') o.hidden = F.tipo !== 'despesa'; }); if (F.tipo === 'transferencia') rep.value = ''; }
};
MF.acts['f-cat'] = function (el) {
  var id = el.getAttribute('data-id');
  F.cat = (id === F.cat && F.catManual) ? null : id; F.catManual = true;   /* tocar na categoria sugerida confirma; tocar de novo desmarca */
  MF.$$('#f-cats .cat').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-id') === F.cat); });
};
MF.on['f-desc'] = function (el) {
  if (F && !F.catManual && F.tipo === 'despesa') {
    var id = MF.sugerirCat(el.value);
    if (id !== F.cat) { F.cat = id; MF.$$('#f-cats .cat').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-id') === F.cat); }); }
  }
};
MF.on['f-rep'] = function (el) { $('#f-nw').hidden = el.value !== 'parcelar'; };
MF.acts['f-salvar'] = function (el) {
  var valor = MF.round2(MF.num($('#f-valor').value));
  if (!(valor > 0)) { MF.toast('Digite o valor'); $('#f-valor').focus(); return; }
  var conta = $('#f-conta').value, data = $('#f-data').value, desc = $('#f-desc').value.trim();
  if (!data) { MF.toast('Escolha a data'); return; }
  var dest = F.tipo === 'transferencia' ? $('#f-dest').value : null;
  if (F.tipo === 'transferencia' && (!dest || dest === conta)) { MF.toast('Escolha outra conta de destino'); return; }
  if (!desc && F.cat) desc = (S.catById[F.cat] || {}).nome || '';
  if (!desc && F.tipo === 'transferencia') desc = 'Transferência';
  var pago = $('#f-pago') ? $('#f-pago').value : S.user.id;
  var prev = $('#f-prev').checked; S.ultimaConta = conta;
  var row = { conta_id: conta, conta_destino_id: dest, tipo: F.tipo, valor: valor, data: data, descricao: desc, categoria_id: F.tipo === 'transferencia' ? null : F.cat, pago_por: pago, status: prev ? 'previsto' : 'confirmado' };
  el.disabled = true;
  var sb = S.sb, rep = $('#f-rep') ? $('#f-rep').value : '', p;
  if (F.id) p = sb.from('mf_lancamento').update(row).eq('id', F.id).then(function (r) { if (r.error) throw r.error; return F.cat && desc && F.catManual ? sb.rpc('mf_categorizar', { p_lanc: F.id, p_cat: F.cat, p_similares: false }) : null; });
  else if (rep === 'parcelar') {
    var n = parseInt($('#f-n').value, 10); if (!(n >= 2 && n <= 60)) { MF.toast('Parcelas: de 2 a 60'); el.disabled = false; return; }
    p = sb.rpc('mf_parcelar', { p_conta: conta, p_descricao: desc, p_total: valor, p_n: n, p_primeira: data, p_categoria: row.categoria_id }).then(function (r) { if (r.error || !r.data.ok) throw r.error || new Error('parcelas'); });
  } else if (rep === 'mensal') {
    p = sb.from('mf_recorrente').insert({ descricao: desc || 'Conta fixa', tipo: F.tipo, valor: valor, conta_id: conta, categoria_id: row.categoria_id, frequencia: 'mensal', dia: MF.parseYmd(data).getDate(), proxima: data }).then(function (r) { if (r.error) throw r.error; return sb.rpc('mf_gerar_recorrentes'); });
  } else p = sb.from('mf_lancamento').insert(row).select('id').single().then(function (r) {
    if (r.error) throw r.error;
    return row.categoria_id && desc && F.tipo === 'despesa' ? sb.rpc('mf_categorizar', { p_lanc: r.data.id, p_cat: row.categoria_id, p_similares: false }) : null;
  });
  p.then(function () { MF.closeSheet(); return MF.recarregar(); }).then(function () { MF.toast('Salvo'); }).catch(function (e) { el.disabled = false; MF.erro(e); });
};
MF.acts['f-del'] = function () {
  var id = F.id, grupo = F.grupo;
  MF.confirmar('Excluir este lançamento?', grupo ? 'É uma parcela. Só esta parcela será apagada.' : 'Não dá para desfazer.', 'Excluir', function () {
    S.sb.from('mf_lancamento').delete().eq('id', id).then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).then(function () { MF.toast('Excluído'); }).catch(MF.erro);
  });
};
/* categorizar rápido na lista de “sem categoria” */
MF.categorizarRapido = function (id) {
  var l = S.lancs.filter(function (x) { return x.id === id; })[0]; if (!l) return;
  var sh = MF.sheet('<h3>Qual a categoria?</h3><p class="mut sm" style="margin-bottom:10px">' + esc(l.descricao) + ' · ' + money(l.valor) + '</p>' + catsGrid(l.tipo === 'receita' ? 'receita' : 'despesa', null));
  MF.$$('.cat', sh).forEach(function (b) { b.onclick = function () {
    S.sb.rpc('mf_categorizar', { p_lanc: id, p_cat: b.getAttribute('data-id'), p_similares: true }).then(function (r) {
      if (r.error || !r.data.ok) throw r.error || new Error('categoria');
      MF.closeSheet(); return MF.recarregar().then(function () { MF.toast(r.data.similares ? 'Pronto. Mais ' + r.data.similares + ' parecidos categorizados' : 'Categorizado'); });
    }).catch(MF.erro);
  }; });
};

/* ───────── MAIS ───────── */
MF.views.mais = function (sub) {
  var s = sub[0];
  if (s && SUB[s]) return SUB[s]();
  var item = function (h, ico, t, d) { return '<a class="item" href="#mais/' + h + '" style="text-decoration:none;color:inherit"><span class="ico">' + ico + '</span><span class="grow"><span class="t" style="display:block">' + t + '</span><span class="s">' + d + '</span></span><span class="mut">›</span></a>'; };
  var itens = [
    item('contas', '🏦', 'Contas e cartões', S.contas.filter(function (c) { return !c.arquivada; }).length + ' cadastradas'),
    item('categorias', '🏷️', 'Categorias', 'Organize como quiser'),
    item('orcamento', '🎯', 'Orçamento', Object.keys(S.orc).length ? Object.keys(S.orc).length + ' limites' : 'Defina limites por categoria'),
    item('fixos', '🔁', 'Fixos e parcelas', S.recs.filter(function (r) { return r.ativo; }).length + ' contas fixas'),
    item('metas', '🐷', 'Metas do casal', S.metas.filter(function (m) { return !m.concluida; }).length + ' em andamento'),
    item('ajustes', '⚙️', 'Ajustes', 'Casa, convite e conta')
  ];
  if (MF.maisExtra) itens = itens.concat(MF.maisExtra(item));
  return { titulo: 'Mais', mes: false, html: '<section class="card" style="padding-top:6px;padding-bottom:6px">' + itens.join('') + '</section>' };
};
var SUB = {};
function head(t) { return '<a href="#mais" class="btn ghost" style="padding:0 4px 0 0;min-height:30px">‹ Mais</a>'; }

/* contas */
SUB.contas = function () {
  var h = '<section class="card" style="padding-top:6px;padding-bottom:6px">' + (S.contas.length ? S.contas.map(function (c) {
    var sal = S.saldos[c.id] || 0, cart = c.tipo === 'cartao';
    return '<button class="item' + (c.arquivada ? ' prev' : '') + '" data-act="conta-ed" data-id="' + c.id + '"><span class="ico">' + (cart ? '💳' : c.tipo === 'carteira' ? '👛' : c.tipo === 'poupanca' ? '🐷' : c.tipo === 'investimento' ? '📈' : '🏦') + '</span>' +
      '<span class="grow"><span class="t" style="display:block">' + esc(c.nome) + (c.arquivada ? ' <span class="tag">arquivada</span>' : '') + '</span><span class="s">' + (cart ? 'Fatura em aberto' : esc(c.banco || c.tipo)) + '</span></span>' +
      '<span class="num bold ' + (sal < 0 ? 'neg' : '') + '">' + money(cart ? Math.abs(Math.min(sal, 0)) : sal) + '</span></button>'; }).join('') : '<div class="empty">Nenhuma conta</div>') +
    '</section><button class="btn full" data-act="conta-ed">+ Nova conta ou cartão</button>';
  return { titulo: 'Contas', mes: false, semFab: true, topo: '', html: head() + h };
};
MF.acts['conta-ed'] = function (el) {
  var id = el.getAttribute('data-id'), c = id ? S.contaById[id] : null;
  var h = '<h3>' + (c ? 'Editar conta' : 'Nova conta') + '</h3>' +
    '<div class="fld"><label for="c-nome">Nome</label><input id="c-nome" type="text" maxlength="40" placeholder="Ex.: Nubank conta" value="' + esc(c ? c.nome : '') + '"></div>' +
    '<div class="fld"><label for="c-tipo">Tipo</label><select id="c-tipo" data-ch="c-tipo">' + [['corrente', 'Conta corrente'], ['cartao', 'Cartão de crédito'], ['poupanca', 'Poupança'], ['carteira', 'Carteira (dinheiro)'], ['investimento', 'Investimento']].map(function (t) { return '<option value="' + t[0] + '"' + (c && c.tipo === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('') + '</select></div>' +
    '<div class="fld"><label for="c-banco">Banco (opcional)</label><input id="c-banco" type="text" maxlength="30" placeholder="Nubank, Itaú…" value="' + esc(c ? c.banco || '' : '') + '"></div>' +
    '<div class="fld" id="c-sw"><label for="c-saldo">Saldo de hoje</label><input id="c-saldo" type="text" inputmode="decimal" value="' + (c ? String(MF.round2(S.saldos[c.id] || 0)).replace('.', ',') : '0') + '"></div>' +
    '<div id="c-cw" hidden><div class="grid2"><div class="fld"><label for="c-fe">Fecha dia</label><input id="c-fe" type="text" inputmode="numeric" value="' + (c && c.dia_fechamento || '') + '"></div><div class="fld"><label for="c-ve">Vence dia</label><input id="c-ve" type="text" inputmode="numeric" value="' + (c && c.dia_vencimento || '') + '"></div></div></div>' +
    '<div class="acts">' + (c ? '<button class="btn sec" data-act="conta-arq" data-id="' + c.id + '" style="flex:0 0 auto">' + (c.arquivada ? 'Reativar' : 'Arquivar') + '</button>' : '') + '<button class="btn" data-act="conta-salvar" data-id="' + (c ? c.id : '') + '">Salvar</button></div>';
  MF.sheet(h); MF.on['c-tipo']($('#c-tipo'));
};
MF.on['c-tipo'] = function (el) { var cart = el.value === 'cartao'; $('#c-cw').hidden = !cart; $('#c-sw').hidden = cart; };
MF.acts['conta-salvar'] = function (el) {
  var id = el.getAttribute('data-id'), nome = $('#c-nome').value.trim(); if (!nome) { MF.toast('Dê um nome'); return; }
  var tipo = $('#c-tipo').value, digitado = MF.num($('#c-saldo').value);
  var row = { nome: nome, tipo: tipo, banco: $('#c-banco').value.trim() || null,
    dia_fechamento: tipo === 'cartao' ? (parseInt($('#c-fe').value, 10) || null) : null, dia_vencimento: tipo === 'cartao' ? (parseInt($('#c-ve').value, 10) || null) : null };
  if (tipo === 'cartao') row.saldo_inicial = 0;
  else if (!id) row.saldo_inicial = isNaN(digitado) ? 0 : MF.round2(digitado);
  else if (!isNaN(digitado)) row.saldo_inicial = MF.round2(Number((S.contaById[id] || {}).saldo_inicial || 0) + digitado - (S.saldos[id] || 0));   /* o saldo mostrado passa a ser o digitado */
  if (!id) row.dono = S.user.id;
  var q = id ? S.sb.from('mf_conta').update(row).eq('id', id) : S.sb.from('mf_conta').insert(row);
  q.then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).then(function () { MF.toast('Conta salva'); }).catch(MF.erro);
};
MF.acts['conta-arq'] = function (el) {
  var c = S.contaById[el.getAttribute('data-id')];
  S.sb.from('mf_conta').update({ arquivada: !c.arquivada }).eq('id', c.id).then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).catch(MF.erro);
};

/* categorias */
SUB.categorias = function () {
  var bloco = function (tipo, t) { return '<section class="card"><h2>' + t + '</h2><div class="catgrid">' + S.cats.filter(function (c) { return c.tipo === tipo; }).map(function (c) { return '<button class="cat' + (c.arquivada ? '' : '') + '" style="' + (c.arquivada ? 'opacity:.45' : '') + '" data-act="cat-ed" data-id="' + c.id + '"><span>' + c.icone + '</span>' + esc(c.nome) + '</button>'; }).join('') + '<button class="cat" data-act="cat-ed" data-tipo="' + tipo + '"><span>＋</span>Nova</button></div></section>'; };
  return { titulo: 'Categorias', mes: false, semFab: true, html: head() + bloco('despesa', 'Saídas') + bloco('receita', 'Entradas') + bloco('item', 'Itens do mercado') };
};
MF.acts['cat-ed'] = function (el) {
  var id = el.getAttribute('data-id'), c = id ? S.catById[id] : null, tipo = c ? c.tipo : el.getAttribute('data-tipo');
  MF.sheet('<h3>' + (c ? 'Editar categoria' : 'Nova categoria') + '</h3><div class="grid2"><div class="fld"><label for="k-ico">Ícone (emoji)</label><input id="k-ico" type="text" maxlength="4" value="' + esc(c ? c.icone : '🏷️') + '"></div>' +
    '<div class="fld"><label for="k-nome">Nome</label><input id="k-nome" type="text" maxlength="40" value="' + esc(c ? c.nome : '') + '"></div></div>' +
    '<div class="acts">' + (c ? '<button class="btn sec" data-act="cat-arq" data-id="' + c.id + '" style="flex:0 0 auto">' + (c.arquivada ? 'Reativar' : 'Ocultar') + '</button>' : '') + '<button class="btn" data-act="cat-salvar" data-id="' + (c ? c.id : '') + '" data-tipo="' + tipo + '">Salvar</button></div>');
};
MF.acts['cat-salvar'] = function (el) {
  var id = el.getAttribute('data-id'), nome = $('#k-nome').value.trim(); if (!nome) { MF.toast('Dê um nome'); return; }
  var row = { nome: nome, icone: $('#k-ico').value.trim() || '•' };
  var q = id ? S.sb.from('mf_categoria').update(row).eq('id', id) : S.sb.from('mf_categoria').insert(Object.assign({ tipo: el.getAttribute('data-tipo'), cor: CORES[Math.floor(Math.random() * CORES.length)] }, row));
  q.then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).catch(function (e) { MF.erro(String(e.message).indexOf('duplicate') > -1 ? new Error('Já existe uma categoria com esse nome') : e); });
};
MF.acts['cat-arq'] = function (el) { var c = S.catById[el.getAttribute('data-id')]; S.sb.from('mf_categoria').update({ arquivada: !c.arquivada }).eq('id', c.id).then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).catch(MF.erro); };

/* orçamento */
SUB.orcamento = function () {
  var k = MF.calc();
  var h = '<p class="mut sm" style="margin:0 2px">Defina quanto vocês querem gastar por mês em cada categoria. O app avisa na tela inicial quando chegar perto.</p><section class="card" style="padding-top:6px;padding-bottom:6px">' +
    MF.catsDe('despesa').filter(function (c) { return !c.fora_do_orcamento; }).map(function (c) {
      var lim = S.orc[c.id], g = k.porCat[c.id] || 0;
      return '<button class="item" data-act="orc-ed" data-id="' + c.id + '"><span class="ico">' + c.icone + '</span><span class="grow"><span class="t" style="display:block">' + esc(c.nome) + '</span><span class="s">Gasto no mês: ' + money(g) + '</span></span><span class="num bold ' + (lim ? '' : 'mut') + '">' + (lim ? money(lim) : 'definir') + '</span></button>'; }).join('') + '</section>';
  return { titulo: 'Orçamento', mes: true, semFab: true, html: head() + h };
};
MF.acts['orc-ed'] = function (el) {
  var c = S.catById[el.getAttribute('data-id')], lim = S.orc[c.id];
  MF.sheet('<h3>' + c.icone + ' ' + esc(c.nome) + '</h3><div class="fld"><label for="o-v">Limite por mês</label><input id="o-v" class="valor" type="text" inputmode="decimal" placeholder="0,00" value="' + (lim ? String(lim).replace('.', ',') : '') + '"></div>' +
    '<div class="acts">' + (lim ? '<button class="btn sec" data-act="orc-del" data-id="' + c.id + '" style="flex:0 0 auto">Remover</button>' : '') + '<button class="btn" data-act="orc-salvar" data-id="' + c.id + '">Salvar</button></div>');
  setTimeout(function () { $('#o-v').focus(); }, 250);
};
MF.acts['orc-salvar'] = function (el) {
  var v = MF.round2(MF.num($('#o-v').value)); if (!(v >= 0)) { MF.toast('Digite o limite'); return; }
  S.sb.from('mf_orcamento').upsert({ casa_id: S.casa.id, categoria_id: el.getAttribute('data-id'), limite: v }, { onConflict: 'casa_id,categoria_id' }).then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).catch(MF.erro);
};
MF.acts['orc-del'] = function (el) { S.sb.from('mf_orcamento').delete().eq('categoria_id', el.getAttribute('data-id')).then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).catch(MF.erro); };

/* fixos e parcelas */
SUB.fixos = function () {
  var h = '<section class="card"><h2>Contas fixas</h2>' + (S.recs.length ? S.recs.map(function (r) {
    var c = S.catById[r.categoria_id];
    return '<button class="item' + (r.ativo ? '' : ' prev') + '" data-act="fixo-ed" data-id="' + r.id + '"><span class="ico">' + (c ? c.icone : '🔁') + '</span><span class="grow"><span class="t" style="display:block">' + esc(r.descricao) + '</span><span class="s">' + (r.frequencia === 'mensal' ? 'Todo dia ' + r.dia : 'Toda semana') + ' · próxima ' + MF.dataCurta(r.proxima) + (r.ativo ? '' : ' · pausada') + '</span></span><span class="num bold ' + (r.tipo === 'receita' ? 'pos' : '') + '">' + money(r.valor) + '</span></button>'; }).join('')
    : '<div class="empty"><b>Nenhuma conta fixa</b>Aluguel, internet, salário… ao lançar, escolha "Todo mês".</div>') + '</section>' +
    '<button class="btn full" data-act="fixo-novo">+ Nova conta fixa</button><section class="card" id="parc"><h2>Parcelas a vencer</h2><div class="empty">Carregando…</div></section>';
  return { titulo: 'Fixos e parcelas', mes: false, semFab: true, html: head() + h, depois: carregaParcelas };
};
function carregaParcelas() {
  S.sb.from('mf_lancamento').select('*').eq('origem', 'parcela').eq('status', 'previsto').order('data').then(function (r) {
    var el = $('#parc'); if (!el) return; var g = {};
    (r.data || []).forEach(function (l) { (g[l.parcela_grupo] = g[l.parcela_grupo] || []).push(l); });
    var ids = Object.keys(g);
    el.innerHTML = '<h2>Parcelas a vencer</h2>' + (ids.length ? ids.map(function (id) {
      var ls = g[id], tot = ls.reduce(function (a, x) { return a + Number(x.valor); }, 0);
      return '<div class="item"><span class="ico">🧾</span><span class="grow"><span class="t" style="display:block">' + esc(ls[0].descricao) + '</span><span class="s">Faltam ' + ls.length + ' de ' + ls[0].parcela_total + ' · próxima ' + MF.dataCurta(ls[0].data) + '</span></span><span class="num bold">' + money(tot) + '</span></div>'; }).join('') : '<div class="empty">Nenhuma parcela pendente</div>');
  });
}
MF.acts['fixo-novo'] = function () { MF.abrirForm(null, { rep: 'mensal' }); };
MF.acts['fixo-ed'] = function (el) {
  var r = S.recs.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0];
  MF.sheet('<h3>' + esc(r.descricao) + '</h3><p class="mut" style="margin-bottom:12px">' + money(r.valor) + ' · todo dia ' + r.dia + '</p><div class="acts"><button class="btn bad" data-act="fixo-del" data-id="' + r.id + '">Apagar</button><button class="btn sec" data-act="fixo-pausa" data-id="' + r.id + '">' + (r.ativo ? 'Pausar' : 'Reativar') + '</button></div>');
};
MF.acts['fixo-pausa'] = function (el) { var r = S.recs.filter(function (x) { return x.id === el.getAttribute('data-id'); })[0]; S.sb.from('mf_recorrente').update({ ativo: !r.ativo }).eq('id', r.id).then(function (x) { if (x.error) throw x.error; MF.closeSheet(); return MF.recarregar(); }).catch(MF.erro); };
MF.acts['fixo-del'] = function (el) { S.sb.from('mf_recorrente').delete().eq('id', el.getAttribute('data-id')).then(function (x) { if (x.error) throw x.error; MF.closeSheet(); return MF.recarregar(); }).catch(MF.erro); };

/* metas */
SUB.metas = function () {
  var h = S.metas.length ? S.metas.map(function (m) {
    var g = S.aportes.filter(function (a) { return a.meta_id === m.id; }).reduce(function (s, a) { return s + Number(a.valor); }, 0), p = Math.min(1, g / Number(m.alvo));
    var faltam = Math.max(0, Number(m.alvo) - g), dica = '';
    if (m.prazo && faltam > 0) { var meses = Math.max(1, Math.ceil(MF.diasEntre(MF.hoje(), m.prazo) / 30)); dica = 'Guardando ' + money(faltam / meses) + ' por mês, vocês chegam lá até ' + MF.dataCurta(m.prazo) + '.'; }
    return '<section class="card"><div class="row" style="margin-bottom:8px"><span class="grow bold">🎯 ' + esc(m.nome) + '</span><button class="btn ghost" data-act="meta-ed" data-id="' + m.id + '">Editar</button></div>' +
      '<div class="row sm" style="margin-bottom:6px"><span class="num bold">' + money(g) + '</span><span class="mut grow">de ' + money(m.alvo) + '</span><span class="bold">' + Math.round(p * 100) + '%</span></div><div class="bar"><i style="width:' + Math.round(p * 100) + '%"></i></div>' +
      (dica ? '<p class="xs mut" style="margin-top:8px">' + dica + '</p>' : '') + '<button class="btn sec sm" style="margin-top:12px" data-act="meta-aporte" data-id="' + m.id + '">+ Guardar dinheiro</button></section>'; }).join('')
    : '<div class="empty"><b>Nenhuma meta ainda</b>Viagem, reserva de emergência, entrada do apê…</div>';
  return { titulo: 'Metas do casal', mes: false, semFab: true, html: head() + h + '<button class="btn full" data-act="meta-ed">+ Nova meta</button>' };
};
MF.acts['meta-ed'] = function (el) {
  var id = el.getAttribute('data-id'), m = id ? S.metas.filter(function (x) { return x.id === id; })[0] : null;
  MF.sheet('<h3>' + (m ? 'Editar meta' : 'Nova meta') + '</h3><div class="fld"><label for="m-n">Nome</label><input id="m-n" type="text" maxlength="60" placeholder="Ex.: Viagem de férias" value="' + esc(m ? m.nome : '') + '"></div>' +
    '<div class="fld"><label for="m-a">Quanto precisam juntar</label><input id="m-a" type="text" inputmode="decimal" value="' + (m ? String(m.alvo).replace('.', ',') : '') + '"></div>' +
    '<div class="fld"><label for="m-p">Até quando (opcional)</label><input id="m-p" type="date" value="' + (m && m.prazo || '') + '"></div>' +
    '<div class="acts">' + (m ? '<button class="btn bad" data-act="meta-del" data-id="' + m.id + '" style="flex:0 0 auto">Excluir</button>' : '') + '<button class="btn" data-act="meta-salvar" data-id="' + (m ? m.id : '') + '">Salvar</button></div>');
};
MF.acts['meta-salvar'] = function (el) {
  var id = el.getAttribute('data-id'), nome = $('#m-n').value.trim(), alvo = MF.round2(MF.num($('#m-a').value)); if (!nome || !(alvo > 0)) { MF.toast('Preencha nome e valor'); return; }
  var row = { nome: nome, alvo: alvo, prazo: $('#m-p').value || null };
  (id ? S.sb.from('mf_meta').update(row).eq('id', id) : S.sb.from('mf_meta').insert(row)).then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).catch(MF.erro);
};
MF.acts['meta-del'] = function (el) { MF.confirmar('Excluir a meta?', 'Os valores guardados nela também saem.', 'Excluir', function () { S.sb.from('mf_meta').delete().eq('id', el.getAttribute('data-id')).then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).catch(MF.erro); }); };
MF.acts['meta-aporte'] = function (el) {
  MF.sheet('<h3>Guardar para a meta</h3><div class="fld"><input id="a-v" class="valor" type="text" inputmode="decimal" placeholder="0,00"></div><p class="xs mut" style="margin-bottom:10px">Use valor negativo para retirar.</p><button class="btn full" data-act="aporte-salvar" data-id="' + el.getAttribute('data-id') + '">Guardar</button>');
  setTimeout(function () { $('#a-v').focus(); }, 250);
};
MF.acts['aporte-salvar'] = function (el) {
  var v = MF.round2(MF.num($('#a-v').value)); if (!v) { MF.toast('Digite o valor'); return; }
  S.sb.from('mf_meta_aporte').insert({ meta_id: el.getAttribute('data-id'), valor: v, data: MF.hoje() }).then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).then(function () { MF.toast('Guardado'); }).catch(MF.erro);
};

/* ajustes */
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); MF.pwaEv = e; });
SUB.ajustes = function () {
  var h = '<section class="card"><h2>Casa</h2><div class="fld"><label for="x-casa">Nome da casa</label><input id="x-casa" type="text" maxlength="60" value="' + esc(S.casa.nome || '') + '" data-ch="x-casa"></div>' +
    S.membros.map(function (m) { return '<div class="item"><span class="ico">👤</span><span class="grow"><span class="t" style="display:block">' + esc(m.nome) + (m.user_id === S.user.id ? ' <span class="tag acc">você</span>' : '') + '</span></span>' + (m.user_id === S.user.id ? '<button class="btn ghost" data-act="meu-nome">Mudar nome</button>' : '') + '</div>'; }).join('') +
    (S.membros.length < 2 ? '<button class="btn sec full" style="margin-top:10px" data-act="convite">Gerar código de convite</button>' : '') + '</section>';
  h += '<section class="card"><h2>App</h2>' + (MF.pwaEv ? '<button class="btn sec full" data-act="instalar" style="margin-bottom:10px">Instalar no celular</button>' : '<p class="sm mut" style="margin-bottom:10px">Para instalar: no Chrome, menu ⋮ e "Instalar app"; no iPhone, Compartilhar e "Adicionar à Tela de Início".</p>') +
    '<button class="btn bad full" data-act="sair">Sair deste aparelho</button></section>' +
    '<p class="xs mut" style="text-align:center">Seus dados ficam só na conta de vocês dois. O app não guarda número de conta, agência nem de cartão.</p>';
  return { titulo: 'Ajustes', mes: false, semFab: true, html: head() + h };
};
MF.on['x-casa'] = function (el) { var n = el.value.trim() || 'Nossa casa'; S.sb.from('mf_casa').update({ nome: n }).eq('id', S.casa.id).then(function (r) { if (r.error) return MF.erro(r.error); S.casa.nome = n; MF.toast('Nome da casa salvo'); }); };
MF.acts['meu-nome'] = function () {
  MF.sheet('<h3>Seu nome</h3><div class="fld"><input id="n-v" type="text" maxlength="40" value="' + esc(MF.nomePessoa(S.user.id)) + '"></div><button class="btn full" data-act="nome-salvar">Salvar</button>');
};
MF.acts['nome-salvar'] = function () { var n = $('#n-v').value.trim(); if (!n) return; S.sb.from('mf_membro').update({ nome: n }).eq('user_id', S.user.id).then(function (r) { if (r.error) throw r.error; MF.closeSheet(); return MF.recarregar(); }).catch(MF.erro); };
MF.acts.convite = function () { S.sb.rpc('mf_novo_convite').then(function (r) { if (r.error || !r.data.ok) return MF.toast('Não foi possível gerar o convite'); MF.mostrarConvite(r.data.convite); }); };
MF.acts.instalar = function () { if (MF.pwaEv) { MF.pwaEv.prompt(); MF.pwaEv = null; } };

})();
