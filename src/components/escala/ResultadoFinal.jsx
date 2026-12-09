import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Printer, Users, Beef, Save, FileSpreadsheet, Info } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { base44 } from '@/api/supabaseClient';
import { toast } from 'sonner';
import GraficoOcupacao from './GraficoOcupacao';

const AVISO_TROCA = 'A troca da escala é feita toda quarta-feira após o intervalo de almoço.';
export default function ResultadoFinal({ pessoas, carnes }) {
  const [visao, setVisao] = useState('pessoa');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [fontSize, setFontSize] = useState('grande');
  const [orientacao, setOrientacao] = useState('portrait');
  const [salvando, setSalvando] = useState(false);
  const salvarHistorico = async () => {
    if (!dataInicio) {
      toast.error('Informe a data de início antes de salvar.');
      return;
    }
    setSalvando(true);
    const somaDias = (iso, n) => {
      const [y, m, d] = iso.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
    };
    // Regime 5x2, virada na quarta após o almoço: 1º bloco seg–qua até 12h
    // (início a início+2); 2º bloco qua 13:30–sex (início+2 ao fim, sexta = início+4).
    const fimSemana = dataFim && dataFim >= dataInicio ? dataFim : somaDias(dataInicio, 4);
    const segFim = somaDias(dataInicio, 2) < fimSemana ? somaDias(dataInicio, 2) : fimSemana;
    const quiIni = somaDias(dataInicio, 2) <= fimSemana ? somaDias(dataInicio, 2) : fimSemana;
    const registros = [];
    pessoas.forEach((p) => {
      (p.carnes_atribuidas || []).forEach((c) =>
        registros.push({ pessoa_nome: p.nome, carne_nome: c, turno: 'seg_qua', data_inicio: dataInicio, data_fim: segFim }),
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
        (h) => (h.turno === 'seg_qua' && h.data_inicio === dataInicio) || (h.turno === 'qui_sab' && (h.data_inicio === quiIni || h.data_inicio === dataInicio)),
      );
      await base44.entities.EscalaHistorico.bulkCreate(registros);
      for (const h of antigos) await base44.entities.EscalaHistorico.delete(h.id);
      toast.success(antigos.length ? `Semana atualizada: ${registros.length} atribuições.` : `${registros.length} atribuições salvas no histórico!`);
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
  const periodoLabel =
    dataInicio && dataFim
      ? `${formatDate(dataInicio)} a ${formatDate(dataFim)}`
      : dataInicio
        ? formatDate(dataInicio)
        : '';
  const fontSizeMap = {
    pequeno: { body: 14, tag: 13, head: 22, th: 13, td: 15 },
    medio: { body: 20, tag: 18, head: 30, th: 16, td: 22 },
    grande: { body: 30, tag: 26, head: 44, th: 22, td: 30 },
  };
  const fs = fontSizeMap[fontSize];
  const imprimir = () => {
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
<table id="tb"><thead><tr><th>Pe\u00e7a</th><th>Seg \u2013 Qua \u00b7 at\u00e9 12h</th><th>Qua 13:30 \u2013 Sex</th></tr></thead><tbody>${blocos}</tbody></table>
<div class="rodape"><span style="color:#c81e1e">A troca da escala \u00e9 feita toda quarta-feira ap\u00f3s o intervalo de almo\u00e7o.</span><br>Esta escala est\u00e1 sujeita a altera\u00e7\u00f5es em decorr\u00eancia da aus\u00eancia de colaboradores.</div>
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
    const w = window.open('', '_blank');
    w.document.write(html);
    w.document.close();
  };
  const exportarCSV = () => {
    const linhas = [['Pessoa', 'Peça', 'Turno', 'Data Início', 'Data Fim']];
    pessoas.forEach((p) => {
      (p.carnes_atribuidas || []).forEach((c) =>
        linhas.push([p.nome, c, 'Seg – Qua · até 12h', dataInicio || '', dataFim || '']),
      );
      (p.carnes_atribuidas_quisa || []).forEach((c) =>
        linhas.push([p.nome, c, 'Qua 13:30 – Sex', dataInicio || '', dataFim || '']),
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
      {/* Aviso da troca de escala (virada na quarta após o almoço) */}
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
              <label className="text-xs text-muted-foreground">Data início</label>
              <Input
                type="date"
                value={dataInicio}
                onChange={(e) => setDataInicio(e.target.value)}
                className="w-38 h-8 text-sm"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Data fim</label>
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
      <GraficoOcupacao pessoas={pessoas} />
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
                  { label: 'Seg – Qua · até 12h', list: carne.pessoasSeg },
                  { label: 'Qua 13:30 – Sex', list: carne.pessoasQui },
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
