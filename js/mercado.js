/* MY FINANCE · aba Mercado: escanear a nota fiscal (QR code), itens, categorias e histórico de preços. */
(function () {
'use strict';
var MF = window.MF, S = MF.S, esc = MF.esc, money = MF.money, $ = MF.$;
S.merc = { notas: [], itens: [], carregado: false };
MF.tabs.splice(2, 0, { id: 'mercado', nome: 'Mercado' });

/* ───────── dados ───────── */
function carregar() {
  return Promise.all([
    S.sb.from('mf_nota').select('id,chave,status,estabelecimento,emitida_em,total,lancamento_id,criada_em').order('emitida_em', { ascending: false }).limit(800),
    S.sb.from('mf_nota_item').select('nota_id,descricao,qtd,un,valor_unit,valor_total,categoria_id').limit(8000)
  ]).then(function (r) {
    if (r[0].error) throw r[0].error; if (r[1].error) throw r[1].error;
    S.merc.notas = r[0].data || []; S.merc.itens = r[1].data || []; S.merc.carregado = true;
    var t = MF.rota().tab; if (t === 'mercado' || t === 'inicio') MF.render();
  }).catch(function (e) { console.error(e); });
}
MF.depoisDeBoot = carregar;
var diaNota = function (n) { return n.emitida_em ? MF.ymd(new Date(n.emitida_em)) : MF.ymd(new Date(n.criada_em)); };
function doMes() {
  var rg = MF.mesRange(S.mes);
  return S.merc.notas.filter(function (n) { if (n.status !== 'ok') return false; var d = diaNota(n); return d >= rg.ini && d < rg.fim; });
}
function pendentes() { return S.merc.notas.filter(function (n) { return n.status === 'pendente'; }); }
var chaveProd = function (d) { return MF.norm(d).replace(/\s+/g, ' ').trim(); };

/* ───────── tela ───────── */
MF.views.mercado = function () {
  var notas = doMes(), tot = notas.reduce(function (a, n) { return a + Number(n.total || 0); }, 0), pend = pendentes();
  var h = '<section class="card hero"><div class="lbl">Mercado no mês</div><div class="big num">' + money(tot) + '</div>' +
    '<div class="sub"><div>Notas lidas<b class="num">' + notas.length + '</b></div><div>Média por compra<b class="num">' + money(notas.length ? tot / notas.length : 0) + '</b></div></div></section>' +
    '<div class="grid2"><button class="btn" data-act="merc-scan">Escanear nota</button><button class="btn sec" data-act="merc-colar">Colar link</button></div>';
  if (pend.length) h += '<div class="note">' + pend.length + (pend.length > 1 ? ' notas esperam' : ' nota espera') + ' leitura. <button class="linkbtn" data-act="merc-retry" style="padding:0 0 0 6px">Tentar de novo</button></div>';
  /* por categoria de item */
  var ids = {}; notas.forEach(function (n) { ids[n.id] = 1; });
  var porCat = {}, totItens = 0;
  S.merc.itens.forEach(function (i) { if (!ids[i.nota_id]) return; var k = i.categoria_id || '_'; porCat[k] = (porCat[k] || 0) + Number(i.valor_total); totItens += Number(i.valor_total); });
  var lista = Object.keys(porCat).map(function (k) { return { c: S.catById[k], v: porCat[k] }; }).sort(function (a, b) { return b.v - a.v; });
  if (lista.length) h += '<section class="card"><h2>O que vocês compraram</h2>' + lista.slice(0, 7).map(function (x) {
    return '<div style="margin-bottom:11px"><div class="row sm" style="margin-bottom:4px"><span class="grow bold">' + (x.c ? x.c.icone + ' ' + esc(x.c.nome) : 'Outros') + '</span><span class="num mut">' + money(x.v) + '</span></div><div class="bar"><i style="width:' + Math.round(x.v / totItens * 100) + '%"></i></div></div>'; }).join('') + '</section>';
  /* produtos e preços */
  h += '<section class="card"><h2>Preço dos produtos</h2><div class="fld" style="margin-bottom:6px"><input type="search" id="mpq" data-on="mpq" placeholder="Buscar produto (ex.: leite)"></div><div id="mprod">' + produtosHTML('') + '</div></section>';
  /* notas do mês */
  h += '<section class="card" style="padding-top:6px"><h2 style="margin-top:10px">Notas do mês</h2>' + (notas.length ? notas.map(function (n) {
    var q = S.merc.itens.filter(function (i) { return i.nota_id === n.id; }).length;
    return '<button class="item" data-act="nota-ver" data-id="' + n.id + '"><span class="ico">🧾</span><span class="grow"><span class="t" style="display:block">' + esc(n.estabelecimento || 'Mercado') + '</span><span class="s">' + MF.dataCurta(diaNota(n)) + ' · ' + q + ' itens</span></span><span class="num bold">' + money(n.total) + '</span></button>'; }).join('')
    : '<div class="empty"><b>Nenhuma nota neste mês</b>Toque em "Escanear nota" e aponte para o QR code do cupom.</div>') + '</section>';
  return { titulo: 'Mercado', html: h };
};
function produtosHTML(q) {
  var datas = {}; S.merc.notas.forEach(function (n) { datas[n.id] = n.emitida_em || n.criada_em; });
  var g = {}; S.merc.itens.forEach(function (i) { var k = chaveProd(i.descricao); (g[k] = g[k] || { nome: i.descricao, l: [] }).l.push({ d: datas[i.nota_id] || '', vu: Number(i.valor_unit != null ? i.valor_unit : i.valor_total), un: i.un }); });
  var arr = Object.keys(g).map(function (k) { var x = g[k]; x.l.sort(function (a, b) { return a.d < b.d ? -1 : 1; }); x.k = k; return x; });
  var nq = chaveProd(q);
  if (nq) arr = arr.filter(function (x) { return x.k.indexOf(nq) > -1; }).sort(function (a, b) { return b.l.length - a.l.length; }).slice(0, 12);
  else arr = arr.filter(function (x) { return x.l.length >= 2; }).map(function (x) { var u = x.l[x.l.length - 1].vu, p = x.l[x.l.length - 2].vu; x.var = p ? (u - p) / p : 0; return x; })
    .filter(function (x) { return Math.abs(x.var) >= 0.02; }).sort(function (a, b) { return Math.abs(b.var) - Math.abs(a.var); }).slice(0, 5);
  if (!arr.length) return '<p class="sm mut">' + (nq ? 'Nenhum produto encontrado.' : 'Quando o mesmo produto aparecer em duas notas, mostro aqui se o preço subiu ou caiu.') + '</p>';
  return arr.map(function (x) {
    var u = x.l[x.l.length - 1], p = x.l.length > 1 ? x.l[x.l.length - 2] : null, v = p && p.vu ? (u.vu - p.vu) / p.vu : null;
    var mn = Math.min.apply(null, x.l.map(function (y) { return y.vu; }));
    return '<button class="item" data-act="prod-ver" data-k="' + esc(x.k) + '"><span class="grow"><span class="t" style="display:block">' + esc(x.nome) + '</span><span class="s">' + x.l.length + (x.l.length > 1 ? ' compras' : ' compra') + ' · menor preço ' + money(mn) + '</span></span>' +
      '<span class="right"><span class="num bold" style="display:block">' + money(u.vu) + '</span>' + (v != null && Math.abs(v) >= 0.005 ? '<span class="tag ' + (v > 0 ? 'bad' : 'ok') + '">' + (v > 0 ? '▲ ' : '▼ ') + Math.abs(Math.round(v * 100)) + '%</span>' : '') + '</span></button>'; }).join('');
}
MF.on.mpq = function (el) { var d = $('#mprod'); if (d) d.innerHTML = produtosHTML(el.value); };
MF.acts['prod-ver'] = function (el) {
  var k = el.getAttribute('data-k'), datas = {}; S.merc.notas.forEach(function (n) { datas[n.id] = n; });
  var l = S.merc.itens.filter(function (i) { return chaveProd(i.descricao) === k; }).map(function (i) { var n = datas[i.nota_id] || {}; return { d: n.emitida_em || n.criada_em || '', est: n.estabelecimento, vu: Number(i.valor_unit != null ? i.valor_unit : i.valor_total), qtd: i.qtd, un: i.un, nome: i.descricao }; })
    .sort(function (a, b) { return a.d < b.d ? 1 : -1; });
  if (!l.length) return;
  MF.sheet('<h3>' + esc(l[0].nome) + '</h3>' + l.map(function (x) { return '<div class="item"><span class="grow"><span class="t" style="display:block">' + esc(x.est || 'Mercado') + '</span><span class="s">' + (x.d ? MF.dataCurta(MF.ymd(new Date(x.d))) : '') + ' · ' + String(x.qtd).replace('.', ',') + ' ' + esc(x.un || '') + '</span></span><span class="num bold">' + money(x.vu) + '</span></div>'; }).join(''));
};
MF.acts['nota-ver'] = function (el) {
  var id = el.getAttribute('data-id'), n = S.merc.notas.filter(function (x) { return x.id === id; })[0];
  if (!n) { /* aberta pelo lançamento: busca a nota */
    S.sb.from('mf_nota').select('id,chave,status,estabelecimento,emitida_em,total,lancamento_id,criada_em').eq('id', id).then(function (r) { if (r.data && r.data[0]) { S.merc.notas.push(r.data[0]); MF.acts['nota-ver'](el); } });
    return;
  }
  var its = S.merc.itens.filter(function (i) { return i.nota_id === id; });
  var run = function (its) {
    MF.sheet('<h3>' + esc(n.estabelecimento || 'Nota fiscal') + '</h3><p class="mut sm" style="margin-bottom:8px">' + (n.emitida_em ? MF.dataLonga(MF.ymd(new Date(n.emitida_em))) : '') + '</p>' +
      its.map(function (i) { var c = S.catById[i.categoria_id]; return '<div class="item"><span class="ico">' + (c ? c.icone : '•') + '</span><span class="grow"><span class="t" style="display:block">' + esc(i.descricao) + '</span><span class="s">' + String(i.qtd).replace('.', ',') + ' ' + esc(i.un || '') + ' × ' + money(i.valor_unit) + '</span></span><span class="num bold">' + money(i.valor_total) + '</span></div>'; }).join('') +
      '<div class="row bold" style="padding-top:12px"><span class="grow">Total</span><span class="num">' + money(n.total) + '</span></div>');
  };
  if (its.length) run(its); else S.sb.from('mf_nota_item').select('*').eq('nota_id', id).order('ordem').then(function (r) { run(r.data || []); });
};

/* ───────── ler o QR code ───────── */
function lerQR(t) {
  t = String(t || '').trim();
  var m = t.match(/[?&]p=([^&#\s]+)/i), p = null;
  if (m) { try { p = decodeURIComponent(m[1]); } catch (e) { p = m[1]; } }
  else { var d = t.replace(/\D/g, ''); if (d.length === 44) p = d; else { var m2 = t.match(/\d{44}/); if (m2) p = m2[0]; } }
  if (!p) return null;
  var ch = p.slice(0, 44); if (!/^\d{44}$/.test(ch)) return null;
  return { p: p, chave: ch, uf: ch.slice(0, 2), url: m ? t : '' };
}
MF.lerQR = lerQR;
MF.loadScript = function (src) {
  return new Promise(function (ok, no) { if (MF._ls && MF._ls[src]) return ok(); var s = document.createElement('script'); s.src = src; s.onload = function () { (MF._ls = MF._ls || {})[src] = 1; ok(); }; s.onerror = no; document.head.appendChild(s); });
};
function decodificar(fonte, w, h) {   /* devolve Promise<texto|null> */
  if ('BarcodeDetector' in window) {
    var det = decodificar._d || (decodificar._d = new window.BarcodeDetector({ formats: ['qr_code'] }));
    return det.detect(fonte).then(function (r) { return r && r[0] ? r[0].rawValue : null; }).catch(function () { return null; });
  }
  return MF.loadScript('/vendor/jsqr.js').then(function () {
    var cv = decodificar._c || (decodificar._c = document.createElement('canvas')), sc = Math.min(1, 720 / Math.max(w, h));
    cv.width = Math.round(w * sc); cv.height = Math.round(h * sc);
    var cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(fonte, 0, 0, cv.width, cv.height);
    var d = cx.getImageData(0, 0, cv.width, cv.height), r = window.jsQR(d.data, cv.width, cv.height, { inversionAttempts: 'attemptBoth' });
    return r ? r.data : null;
  }).catch(function () { return null; });
}
var cam = null;
function paraCamera() { if (cam) { cam.on = false; try { cam.stream && cam.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} cam = null; } }
MF.acts['merc-scan'] = function () {
  var sh = MF.sheet('<h3>Escanear nota fiscal</h3><div class="cam"><video id="camv" playsinline muted autoplay></video></div>' +
    '<p class="mut sm" id="camm" style="margin:10px 0">Aponte para o QR code do cupom.</p>' +
    '<div class="acts"><label class="btn sec" style="cursor:pointer">Escolher foto<input type="file" id="qrfile" accept="image/*" data-ch="qrfile" hidden></label><button class="btn sec" data-act="merc-colar">Colar link</button></div>', { onclose: paraCamera });
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('#camm').textContent = 'A câmera não está disponível aqui. Use "Escolher foto" ou "Colar link".'; return; }
  navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }).then(function (st) {
    var v = $('#camv'); if (!v) { st.getTracks().forEach(function (t) { t.stop(); }); return; }
    cam = { on: true, stream: st }; v.srcObject = st;
    var busy = false;
    (function loop() {
      if (!cam || !cam.on) return;
      if (!busy && v.videoWidth) {
        busy = true;
        decodificar(v, v.videoWidth, v.videoHeight).then(function (t) {
          busy = false; if (!cam || !cam.on || !t) return;
          var q = lerQR(t); if (!q) { var m = $('#camm'); if (m) m.textContent = 'Esse QR code não é de uma nota fiscal. Tente o da nota.'; return; }
          MF.closeSheet(); processar(q);
        });
      }
      setTimeout(loop, 220);
    })();
  }).catch(function () { var m = $('#camm'); if (m) m.textContent = 'Sem permissão para a câmera. Libere nas configurações do navegador, ou use "Escolher foto".'; });
};
MF.on.qrfile = function (el) {
  var f = el.files && el.files[0]; if (!f) return; var m = $('#camm'); if (m) m.textContent = 'Lendo a foto…';
  createImageBitmap(f).then(function (bm) { return decodificar(bm, bm.width, bm.height); }).then(function (t) {
    var q = t && lerQR(t);
    if (!q) { var m2 = $('#camm'); if (m2) m2.textContent = 'Não achei o QR code na foto. Chegue mais perto, com boa luz, ou cole o link.'; return; }
    MF.closeSheet(); processar(q);
  }).catch(function () { var m3 = $('#camm'); if (m3) m3.textContent = 'Não consegui abrir essa foto.'; });
};
MF.acts['merc-colar'] = function () {
  if ($('#camv')) MF.closeSheet();
  MF.sheet('<h3>Colar link ou chave da nota</h3><p class="mut sm" style="margin-bottom:10px">Cole o link que está no QR code ou os 44 números da chave de acesso.</p><div class="fld"><textarea id="mlink" placeholder="https://www.fazenda.pr.gov.br/nfce/qrcode?p=..."></textarea></div><button class="btn full" data-act="merc-colar-ok">Ler nota</button>');
};
MF.acts['merc-colar-ok'] = function () {
  var q = lerQR($('#mlink').value); if (!q) { MF.toast('Não encontrei a chave da nota nesse texto'); return; }
  MF.closeSheet(); processar(q);
};

/* ───────── buscar a nota no servidor ───────── */
function buscar(q) {
  return S.sb.functions.invoke('mf-nfce', { body: { p: q.p } }).then(function (r) {
    if (r.error) { var st = r.error.context && r.error.context.status; return { ok: false, erro: st === 404 ? 'sem_funcao' : 'rede' }; }
    return r.data || { ok: false, erro: 'falha' };
  }).catch(function () { return { ok: false, erro: 'rede' }; });
}
var MSG = {
  sem_funcao: 'A leitura de notas ainda não foi ativada no servidor (função mf-nfce no Supabase).',
  rede: 'Sem conexão com o servidor. Confira a internet.',
  uf_nao_suportada: 'Por enquanto só consigo ler notas do Paraná.',
  sefaz_http: 'O site da Fazenda não respondeu direito agora.',
  sem_itens: 'Abri a página da nota, mas não consegui achar os itens nela.',
  qr_invalido: 'Esse QR code não parece ser de uma nota fiscal.',
  login: 'Sua sessão expirou. Entre de novo.', sem_casa: 'Você ainda não está numa casa.'
};
function processar(q) {
  if (q.uf !== '41') return falha(q, 'uf_nao_suportada');
  var sh = MF.sheet('<h3>Lendo a nota…</h3><p class="mut">Buscando os itens no site da Fazenda. Costuma levar alguns segundos.</p>');
  buscar(q).then(function (r) { MF.closeSheet(); if (r.ok) confirmar(q, r); else falha(q, r.erro); });
}
function falha(q, erro) {
  var h = '<h3>Não consegui ler os itens</h3><p class="mut" style="margin-bottom:12px">' + esc(MSG[erro] || 'Algo deu errado na leitura.') + '</p>' +
    '<div class="acts" style="flex-direction:column"><button class="btn full" data-act="merc-guardar" data-p="' + esc(q.p) + '" data-v="total">Lançar só o valor total</button>' +
    '<button class="btn sec full" data-act="merc-guardar" data-p="' + esc(q.p) + '" data-v="depois">Guardar a nota para tentar depois</button></div>';
  MF.sheet(h);
}
MF.acts['merc-guardar'] = function (el) {
  var q = lerQR(el.getAttribute('data-p')), modo = el.getAttribute('data-v'); if (!q) return;
  S.sb.rpc('mf_nota_pendente', { p_chave: q.chave, p_url: q.url || '', p_uf: q.uf === '41' ? 'PR' : '' }).then(function (r) {
    MF.closeSheet(); carregar();
    if (modo === 'total') MF.abrirForm(null, { descricao: 'Mercado', data: MF.hoje() });
    else MF.toast('Guardada. Tento de novo quando você pedir.');
  });
};
function confirmar(q, r) {
  var n = r.nota, its = r.itens || [], contas = MF.contasAtivas();
  var h = '<h3>' + esc(n.estabelecimento || 'Nota fiscal') + '</h3><p class="mut sm" style="margin-bottom:8px">' + (n.emitida_em ? MF.dataLonga(MF.ymd(new Date(n.emitida_em))) : 'Sem data na nota') + (n.pagamento ? ' · ' + esc(n.pagamento) : '') + '</p>' +
    (r.aviso ? '<div class="note" style="margin-bottom:8px">' + esc(r.aviso) + '</div>' : '') +
    '<div style="max-height:34dvh;overflow:auto;margin-bottom:8px">' + its.map(function (i) { return '<div class="item"><span class="grow"><span class="t" style="display:block">' + esc(i.descricao) + '</span><span class="s">' + String(i.qtd).replace('.', ',') + ' ' + esc(i.un || '') + ' × ' + money(i.valor_unit) + '</span></span><span class="num bold">' + money(i.valor_total) + '</span></div>'; }).join('') + '</div>' +
    '<div class="row bold" style="margin-bottom:12px"><span class="grow">' + its.length + ' itens</span><span class="num" style="font-size:20px">' + money(n.total) + '</span></div>' +
    '<div class="fld"><label for="n-conta">Pago com</label><select id="n-conta">' + contas.map(function (c) { return '<option value="' + c.id + '"' + (c.id === (S.ultimaContaMerc || S.ultimaConta) ? ' selected' : '') + '>' + esc(c.nome) + '</option>'; }).join('') + '</select></div>' +
    '<button class="btn full" id="n-ok">Salvar nota</button>';
  var sh = MF.sheet(h);
  $('#n-ok').onclick = function () {
    var conta = $('#n-conta').value; S.ultimaContaMerc = conta; $('#n-ok').disabled = true;
    S.sb.rpc('mf_salvar_nota', { p_nota: n, p_itens: its, p_conta: conta }).then(function (x) {
      if (x.error) throw x.error;
      if (!x.data.ok) { $('#n-ok').disabled = false; return MF.toast(x.data.erro === 'duplicada' ? 'Essa nota já foi lida antes' : 'Não foi possível salvar a nota'); }
      MF.closeSheet();
      return Promise.all([MF.recarregar(), carregar()]).then(function () { MF.toast(x.data.conciliado ? 'Nota salva e ligada à compra do extrato' : 'Nota salva em Gastos e Mercado'); });
    }).catch(function (e) { $('#n-ok').disabled = false; MF.erro(e); });
  };
}
MF.acts['merc-retry'] = function () {
  var pend = pendentes(); if (!pend.length) return; MF.toast('Tentando ler ' + pend.length + '…');
  var feitas = 0, conta = S.ultimaContaMerc || S.ultimaConta || (MF.contasAtivas()[0] || {}).id;
  pend.reduce(function (pr, n) {
    return pr.then(function () {
      var q = lerQR(n.chave); return buscar(q).then(function (r) {
        if (!r.ok) return;
        return S.sb.from('mf_nota').delete().eq('id', n.id).then(function () { return S.sb.rpc('mf_salvar_nota', { p_nota: r.nota, p_itens: r.itens, p_conta: conta }); }).then(function (x) { if (x && x.data && x.data.ok) feitas++; });
      });
    });
  }, Promise.resolve()).then(function () { return Promise.all([MF.recarregar(), carregar()]); }).then(function () { MF.toast(feitas ? feitas + ' nota(s) lida(s)' : 'Ainda não deu. Tente mais tarde.'); });
};

/* ───────── resumo na tela inicial ───────── */
S.extraInicio = function () {
  if (!S.merc.carregado) return '';
  var notas = doMes(), pend = pendentes(), h = '';
  if (pend.length) h += '<a class="note" style="text-decoration:none;display:block" href="#mercado">' + pend.length + (pend.length > 1 ? ' notas aguardam' : ' nota aguarda') + ' leitura no Mercado.</a>';
  if (notas.length) {
    var tot = notas.reduce(function (a, n) { return a + Number(n.total || 0); }, 0);
    h += '<a class="card" style="text-decoration:none;color:inherit;display:flex;align-items:center;gap:12px" href="#mercado"><span class="ico">🛒</span><span class="grow"><span class="bold" style="display:block">Mercado no mês</span><span class="sm mut">' + notas.length + (notas.length > 1 ? ' notas lidas' : ' nota lida') + '</span></span><span class="num bold">' + money(tot) + '</span></a>';
  }
  return h;
};
})();
