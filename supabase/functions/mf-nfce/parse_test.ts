import { parseNfce } from './parse.ts';
// Página no modelo conhecido da NFC-e (classes txtTit/Rqtd/RUN/RvlUnit/valor), montada a partir do que os DANFEs publicados mostram.
const A = `<html><body><div id="u20" class="txtTopo">SUPERMERCADO FESTVAL LTDA</div><div class="text">CNPJ: 75.033.837/0001-36</div>
<table id="tabResult">
<tr id="Item + 1"><td valign="top"><span class="txtTit">BANANA PRATA KG</span><span class="RCod">(Código: 4011 )</span><br><span class="Rqtd"><strong>Qtde.:</strong>1,2000</span><span class="RUN"><strong>UN: </strong>KG</span><span class="RvlUnit"><strong>Vl. Unit.:</strong>&nbsp;6,99</span></td><td align="right" valign="top" class="txtTit noWrap">Vl. Total<br><span class="valor">8,39</span></td></tr>
<tr id="Item + 2"><td valign="top"><span class="txtTit">LEITE INTEGRAL 1L</span><span class="RCod">(Código: 7891 )</span><br><span class="Rqtd"><strong>Qtde.:</strong>6,0000</span><span class="RUN"><strong>UN: </strong>UN</span><span class="RvlUnit"><strong>Vl. Unit.:</strong>&nbsp;4,99</span></td><td class="txtTit noWrap">Vl. Total<br><span class="valor">29,94</span></td></tr>
</table>
<div id="totalNota"><label>Valor a pagar R$:</label><span class="totalNumb txtMax">38,33</span><label>Forma de pagamento:</label><span class="txtTit">Cartão de Débito</span></div>
<div><strong> Emissão: </strong>10/01/2026 14:05:00 - Via Consumidor</div></body></html>`;
const r = parseNfce(A);
console.assert(r.ok && r.itens!.length === 2, 'itens', JSON.stringify(r));
console.assert(r.itens![0].descricao === 'BANANA PRATA KG' && r.itens![0].qtd === 1.2 && r.itens![0].valor_total === 8.39 && r.itens![0].codigo === '4011', 'item1', JSON.stringify(r.itens![0]));
console.assert(r.nota!.total === 38.33 && r.nota!.estabelecimento === 'SUPERMERCADO FESTVAL LTDA' && r.nota!.cnpj === '75.033.837/0001-36', 'nota', JSON.stringify(r.nota));
console.assert(r.nota!.emitida_em === '2026-01-10T14:05:00-03:00', 'data', String(r.nota!.emitida_em));
console.assert(!r.aviso, 'aviso', String(r.aviso));
// sem classes: só o texto (como no DANFE impresso)
const B = `<div>POSTO BOLINHA LTDA</div><div>CNPJ: 75.033.837/0001-36</div><div>ETANOL COMUM (Código: 10)</div><div>Qtde.:23,8664 UN: L Vl. Unit.: 4,19</div><div>Vl. Total</div><div>100,00</div><div>Valor a pagar R$:</div><div>100,00</div><div>Emissão: 07/05/2024 16:09:38</div>`;
const b = parseNfce(B);
console.assert(b.ok && b.itens!.length === 1 && b.itens![0].descricao === 'ETANOL COMUM' && b.itens![0].qtd === 23.8664 && b.itens![0].valor_total === 100, 'texto', JSON.stringify(b));
console.assert(b.nota!.total === 100 && b.nota!.estabelecimento === 'POSTO BOLINHA LTDA', 'nota texto', JSON.stringify(b.nota));
console.assert(!parseNfce('<html>Erro interno no servidor</html>').ok, 'erro');
console.log('parse ok');
