import React, { useState, useMemo } from 'react';

export interface LineChartSeries {
  key: string;
  label: string;
  color: string;
  data: number[];
}

export interface LineChartWithNumbersProps {
  title: string;
  subtitle?: string;
  categories: string[]; // X-axis labels
  series: LineChartSeries[];
  height?: number;
  timeRange?: '14d' | '30d' | 'monthly';
  onTimeRangeChange?: (range: '14d' | '30d' | 'monthly') => void;
  summaryBadges?: React.ReactNode;
}

export const LineChartWithNumbers: React.FC<LineChartWithNumbersProps> = ({
  title,
  subtitle,
  categories = [],
  series = [],
  height = 300,
  timeRange = '14d',
  onTimeRangeChange,
  summaryBadges
}) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  // Normalize categories safely
  const safeCategories = useMemo(() => {
    if (Array.isArray(categories) && categories.length > 0) {
      return categories.map((c) => String(c ?? ''));
    }
    return ['No Data'];
  }, [categories]);

  // Normalize series safely: ensure data is always a valid number array
  const safeSeries = useMemo(() => {
    if (!Array.isArray(series) || series.length === 0) return [];
    return series.map((s, idx) => ({
      key: s?.key || `series-${idx}`,
      label: s?.label || `Series ${idx + 1}`,
      color: s?.color || '#1B4FDF',
      data: Array.isArray(s?.data)
        ? s.data.map((v) => {
            const num = Number(v);
            return isNaN(num) ? 0 : num;
          })
        : []
    }));
  }, [series]);

  const numPoints = safeCategories.length;

  // Empty state fallback
  if (safeSeries.length === 0 || numPoints === 0) {
    return (
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: 0,
          border: '1px solid #E2E8F0',
          padding: '24px',
          textAlign: 'center',
          color: '#64748B',
          fontSize: '13px'
        }}
      >
        <p style={{ margin: 0 }}>No trend data available for this range.</p>
      </div>
    );
  }

  // Calculate global maximum across all series for proper scaling
  let rawMax = 0;
  safeSeries.forEach((s) => {
    s.data.forEach((v) => {
      if (typeof v === 'number' && !isNaN(v) && v > rawMax) {
        rawMax = v;
      }
    });
  });

  // Calculate nice Y-axis upper bound
  const calcNiceMax = (m: number): number => {
    if (isNaN(m) || m <= 0) return 5;
    if (m <= 5) return 5;
    if (m <= 10) return 10;
    if (m <= 25) return 25;
    if (m <= 50) return 50;
    if (m <= 100) return 100;
    const magnitude = Math.pow(10, Math.floor(Math.log10(m)));
    return Math.max(5, Math.ceil(m / magnitude) * magnitude);
  };

  const maxY = calcNiceMax(rawMax);
  
  // Every maximum above divides by 5, so the lines are evenly spaced whole numbers
  const yTicks = [0, 1, 2, 3, 4, 5].map((step) => (maxY / 5) * step);

  // SVG Layout constants
  const svgWidth = 840;
  const svgHeight = Math.max(220, height - 60);
  const padLeft = 45;
  const padRight = 35;
  const padTop = 32;
  const padBottom = 34;

  const chartW = Math.max(100, svgWidth - padLeft - padRight);
  const chartH = Math.max(100, svgHeight - padTop - padBottom);

  const getX = (index: number) => {
    if (numPoints <= 1) return padLeft + chartW / 2;
    const safeIdx = Math.max(0, Math.min(index, numPoints - 1));
    return padLeft + (safeIdx / (numPoints - 1)) * chartW;
  };

  const getY = (val: number) => {
    const num = Number(val);
    if (isNaN(num) || maxY <= 0) return padTop + chartH;
    const clamped = Math.max(0, Math.min(num, maxY));
    return padTop + chartH - (clamped / maxY) * chartH;
  };

  const keepBetween = (value: number, a: number, b: number) => Math.min(Math.max(value, Math.min(a, b)), Math.max(a, b));

  /** Where the number of a point goes, or null when it would cover another number or the dates. The tooltip has them all. */
  const getNumberY = (seriesIdx: number, idx: number): number | null => {
    const y = getY(safeSeries[seriesIdx].data[idx]);
    if (seriesIdx === 0) return y - 10;
    const firstY = getY(safeSeries[0].data[idx]);
    if (y === firstY) return null;
    if (y > firstY && y + 16 <= padTop + chartH) return y + 16;
    return Math.abs(y - firstY) >= 14 ? y - 10 : null;
  };

  // Generate smooth cubic bezier SVG path. The curve never goes past the two points it joins, so not below zero.
  const generateSmoothPath = (data: number[]) => {
    if (!Array.isArray(data) || data.length === 0) return '';
    const points = data.map((val, idx) => ({ x: getX(idx), y: getY(val) }));
    if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

    let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i === 0 ? 0 : i - 1];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = keepBetween(p1.y + (p2.y - p0.y) / 6, p1.y, p2.y);

      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = keepBetween(p2.y - (p3.y - p1.y) / 6, p1.y, p2.y);

      path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return path;
  };

  // Determine step interval for X-axis labels to prevent text collision
  const xLabelStep = numPoints > 20 ? 4 : numPoints > 10 ? 2 : 1;

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: 0,
        border: '1px solid #E2E8F0',
        padding: '18px 20px',
        boxShadow: '0 1px 3px rgba(0, 0, 0, 0.04)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        position: 'relative'
      }}
    >
      {/* Chart Header & Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#0F172A', margin: 0, letterSpacing: '-0.2px' }}>
              {title}
            </h3>
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: '800',
                textTransform: 'uppercase',
                padding: '2px 7px',
                borderRadius: '4px',
                backgroundColor: '#EFF6FF',
                color: '#1B4FDF',
                letterSpacing: '0.4px'
              }}
            >
              Real-Time
            </span>
          </div>
          {subtitle && (
            <p style={{ fontSize: '12px', color: '#64748B', margin: '3px 0 0 0' }}>
              {subtitle}
            </p>
          )}
        </div>

        {/* Right side: Time Range Switcher & Legend */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          {/* Series Legend */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            {safeSeries.map((s) => (
              <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '700', color: '#334155' }}>
                <span style={{ width: '10px', height: '10px', backgroundColor: s.color, borderRadius: '50%' }} />
                <span>{s.label}</span>
              </div>
            ))}
          </div>

          {/* Time Range Selector Buttons */}
          {onTimeRangeChange && (
            <div
              style={{
                display: 'inline-flex',
                backgroundColor: '#F1F5F9',
                padding: '2px',
                borderRadius: 0,
                border: '1px solid #CBD5E1',
                gap: '2px'
              }}
            >
              {(['14d', '30d', 'monthly'] as const).map((r) => {
                const label = r === '14d' ? '14 Days' : r === '30d' ? '30 Days' : 'Monthly';
                const isActive = timeRange === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onTimeRangeChange(r)}
                    style={{
                      border: 'none',
                      backgroundColor: isActive ? '#1B4FDF' : 'transparent',
                      color: isActive ? '#FFFFFF' : '#475569',
                      fontSize: '11px',
                      fontWeight: '700',
                      padding: '4px 9px',
                      borderRadius: 0,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Optional Top Summary Badges */}
      {summaryBadges && (
        <div style={{ borderBottom: '1px solid #F1F5F9', paddingBottom: '12px' }}>
          {summaryBadges}
        </div>
      )}

      {/* Interactive SVG Line Graph */}
      <div style={{ position: 'relative', width: '100%', overflowX: 'auto', userSelect: 'none' }}>
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          style={{ width: '100%', height: 'auto', display: 'block', minWidth: '420px' }}
          onMouseLeave={() => setHoverIndex(null)}
        >
          <defs>
            {safeSeries.map((s) => (
              <linearGradient key={`grad-${s.key}`} id={`grad-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.22" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0.0" />
              </linearGradient>
            ))}
          </defs>

          {/* Horizontal Grid lines & Y-axis labels */}
          {yTicks.map((val, tickIdx) => {
            const y = getY(val);
            return (
              <g key={`ytick-${tickIdx}-${val}`}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + chartW}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                  strokeDasharray={val === 0 ? 'none' : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fontWeight="600"
                  fill="#94A3B8"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {/* X-axis labels */}
          {safeCategories.map((cat, idx) => {
            if (idx % xLabelStep !== 0 && idx !== numPoints - 1) return null;
            const x = getX(idx);
            return (
              <text
                key={`xlabel-${idx}`}
                x={x}
                y={padTop + chartH + 20}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill={hoverIndex === idx ? '#1B4FDF' : '#64748B'}
              >
                {cat}
              </text>
            );
          })}

          {/* Hover Column Guide Line */}
          {hoverIndex !== null && hoverIndex >= 0 && hoverIndex < numPoints && (
            <line
              x1={getX(hoverIndex)}
              y1={padTop}
              x2={getX(hoverIndex)}
              y2={padTop + chartH}
              stroke="#1B4FDF"
              strokeWidth="1.5"
              strokeDasharray="2 2"
              opacity="0.8"
            />
          )}

          {/* Area Fills under Lines (only when 2 or more points exist) */}
          {numPoints >= 2 && safeSeries.map((s) => {
            if (!s.data || s.data.length < 2) return null;
            const linePath = generateSmoothPath(s.data);
            if (!linePath) return null;
            const firstX = getX(0);
            const lastX = getX(s.data.length - 1);
            const bottomY = padTop + chartH;
            const areaPath = `${linePath} L ${lastX.toFixed(1)} ${bottomY.toFixed(1)} L ${firstX.toFixed(1)} ${bottomY.toFixed(1)} Z`;
            return (
              <path
                key={`area-${s.key}`}
                d={areaPath}
                fill={`url(#grad-${s.key})`}
              />
            );
          })}

          {/* Smooth Line Curves */}
          {safeSeries.map((s) => {
            if (!s.data || s.data.length === 0) return null;
            const path = generateSmoothPath(s.data);
            if (!path) return null;
            return (
              <path
                key={`line-${s.key}`}
                d={path}
                fill="none"
                stroke={s.color}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}

          {/* Data Points with Clear Numbers Above Points */}
          {safeSeries.map((s, seriesIdx) => {
            return s.data.map((val, idx) => {
              if (idx >= numPoints) return null;
              const x = getX(idx);
              const y = getY(val);
              const isHovered = hoverIndex === idx;

              const textY = getNumberY(seriesIdx, idx);

              return (
                <g key={`pt-${s.key}-${idx}`}>
                  {/* Outer circle halo on hover */}
                  {isHovered && (
                    <circle
                      cx={x}
                      cy={y}
                      r="9"
                      fill={s.color}
                      opacity="0.2"
                    />
                  )}

                  {/* Main Node Circle */}
                  <circle
                    cx={x}
                    cy={y}
                    r={isHovered ? 5.5 : 4}
                    fill="#FFFFFF"
                    stroke={s.color}
                    strokeWidth="2.5"
                  />

                  {textY !== null && <text
                    x={x}
                    y={textY}
                    textAnchor="middle"
                    fontSize={isHovered ? "11.5" : "10"}
                    fontWeight="800"
                    fill={s.color}
                    style={{ pointerEvents: 'none' }}
                  >
                    {val}
                  </text>}
                </g>
              );
            });
          })}

          {/* Transparent interactive vertical overlay slices for hover detection */}
          {safeCategories.map((_, idx) => {
            const sliceWidth = chartW / Math.max(1, numPoints - 1);
            const x = numPoints <= 1 ? padLeft : getX(idx) - sliceWidth / 2;
            return (
              <rect
                key={`hover-slice-${idx}`}
                x={Math.max(padLeft, x)}
                y={padTop}
                width={numPoints <= 1 ? chartW : sliceWidth}
                height={chartH}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHoverIndex(idx)}
              />
            );
          })}
        </svg>

        {/* Hover Tooltip Popup */}
        {hoverIndex !== null && safeCategories[hoverIndex] && (
          <div
            style={{
              position: 'absolute',
              top: '6px',
              left: `${Math.min(85, Math.max(15, (getX(hoverIndex) / svgWidth) * 100))}%`,
              transform: 'translateX(-50%)',
              backgroundColor: '#0F172A',
              color: '#FFFFFF',
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '11.5px',
              fontWeight: '600',
              boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
              pointerEvents: 'none',
              zIndex: 10,
              display: 'flex',
              flexDirection: 'column',
              gap: '3px'
            }}
          >
            <span style={{ color: '#94A3B8', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              {safeCategories[hoverIndex]}
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {safeSeries.map((s) => (
                <div key={`tip-${s.key}`} style={{ display: 'flex', justifyContent: 'space-between', gap: '10px' }}>
                  <span style={{ color: s.color, fontWeight: '700' }}>{s.label}:</span>
                  <strong style={{ color: '#FFFFFF' }}>{s.data && s.data[hoverIndex] !== undefined ? s.data[hoverIndex] : 0}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
