const toTextList = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [])
    .filter((item): item is string => typeof item === 'string' && item.trim() !== '')
    .map((item) => item.trim());

/** The perks an employer can tick in the job form, with the names the form uses. */
export const JOB_PERKS: { label: string; isOffered: (job: any) => boolean }[] = [
  { label: 'Company Transport', isOffered: (job) => Boolean(job.transport) },
  { label: 'Bus Facility', isOffered: (job) => Boolean(job.busFacility || job.bus_facility) },
  { label: 'Canteen', isOffered: (job) => Boolean(job.canteen) },
  { label: 'Accommodation', isOffered: (job) => Boolean(job.accommodation) },
  { label: 'PF (Provident Fund)', isOffered: (job) => Boolean(job.pf) },
  { label: 'ESIC Insurance', isOffered: (job) => Boolean(job.esic) },
  { label: 'Free Uniform & Shoes', isOffered: (job) => Boolean(job.uniform) },
  { label: 'Overtime Pay', isOffered: (job) => Boolean(job.overtime) },
  { label: 'Medical Insurance', isOffered: (job) => Boolean(job.medicalInsurance || job.medical_insurance) },
  {
    // One tick in the form saves both kinds of bonus
    label: 'Performance Bonus',
    isOffered: (job) => Boolean(job.joiningBonus || job.joining_bonus || job.attendanceBonus || job.attendance_bonus),
  },
];

/** Every perk selected for a job: the ticked ones first, then the ones the employer typed in, without repeats. */
export const getJobPerks = (job: any): string[] => {
  const ticked = JOB_PERKS.filter((perk) => perk.isOffered(job)).map((perk) => perk.label);
  const seen = new Set<string>();
  return [...ticked, ...toTextList(job.perks)].filter((perk) => {
    const key = perk.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
