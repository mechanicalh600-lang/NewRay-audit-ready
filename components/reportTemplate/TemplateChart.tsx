import React from 'react';
import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  LineChart,
  Line,
  AreaChart,
  Area,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell,
  ResponsiveContainer,
} from 'recharts';
import type { ReportElement } from '../../services/reportTemplates';
import type { ChartDatum } from '../../utils/reportTemplateRuntime';

const DEFAULT_PALETTE = ['#800020', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#dc2626', '#0ea5e9'];

interface Props {
  el: ReportElement;
  data: ChartDatum[];
}

export const TemplateChart: React.FC<Props> = ({ el, data }) => {
  const palette: string[] = el.props.chartPalette?.length ? el.props.chartPalette : DEFAULT_PALETTE;
  const height = Math.max(120, el.layout.height - 8);

  const common = (
    <ResponsiveContainer width="100%" height={height}>
      {el.type === 'CHART_BAR' ? (
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          {el.props.showGrid !== false && <CartesianGrid strokeDasharray="3 3" />}
          <XAxis dataKey="name" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip />
          {el.props.showLegend !== false && <Legend />}
          <Bar dataKey="value" fill={palette[0]} radius={[4, 4, 0, 0]} />
        </BarChart>
      ) : el.type === 'CHART_PIE' ? (
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius="70%" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
            {data.map((_, i) => (
              <Cell key={i} fill={palette[i % palette.length]} />
            ))}
          </Pie>
          <Tooltip />
          {el.props.showLegend !== false && <Legend />}
        </PieChart>
      ) : el.type === 'CHART_LINE' ? (
        <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          {el.props.showGrid !== false && <CartesianGrid strokeDasharray="3 3" />}
          <XAxis dataKey="name" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip />
          <Line type="monotone" dataKey="value" stroke={palette[0]} strokeWidth={2} dot={{ r: 3 }} />
        </LineChart>
      ) : el.type === 'CHART_AREA' ? (
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          {el.props.showGrid !== false && <CartesianGrid strokeDasharray="3 3" />}
          <XAxis dataKey="name" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip />
          <Area type="monotone" dataKey="value" stroke={palette[0]} fill={palette[0]} fillOpacity={0.3} />
        </AreaChart>
      ) : (
        <RadarChart data={data}>
          <PolarGrid />
          <PolarAngleAxis dataKey="name" tick={{ fontSize: 10 }} />
          <PolarRadiusAxis tick={{ fontSize: 9 }} />
          <Radar dataKey="value" stroke={palette[0]} fill={palette[0]} fillOpacity={0.4} />
          <Tooltip />
        </RadarChart>
      )}
    </ResponsiveContainer>
  );

  return <div className="w-full h-full p-1">{common}</div>;
};
