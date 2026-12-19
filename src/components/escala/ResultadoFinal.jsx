import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Printer, Users, Beef, Save, FileSpreadsheet, Info, FileDown } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { base44 } from '@/api/supabaseClient';
import { toast } from 'sonner';
import GraficoOcupacao from './GraficoOcupacao';
import { AVISO_TROCA, blocosAPartir, hojeISO, inicioBlocoAtual } from '@/lib/blocos';

export default function ResultadoFinal({ pessoas, carnes }) {
  const [visao, setVisao] = useState('pessoa');
  const [dataInicio, setDataInicio] = useState(() => inicioBlocoAtual(hojeISO()));
  const [dataFim, setDataFim] = useState(() => blocosAPartir(inicioBlocoAtual(hojeISO())).fim2);
  const blocosDatas = blocosAPartir(dataInicio || inicioBlocoAtual(hojeISO()));
  const trocarDataInicio = (valor) => {
    setDataInicio(valor);
    if (valor) setDataFim(blocosAPartir(valor).fim2);
  };
  const [fontSize, setFontSize] = useState('grande');
  const [orientacao, setOrientacao] = useState('portrait');
  const [salvando, setSalvando] = useState(false);
  const salvarHistorico = async () => {
    if (!dataInicio) {
      toast.error('Informe a data de início antes de salvar.');
      return;
    }
    setSalvando(true);
    // Blocos de 3 dias úteis: bloco 1 a partir do início, bloco 2 nos
    // 3 dias úteis seguintes (chaves internas seg_qua/qui_sab mantidas).
    const segFim = blocosDatas.fim1;
    const quiIni = blocosDatas.ini2;
    const fimSemana = blocosDatas.fim2;
    const registros = [];
    pessoas.forEach((p) => {
      (p.carnes_atribuidas || []).forEach((c) =>
        registros.push({ pessoa_nome: p.nome, carne_nome: c, turno: 'seg_qua', data_inicio: blocosDatas.ini1, data_fim: segFim }),
      );
      (p.carnes_atribuidas_quisa || []).forEach((c) =>
        registros.push({ pessoa_nome: p.nome, carne_nome: c, turno: 'qui_sab', data_inicio: quiIni, data_fim: fimSemana }),
      );
    });
    if (registros.length === 0) {
      toast.error('Nenhuma atribuição para salvar.');
      setSalvando(false);
      return;
    }
    try {
      const antigos = (await base44.entities.EscalaHistorico.list('-data_inicio', 2000)).filter(
        (h) => (h.turno === 'seg_qua' && h.data_inicio === blocosDatas.ini1) || (h.turno === 'qui_sab' && (h.data_inicio === quiIni || h.data_inicio === blocosDatas.ini1)),
      );
      await base44.entities.EscalaHistorico.bulkCreate(registros);
      for (const h of antigos) await base44.entities.EscalaHistorico.delete(h.id);
      toast.success(antigos.length ? `Blocos atualizados: ${registros.length} atribuições.` : `${registros.length} atribuições salvas no histórico!`);
    } catch (err) {
      toast.error('Erro ao salvar histórico. Verifique se você tem permissão de admin.');
    }
    setSalvando(false);
  }; // 'pequeno' | 'medio' | 'grande'
  const formatDate = (d) => {
    if (!d) return '';
    const [y, m, day] = d.split('-');
    return `${day}/${m}`;
  };
  const periodoLabel = `${formatDate(blocosDatas.ini1)} a ${formatDate(blocosDatas.fim2)}`;
  const fontSizeMap = {
    pequeno: { body: 14, tag: 13, head: 22, th: 13, td: 15 },
    medio: { body: 20, tag: 18, head: 30, th: 16, td: 22 },
    grande: { body: 30, tag: 26, head: 44, th: 22, td: 30 },
  };
  const fs = fontSizeMap[fontSize];
  const montarFolha = () => {
    const B = fs.td;
    const em = (px) => (px / B).toFixed(3) + 'em';
    const makeTags = (list, cor) =>
      list.length > 0
        ? list
            .map(
              (p) =>
                `<span class="tag" style="background:${cor}">${p.nome}</span>`,
            )
            .join('')
        : `<span style="color:#aaa">—</span>`;
    const blocos = carnes
      .map((carne) => {
        const seg = pessoas.filter((p) => (p.carnes_atribuidas || []).includes(carne.nome));
        const qui = pessoas.filter((p) => (p.carnes_atribuidas_quisa || []).includes(carne.nome));
        const cor = carne.cor || '#888';
        return `<tr><td class="peca"><span class="dot" style="background:${cor}"></span>${carne.nome}</td><td>${makeTags(seg, cor)}</td><td>${makeTags(qui, cor)}</td></tr>`;
      })
      .join('');
    const periodoHtml = periodoLabel ? `<div class="periodo">${periodoLabel}</div>` : '';
    const isLandscape = orientacao === 'landscape';
    const pageW = isLandscape ? 297 : 210;
    const pageH = isLandscape ? 210 : 297;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Escala</title>
<style>
@page{size:${orientacao};margin:8mm}
*{box-sizing:border-box}
html,body{margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Arial,Helvetica,sans-serif;color:#111}
#pg{width:${pageW - 16}mm;display:flex;flex-direction:column;font-size:${B}px;overflow:hidden}
h2{margin:0;text-align:center;font-size:${em(fs.head)};font-weight:700;letter-spacing:.03em}
.periodo{text-align:center;font-size:${em(fs.body)};color:#444;font-weight:600;margin:.15em 0 .35em}
table{width:100%;border-collapse:collapse;table-layout:auto}
th{text-align:left;padding:.3em .4em;background:#f0f0f0;border-bottom:2px solid #333;font-size:${em(fs.th)};text-transform:uppercase;letter-spacing:.05em}
td{padding:.2em .4em;border-bottom:1px solid #ddd;vertical-align:middle;line-height:1.5}
td.peca{width:1%;white-space:nowrap;font-weight:700}
.dot{display:inline-block;width:.6em;height:.6em;border-radius:50%;margin-right:.35em;vertical-align:middle}
.tag{display:inline-block;white-space:nowrap;color:#fff;padding:.1em .55em;border-radius:999px;font-size:${em(fs.tag)};margin:.08em .2em .08em 0;font-weight:600}
.rodape{margin-top:auto;padding-top:.6em;text-align:center;font-size:.85em;font-weight:700;color:#000}
</style>
</head><body>
<div id="pg">
<h2>Escala Semanal</h2>
${periodoHtml}
<table id="tb"><thead><tr><th>Pe\u00e7a</th><th>${blocosDatas.label1}</th><th>${blocosDatas.label2}</th></tr></thead><tbody>${blocos}</tbody></table>
<div class="rodape"><span style="color:#c81e1e">${AVISO_TROCA}</span><br>Esta escala est\u00e1 sujeita a altera\u00e7\u00f5es em decorr\u00eancia da aus\u00eancia de colaboradores.</div>
</div>
<script>
window.onload = function() {
var mm = 96 / 25.4;
var H = (${pageH} - 16 - 3) * mm;
var pg = document.getElementById('pg');
var tb = document.getElementById('tb');
var W = pg.clientWidth;
function cabe(s) {
  pg.style.fontSize = s + 'px';
  pg.style.height = 'auto';
  return pg.scrollHeight <= H && tb.offsetWidth <= W + 1;
}
var lo = 5, hi = 80;
for (var i = 0; i < 18; i++) { var m = (lo + hi) / 2; if (cabe(m)) lo = m; else hi = m; }
cabe(lo);
pg.style.height = H + 'px';
var resto = H - pg.scrollHeight;
if (resto > 0) { tb.style.height = (tb.offsetHeight + resto) + 'px'; }
setTimeout(function(){ window.print(); }, 400);
};
<\/script>
</body></html>`;
    return { html, pageW, pageH };
  };
  const imprimir = () => {
    const { html } = montarFolha();
    const w = window.open('', '_blank');
    w.document.write(html);
    w.document.close();
  };
  const [pdfPronto, setPdfPronto] = useState(null);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  const enviarPdf = async () => {
    try {
      if (pdfPronto) {
        await navigator.share({ title: 'Escala Semanal', text: `Escala Semanal ${periodoLabel}`, files: [pdfPronto] });
        setPdfPronto(null);
        return;
      }
      setGerandoPdf(true);
      const { html, pageW, pageH } = montarFolha();
      const corpo = html.split('<body>')[1].split('<script>')[0];
      const estilo = html.split('<style>')[1].split('</style>')[0];
      const palco = document.createElement('div');
      palco.style.cssText = 'position:fixed;left:-10000px;top:0;background:#fff';
      palco.innerHTML = `<style>${estilo}</style>${corpo}`;
      document.body.appendChild(palco);
      const mm = 96 / 25.4;
      const pg = palco.querySelector('#pg');
      const tb = palco.querySelector('#tb');
      const H = (pageH - 16 - 3) * mm;
      const W = pg.clientWidth;
      const cabe = (sz) => { pg.style.fontSize = sz + 'px'; pg.style.height = 'auto'; return pg.scrollHeight <= H && tb.offsetWidth <= W + 1; };
      let lo = 5, hi = 80;
      for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2; if (cabe(m)) lo = m; else hi = m; }
      cabe(lo); pg.style.height = H + 'px';
      const resto = H - pg.scrollHeight;
      if (resto > 0) tb.style.height = (tb.offsetHeight + resto) + 'px';
      const carregar = (src) => new Promise((ok, erro) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = erro; document.head.appendChild(el); });
      if (!window.html2canvas) await carregar('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      if (!window.jspdf) await carregar('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      const canvas = await window.html2canvas(pg, { scale: 2, backgroundColor: '#ffffff' });
      palco.remove();
      const pdf = new window.jspdf.jsPDF({ orientation: orientacao, unit: 'mm', format: 'a4' });
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 8, 8, pageW - 16, pageH - 16);
      const nome = `escala_${dataInicio || 'atual'}.pdf`;
      const arquivo = new File([pdf.output('blob')], nome, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
        try {
          await navigator.share({ title: 'Escala Semanal', text: `Escala Semanal ${periodoLabel}`, files: [arquivo] });
        } catch (e) {
          if (e?.name === 'AbortError') return;
          setPdfPronto(arquivo);
          toast.success('PDF pronto! Toque de novo em Enviar PDF.');
        }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(arquivo); a.download = nome; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        toast.success('PDF baixado! Anexe no WhatsApp.');
      }
    } catch (e) {
      if (e?.name !== 'AbortError') toast.error('Não consegui gerar o PDF: ' + e.message);
    } finally { setGerandoPdf(false); }
  };
  const exportarCSV = () => {
    const linhas = [['Pessoa', 'Peça', 'Turno', 'Data Início', 'Data Fim']];
    pessoas.forEach((p) => {
      (p.carnes_atribuidas || []).forEach((c) =>
        linhas.push([p.nome, c, blocosDatas.label1, blocosDatas.ini1, blocosDatas.fim1]),
      );
      (p.carnes_atribuidas_quisa || []).forEach((c) =>
        linhas.push([p.nome, c, blocosDatas.label2, blocosDatas.ini2, blocosDatas.fim2]),
      );
    });
    if (linhas.length === 1) {
      toast.error('Nenhuma atribuição para exportar.');
      return;
    }
    const csv = linhas.map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `escala_${dataInicio || 'atual'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('CSV exportado! Importe no Google Sheets.');
  };
  const getCorCarne = (nome) => carnes.find((c) => c.nome === nome)?.cor || '#888';
  const comAtribuicao = pessoas.filter(
    (p) => (p.carnes_atribuidas || []).length > 0 || (p.carnes_atribuidas_quisa || []).length > 0,
  );
  const semAtribuicao = pessoas.filter(
    (p) => (p.carnes_atribuidas || []).length === 0 && (p.carnes_atribuidas_quisa || []).length === 0,
  );
  const porCarne = carnes.map((carne) => ({
    ...carne,
    pessoasSeg: pessoas.filter((p) => (p.carnes_atribuidas || []).includes(carne.nome)),
    pessoasQui: pessoas.filter((p) => (p.carnes_atribuidas_quisa || []).includes(carne.nome)),
  }));
  if (pessoas.length === 0) {
    return (
      <div className="bg-card border border-border rounded-2xl p-10 text-center">
        <p className="text-muted-foreground text-sm">Importe pessoas e atribua carnes para ver o resultado.</p>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {/* Aviso do rodízio de blocos de 3 dias úteis */}
      <div className="flex items-start gap-2 bg-red-600 border border-red-700 rounded-xl px-3 py-2.5 shadow-md">
        <Info className="w-5 h-5 text-white flex-shrink-0 mt-0.5" />
        <p className="text-sm font-bold text-white leading-relaxed">{AVISO_TROCA}</p>
      </div>
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-foreground text-xl tracking-wide">Escala Semanal</h3>
            {periodoLabel && <p className="text-sm text-muted-foreground font-medium">{periodoLabel}</p>}
            <p className="text-xs text-muted-foreground">
              {comAtribuicao.length} de {pessoas.length} com atribuição
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={salvarHistorico} disabled={salvando}>
              <Save className="w-4 h-4 mr-2" /> {salvando ? 'Salvando...' : 'Salvar'}
            </Button>
            <Button variant="outline" size="sm" onClick={exportarCSV}>
              <FileSpreadsheet className="w-4 h-4 mr-2" /> CSV
            </Button>
            <Button variant="outline" size="sm" onClick={enviarPdf} disabled={gerandoPdf}>
              <FileDown className="w-4 h-4 mr-2" /> {gerandoPdf ? 'Gerando...' : pdfPronto ? 'PDF pronto — enviar' : 'Enviar PDF'}
            </Button>
            <Button variant="outline" size="sm" onClick={imprimir}>
              <Printer className="w-4 h-4 mr-2" /> Imprimir
            </Button>
          </div>
        </div>
        {/* Opções de impressão */}
        <div className="bg-muted/40 border border-border rounded-xl p-4 space-y-3">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Configurar impressão</p>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Início do bloco 1</label>
              <Input
                type="date"
                value={dataInicio}
                onChange={(e) => trocarDataInicio(e.target.value)}
                className="w-38 h-8 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Fim do bloco 2</label>
              <Input
                type="date"
                value={dataFim}
                onChange={(e) => setDataFim(e.target.value)}
                className="w-38 h-8 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Orientação</label>
              <div className="flex gap-1">
                {[
                  { val: 'landscape', label: 'Paisagem' },
                  { val: 'portrait', label: 'Retrato' },
                ].map(({ val, label }) => (
                  <button
                    key={val}
                    onClick={() => setOrientacao(val)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      orientacao === val
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background text-foreground border-border hover:bg-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Tamanho da letra</label>
              <div className="flex gap-1">
                {[
                  { val: 'pequeno', label: 'P' },
                  { val: 'medio', label: 'M' },
                  { val: 'grande', label: 'G' },
                ].map(({ val, label }) => (
                  <button
                    key={val}
                    onClick={() => setFontSize(val)}
                    className={`w-9 h-8 rounded-lg text-sm font-semibold border transition-all ${
                      fontSize === val
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background text-foreground border-border hover:bg-muted'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
      {/* Gráfico de ocupação por turno */}
      <GraficoOcupacao pessoas={pessoas} label1={blocosDatas.label1} label2={blocosDatas.label2} />
      {/* Toggle de visão */}
      <div className="flex gap-2 bg-muted p-1 rounded-xl">
        <button
          onClick={() => setVisao('pessoa')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-all ${
            visao === 'pessoa' ? 'bg-card shadow text-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Users className="w-4 h-4" /> Por Pessoa
        </button>
        <button
          onClick={() => setVisao('carne')}
          className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-all ${
            visao === 'carne' ? 'bg-card shadow text-foreground' : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          <Beef className="w-4 h-4" /> Por Peça
        </button>
      </div>
      {/* Visão por Peça */}
      {visao === 'carne' && (
        <div className="space-y-4">
          {carnes.length === 0 && (
            <p className="text-center text-muted-foreground py-6 text-sm">Nenhuma carne cadastrada.</p>
          )}
          {porCarne.map((carne) => (
            <div key={carne.id} className="bg-card border border-border rounded-2xl overflow-hidden">
              <div
                className="px-5 py-3 flex items-center gap-3"
                style={{
                  backgroundColor: (carne.cor || '#888') + '20',
                  borderBottom: `2px solid ${carne.cor || '#888'}40`,
                }}
              >
                <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: carne.cor || '#888' }} />
                <span className="font-semibold text-sm" style={{ color: carne.cor || '#888' }}>
                  {carne.nome}
                </span>
              </div>
              <div className="grid grid-cols-2 divide-x divide-border">
                {[
                  { label: blocosDatas.label1, list: carne.pessoasSeg },
                  { label: blocosDatas.label2, list: carne.pessoasQui },
                ].map(({ label, list }) => (
                  <div key={label} className="p-4">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">{label}</p>
                    {list.length === 0 ? (
                      <p className="text-xs text-muted-foreground">Ninguém</p>
                    ) : (
                      <div className="space-y-1.5">
                        {list.map((p) => (
                          <div key={p.id} className="flex items-center gap-2">
                            <div
                              className="w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold text-white flex-shrink-0"
                              style={{ backgroundColor: carne.cor || '#888' }}
                            >
                              {p.nome.charAt(0).toUpperCase()}
                            </div>
                            <span className="text-sm font-medium">{p.nome}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {/* Visão por Pessoa */}
      {visao === 'pessoa' && comAtribuicao.length > 0 && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-5 py-3 bg-muted/40 border-b border-border">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Com Atribuição</span>
          </div>
          <div className="divide-y divide-border">
            {comAtribuicao.map((p) => (
              <div key={p.id} className="flex items-center gap-4 px-5 py-3.5">
                <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center text-xs font-bold flex-shrink-0">
                  {p.nome.charAt(0).toUpperCase()}
                </div>
                <span className="font-medium text-sm flex-1">{p.nome}</span>
                <div className="flex flex-wrap gap-1.5 justify-end">
                  {(p.carnes_atribuidas || []).map((c) => (
                    <span
                      key={'s-' + c}
                      className="px-2.5 py-1 rounded-full text-xs font-medium text-white"
                      style={{ backgroundColor: getCorCarne(c) }}
                    >
                      {c}
                    </span>
                  ))}
                  {(p.carnes_atribuidas_quisa || []).map((c) => (
                    <span
                      key={'q-' + c}
                      className="px-2.5 py-1 rounded-full text-xs font-medium text-white"
                      style={{ backgroundColor: getCorCarne(c) }}
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {visao === 'pessoa' && semAtribuicao.length > 0 && (
        <div className="bg-card border border-border rounded-2xl overflow-hidden">
          <div className="px-5 py-3 bg-muted/40 border-b border-border">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Sem Atribuição</span>
          </div>
          <div className="divide-y divide-border">
            {semAtribuicao.map((p) => (
              <div key={p.id} className="flex items-center gap-4 px-5 py-3.5">
                <div className="w-8 h-8 rounded-lg bg-muted text-muted-foreground flex items-center justify-center text-xs font-bold flex-shrink-0">
                  {p.nome.charAt(0).toUpperCase()}
                </div>
                <span className="text-sm text-muted-foreground">{p.nome}</span>
                <span className="ml-auto text-xs text-muted-foreground bg-muted px-2 py-1 rounded-full">Sem carne</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
