// Leitura da página pública da NFC-e (Paraná). Funciona só com texto: sem acesso a rede, sem executar nada da página.
export type Item = { descricao: string; codigo: string | null; qtd: number; un: string | null; valor_unit: number | null; valor_total: number };
export type Nota = { estabelecimento: string | null; cnpj: string | null; emitida_em: string | null; total: number | null; desconto: number; pagamento: string | null };

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ccedil: 'ç', Ccedil: 'Ç', atilde: 'ã', Atilde: 'Ã', otilde: 'õ', Otilde: 'Õ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', acirc: 'â', ecirc: 'ê', ocirc: 'ô', agrave: 'à' };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return isNaN(n) ? m : String.fromCodePoint(n); }
    return ENT[e] ?? m;
  });
}
const limpa = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
export function num(s: string | undefined | null): number | null {
  if (!s) return null;
  const t = s.replace(/[^\d.,-]/g, '');
  if (!t) return null;
  const v = parseFloat(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t);
  return isNaN(v) ? null : v;
}

function itensPorClasse(html: string): Item[] {
  const out: Item[] = [];
  const trs = html.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
  for (const tr of trs) {
    if (!/Rqtd/i.test(tr) || !/txtTit/i.test(tr)) continue;
    const span = (cls: RegExp) => { const m = tr.match(new RegExp('<span[^>]*class="[^"]*' + cls.source + '[^"]*"[^>]*>([\\s\\S]*?)</span>', 'i')); return m ? m[1] : ''; };
    const desc = limpa(span(/txtTit/));
    const cod = limpa(span(/RCod/)).match(/:\s*([^)\s]+)/);
    const qtd = num(limpa(span(/Rqtd/)).replace(/^Qtde\.?:?/i, ''));
    const un = limpa(span(/RUN/)).replace(/^UN:?/i, '').trim();
    const vu = num(limpa(span(/RvlUnit/)).replace(/^Vl\.?\s*Unit\.?:?/i, ''));
    const vt = num(limpa(span(/valor/)));
    if (desc && vt != null) out.push({ descricao: desc, codigo: cod ? cod[1] : null, qtd: qtd ?? 1, un: un || null, valor_unit: vu, valor_total: vt });
  }
  return out;
}
function itensPorTexto(texto: string): Item[] {
  const out: Item[] = [];
  const re = /([^|]+?)\s*\(\s*C[óo]digo:?\s*([^)]*?)\s*\)\s*\|?\s*Qtde\.?:?\s*([\d.,]+)\s*\|?\s*UN:?\s*(\S+)\s*\|?\s*Vl\.?\s*Unit\.?:?\s*([\d.,]+)\s*\|?\s*Vl\.?\s*Total\s*\|?\s*([\d.,]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    const v = num(m[6]);
    if (v != null) out.push({ descricao: m[1].replace(/^[\s|]+/, '').trim(), codigo: m[2].trim() || null, qtd: num(m[3]) ?? 1, un: m[4] || null, valor_unit: num(m[5]), valor_total: v });
  }
  return out;
}

export function parseNfce(htmlBruto: string): { ok: boolean; nota?: Nota; itens?: Item[]; aviso?: string; erro?: string; trecho?: string } {
  const html = htmlBruto.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  const texto = decodeEntities(html.replace(/<[^>]*>/g, ' | ')).replace(/\s+/g, ' ').replace(/(\|\s*)+/g, '| ').trim();
  let itens = itensPorClasse(html);
  if (!itens.length) itens = itensPorTexto(texto);
  if (!itens.length) return { ok: false, erro: 'sem_itens', trecho: limpa(html).slice(0, 300) };

  const topo = html.match(/<div[^>]*class="[^"]*txtTopo[^"]*"[^>]*>([\s\S]*?)<\/div>/i);
  const cnpj = texto.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
  let est = topo ? limpa(topo[1]) : null;
  if (!est && cnpj) { const antes = texto.slice(0, texto.indexOf(cnpj[0])).split('|').map((x) => x.trim()).filter((x) => x && !/^(CNPJ|CPF|IE)\b/i.test(x)); est = antes[antes.length - 1] || null; }
  const em = texto.match(/Emiss[ãa]o:?\s*\|?\s*(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/i);
  const totalM = texto.match(/Valor\s+(?:a\s+pagar|total)\s*R?\$?:?\s*\|?\s*([\d.,]+)/i);
  const descM = texto.match(/Descontos?\s*R?\$?:?\s*\|?\s*([\d.,]+)/i);
  const pagM = texto.match(/Forma de pagamento[^|]*\|\s*([^|]+?)\s*\|/i);
  const soma = itens.reduce((a, i) => a + i.valor_total, 0);
  const total = totalM ? num(totalM[1]) : Math.round(soma * 100) / 100;
  const desconto = descM ? (num(descM[1]) ?? 0) : 0;
  const nota: Nota = {
    estabelecimento: est, cnpj: cnpj ? cnpj[0] : null,
    emitida_em: em ? `${em[3]}-${em[2]}-${em[1]}T${em[4]}:${em[5]}:${em[6]}-03:00` : null,
    total, desconto, pagamento: pagM ? pagM[1] : null,
  };
  const aviso = total != null && Math.abs(soma - desconto - total) > 1 ? 'A soma dos itens não bate com o total da nota. Confira antes de salvar.' : undefined;
  return { ok: true, nota, itens, aviso };
}
