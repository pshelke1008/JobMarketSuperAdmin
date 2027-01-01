import React from 'react';
import { Check } from 'lucide-react';
import { getJobPerks } from '../../../utils/jobPerks';

/** The perks the employer selected or typed in for a job. */
export const JobPerkChips: React.FC<{ job: any }> = ({ job }) => {
  const perks = getJobPerks(job);
  if (perks.length === 0) {
    return <div style={{ fontSize: '12.5px', color: '#64748b' }}>No perks selected by the employer</div>;
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '12.5px' }}>
      {perks.map((perk) => (
        <span
          key={perk}
          style={{
            padding: '6px 12px',
            borderRadius: '8px',
            background: '#dbeafe',
            color: '#1d4ed8',
            border: '1px solid #bfdbfe',
            fontWeight: '600',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            overflowWrap: 'anywhere',
          }}
        >
          <Check size={14} style={{ color: '#2563eb', flexShrink: 0 }} />
          {perk}
        </span>
      ))}
    </div>
  );
};
