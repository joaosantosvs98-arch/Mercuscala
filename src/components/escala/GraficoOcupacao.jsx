import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, CartesianGrid } from 'recharts';
export default function GraficoOcupacao({ pessoas, label1 = 'Bloco 1', label2 = 'Bloco 2' }) {
  const segQua = pessoas.filter((p) => (p.carnes_atribuidas || []).length > 0).length;
  const quiSab = pessoas.filter((p) => (p.carnes_atribuidas_quisa || []).length > 0).length;
  const data = [
    { turno: label1, pessoas: segQua, cor: '#3b82f6' },
    { turno: label2, pessoas: quiSab, cor: '#f59e0b' },
  ];
  const maxVal = Math.max(segQua, quiSab, 1);
  return (
    <div className="bg-card border border-border rounded-2xl p-5">
      <h4 className="font-semibold text-foreground text-sm mb-1">Ocupação por Bloco</h4>
      <p className="text-xs text-muted-foreground mb-4">
        Pessoas alocadas em cada bloco — ajuda a identificar gargalos.
      </p>
      <div className="h-56 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey="turno"
              tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
              axisLine={{ stroke: 'hsl(var(--border))' }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
              axisLine={false}
              tickLine={false}
              domain={[0, maxVal + 1]}
            />
            <Tooltip
              cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }}
              contentStyle={{
                background: 'hsl(var(--popover))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '0.75rem',
                fontSize: '12px',
                color: 'hsl(var(--popover-foreground))',
              }}
              formatter={(v) => [`${v} pessoa(s)`, 'Alocadas']}
            />
            <Bar dataKey="pessoas" radius={[6, 6, 0, 0]} maxBarSize={80}>
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.cor} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
