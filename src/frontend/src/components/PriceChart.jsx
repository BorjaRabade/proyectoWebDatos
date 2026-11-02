import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDate, formatPrice } from '../utils/format';

// Paleta categórica validada (8 tonos en orden fijo); los valores claro/oscuro están en styles.css
const MAX_SERIES = 8;

/**
 * Histórico de la edición estándar: una línea por tienda. El color sigue a la tienda
 * (orden alfabético estable), así que filtrar no repinta las series que quedan.
 */
const PriceChart = ({ history, currency }) => {
  const { t, i18n } = useTranslation();

  const { rows, shops } = useMemo(() => {
    const points = history.filter((p) => p.edition === 'Standard' && p.converted_price != null);
    const shopNames = [...new Set(points.map((p) => p.shop))].sort().slice(0, MAX_SERIES);
    const byDay = new Map();
    for (const point of points) {
      if (!shopNames.includes(point.shop)) continue;
      const day = point.capture_date.slice(0, 10);
      const row = byDay.get(day) || { day };
      // Si hay varias capturas el mismo día se conserva la más baja
      row[point.shop] = Math.min(row[point.shop] ?? Infinity, point.converted_price);
      byDay.set(day, row);
    }
    return { rows: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)), shops: shopNames };
  }, [history]);

  if (rows.length === 0) return <p className="muted">{t('game.history_empty')}</p>;

  const money = (value) => formatPrice(value, currency, i18n.language);
  const day = (value) => formatDate(value, i18n.language, { day: 'numeric', month: 'short' });

  return (
    <div className="chart" role="img" aria-label={t('game.history_title')}>
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={rows} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="day" tickFormatter={day} stroke="var(--text-muted)" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} />
          <YAxis tickFormatter={money} width={80} stroke="var(--text-muted)" tick={{ fill: 'var(--text-secondary)', fontSize: 12 }} domain={['auto', 'auto']} />
          <Tooltip
            formatter={(value, name) => [money(value), name]}
            labelFormatter={(value) => formatDate(value, i18n.language)}
            contentStyle={{ background: 'var(--surface-1)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-primary)' }}
            cursor={{ stroke: 'var(--text-muted)', strokeDasharray: '4 4' }}
          />
          {/* El texto de la leyenda usa el color de texto; el color de la serie solo va en el marcador */}
          <Legend wrapperStyle={{ fontSize: 13 }}
                  formatter={(value) => <span style={{ color: 'var(--text-secondary)' }}>{value}</span>} />
          {shops.map((shop, index) => {
            const color = `var(--series-${index + 1})`;
            return (
              <Line key={shop} type="monotone" dataKey={shop} name={shop}
                    stroke={color} strokeWidth={2}
                    dot={rows.length < 3 ? { r: 5, fill: color, strokeWidth: 2, stroke: 'var(--surface-1)' } : false}
                    activeDot={{ r: 5, fill: color, strokeWidth: 2, stroke: 'var(--surface-1)' }}
                    connectNulls isAnimationActive={false} />
            );
          })}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export default PriceChart;
