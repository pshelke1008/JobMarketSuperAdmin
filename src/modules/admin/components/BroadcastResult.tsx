import React from 'react';
import type { Broadcast, BroadcastChannel, BroadcastChannelResult } from '../services/adminApi';

const STALLED_AFTER_MS = 6 * 60 * 1000;
const NAMES: Record<BroadcastChannel, string> = { IN_APP: 'In-App', EMAIL: 'Email', PUSH: 'Push' };
const COLORS = { good: '#15803d', bad: '#b91c1c', busy: '#b45309', none: '#64748b' };

/** Sent only when every person on every channel was reached. */
export const describeBroadcast = (broadcast: Broadcast): { label: string; tone: keyof typeof COLORS } => {
  if (!broadcast.results) return { label: 'Not recorded', tone: 'none' };
  if (!broadcast.totalRecipients) return { label: 'Nobody matched', tone: 'none' };
  const results = Object.values(broadcast.results);
  const sum = (key: 'sent' | 'failed' | 'skipped' | 'waiting') => results.reduce((total, result) => total + result[key], 0);
  if (sum('waiting')) return { label: 'Sending…', tone: 'busy' };
  if (!sum('sent')) return { label: 'Not delivered', tone: 'bad' };
  if (sum('failed')) return { label: 'Partly failed', tone: 'bad' };
  if (sum('skipped')) return { label: 'Partly sent', tone: 'busy' };
  return { label: 'Sent', tone: 'good' };
};

export const BroadcastStatusLabel: React.FC<{ broadcast: Broadcast }> = ({ broadcast }) => {
  const { label, tone } = describeBroadcast(broadcast);
  return <span style={{ fontSize: '11px', fontWeight: 700, color: COLORS[tone], whiteSpace: 'nowrap' }}>{label}</span>;
};

const sentText = (channel: BroadcastChannel, result: BroadcastChannelResult): string => {
  if (channel === 'IN_APP') return `${result.sent} of ${result.total} delivered`;
  if (channel === 'PUSH') return `${result.sent} of ${result.total} accepted by Firebase`;
  const via = Object.entries(result.via).map(([name, count]) => `${count} by ${name}`).join(', ');
  return `${result.sent} of ${result.total} accepted${via ? ` (${via})` : ''}`;
};

/** What happened on each channel, with the reasons people were not reached. */
export const BroadcastResultDetails: React.FC<{ broadcast: Broadcast }> = ({ broadcast }) => {
  if (!broadcast.results) {
    return <div style={{ fontSize: '11px', color: COLORS.none }}>Sent before results were recorded, so nobody knows who got it.</div>;
  }
  const stalled = !broadcast.finished && broadcast.lastProgressAt
    && Date.now() - new Date(broadcast.lastProgressAt).getTime() > STALLED_AFTER_MS;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', color: '#334155' }}>
      {broadcast.channels.map((channel) => {
        const result = broadcast.results![channel];
        if (!result) return null;
        return (
          <div key={channel}>
            <strong>{NAMES[channel]}:</strong> {sentText(channel, result)}
            {result.waiting > 0 && <span style={{ color: COLORS.busy }}> · {result.waiting} waiting</span>}
            {result.failed > 0 && <span style={{ color: COLORS.bad }}> · {result.failed} failed</span>}
            {result.skipped > 0 && <span style={{ color: COLORS.none }}> · {result.skipped} could not be sent to</span>}
            {result.reasons.map((item) => (
              <div key={`${item.status}-${item.reason}`} style={{ fontSize: '11px', color: item.status === 'failed' ? COLORS.bad : COLORS.none, paddingLeft: '10px', overflowWrap: 'anywhere' }}>
                {item.count} {item.status === 'waiting' ? 'will be tried again' : item.status === 'sent' ? 'sent another way' : item.status}: {item.reason}
              </div>
            ))}
          </div>
        );
      })}
      {stalled && <div style={{ color: COLORS.bad }}>Nothing has moved for a while. Check that the backend is running.</div>}
    </div>
  );
};
