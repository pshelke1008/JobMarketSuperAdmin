import React, { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useToast } from '../../../hooks/useToast';
import { showDate } from '../../../utils/adminDates';
import { safeWebLink } from '../../../utils/helpers';
import { CompanyDefaultLogo } from '../../../components/company/CompanyDefaultLogo';
import { AdminConfirmationModal } from '../components/AdminConfirmationModal';
import { ListState, TablePager } from '../components/ListParts';
import { useLiveData } from '../hooks/useLiveData';
import { AdminApiService, CompanyCheck, CompanyList, CompanyView } from '../services/adminApi';

const LIMIT = 10;
const VIEWS: { id: CompanyView; label: string; empty: string }[] = [
  { id: 'waiting', label: 'To verify', empty: 'No company is waiting to be verified.' },
  { id: 'changes', label: 'New names and GST numbers', empty: 'No change is waiting for approval.' },
  { id: 'verified', label: 'Verified', empty: 'No company has been verified yet.' },
  { id: 'rejected', label: 'Turned down', empty: 'No company has been turned down.' },
  { id: 'all', label: 'All', empty: 'No employer has given a company name yet.' },
];

type Action = 'verify' | 'reject' | 'remove' | 'approveChange' | 'rejectChange';

const ACTIONS: Record<Action, { title: string; confirm: string; done: string; needsReason?: boolean; effect: string }> = {
  verify: {
    title: 'Verify this company?', confirm: 'Verify', done: 'is now verified',
    effect: 'The verified badge will show on its page and all its jobs.',
  },
  reject: {
    title: 'Turn this company down?', confirm: 'Turn down', done: 'was turned down', needsReason: true,
    effect: 'It gets no badge. Its jobs stay as they are. It comes back here when the employer corrects the details.',
  },
  remove: {
    title: 'Remove the verification?', confirm: 'Remove', done: 'is no longer verified', needsReason: true,
    effect: 'The badge disappears from its page and jobs. Its jobs stay live.',
  },
  approveChange: {
    title: 'Approve this change?', confirm: 'Approve', done: 'was changed',
    effect: 'It takes effect at once, on the company page and on every job.',
  },
  rejectChange: {
    title: 'Refuse this change?', confirm: 'Refuse', done: 'stays as it is', needsReason: true,
    effect: 'The company keeps its current name and GST number.',
  },
};

const Detail: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div style={{ minWidth: 0 }}>
    <dt style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{label}</dt>
    <dd style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-primary)', overflowWrap: 'anywhere' }}>{children || 'Not given'}</dd>
  </div>
);

/** A value the employer wants to change, old beside new. */
const Change: React.FC<{ label: string; from: string | null; to: string }> = ({ label, from, to }) => (
  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', fontSize: '14px', overflowWrap: 'anywhere' }}>
    <span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>{label}</span>
    <span>{from || 'Not given'}</span>
    <ArrowRight size={14} aria-label="to" />
    <strong>{to}</strong>
  </div>
);

const buttonStyle: React.CSSProperties = { padding: '8px 14px', fontSize: '13px' };

const CompanyCard: React.FC<{ company: CompanyCheck; onAct: (action: Action) => void }> = ({ company, onAct }) => {
  const { change } = company;
  const website = safeWebLink(company.website);
  const isActive = company.account_status === 'ACTIVE';
  return (
    <article style={{ padding: '20px', borderBottom: '1px solid var(--border-light)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
        <CompanyDefaultLogo logoUrl={company.logo || undefined} companyName={company.name} size={44} borderRadius="8px" />
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 800, overflowWrap: 'anywhere' }}>{company.name}</h2>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            Registered {showDate(company.registered_at)}, {company.job_count} {company.job_count === 1 ? 'job' : 'jobs'} posted
          </div>
        </div>
        {!isActive && <span className="status-badge status-blocked">Account {company.account_status.toLowerCase()}</span>}
        {company.verified ? (
          <span className="status-badge status-active">Verified</span>
        ) : company.rejected_at ? (
          <span className="status-badge status-blocked">Turned down</span>
        ) : (
          <span className="status-badge status-pending">Not verified yet</span>
        )}
      </div>

      {company.same_name_count > 0 && (
        <div role="note" style={{ padding: '10px 12px', borderRadius: '8px', background: 'var(--warning-light)', color: 'var(--warning)', fontSize: '13px', fontWeight: 600 }}>
          {company.same_name_count === 1 ? 'Another company or account already uses' : `${company.same_name_count} other companies or accounts already use`}{' '}
          the name {change?.newName || company.name}. Check that this one is genuine.
        </div>
      )}

      {change && (
        <div style={{ padding: '12px', border: '1px solid var(--border)', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
            Change asked for on {showDate(change.requestedAt)}. The old value is still in use.
          </div>
          {change.newName && <Change label="Name" from={change.oldName} to={change.newName} />}
          {change.newGstNumber && <Change label="GST number" from={change.oldGstNumber} to={change.newGstNumber} />}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            <button type="button" className="btn btn-primary" style={buttonStyle} onClick={() => onAct('approveChange')}>Approve change</button>
            <button type="button" className="btn btn-outline" style={{ ...buttonStyle, color: 'var(--danger)' }} onClick={() => onAct('rejectChange')}>Refuse change</button>
          </div>
        </div>
      )}

      <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
        <Detail label="GST number">{company.gst_number}</Detail>
        <Detail label="Website">
          {website ? <a href={website} target="_blank" rel="noopener noreferrer">{company.website}</a> : company.website}
        </Detail>
        <Detail label="Contact person">{company.contact_person}</Detail>
        <Detail label="Account email">{company.account_email}</Detail>
        <Detail label="Account phone">{company.account_phone}</Detail>
        {company.email && company.email !== company.account_email && <Detail label="Company email">{company.email}</Detail>}
        {company.phone && company.phone !== company.account_phone && <Detail label="Company phone">{company.phone}</Detail>}
        <Detail label="Address">{[company.address, company.city, company.midc_zone].filter(Boolean).join(', ')}</Detail>
        <Detail label="Industry">{company.industry}</Detail>
        <Detail label="Company type">{company.company_type}</Detail>
      </dl>

      {company.verified && (
        <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
          Verified on {showDate(company.verified_at)} by {company.verified_by_name || 'an admin whose account was deleted'}
        </div>
      )}
      {!company.verified && company.rejected_at && (
        <div style={{ fontSize: '13px', color: 'var(--danger)', overflowWrap: 'anywhere' }}>
          Turned down on {showDate(company.rejected_at)}: {company.reject_reason}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {company.verified ? (
          <button type="button" className="btn btn-outline" style={{ ...buttonStyle, color: 'var(--danger)' }} onClick={() => onAct('remove')}>Remove verification</button>
        ) : (
          <>
            {isActive && <button type="button" className="btn btn-primary" style={buttonStyle} onClick={() => onAct('verify')}>Verify company</button>}
            {!company.rejected_at && (
              <button type="button" className="btn btn-outline" style={{ ...buttonStyle, color: 'var(--danger)' }} onClick={() => onAct('reject')}>Turn down</button>
            )}
          </>
        )}
      </div>
    </article>
  );
};

/** Where admins verify companies and decide about new names and GST numbers. */
export const CompanyChecksPage: React.FC = () => {
  const { showToast } = useToast();
  const [view, setView] = useState<CompanyView>('waiting');
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  // The company is kept as it was when the question opened, so a refresh cannot swap what is being decided
  const [asking, setAsking] = useState<{ action: Action; company: CompanyCheck } | null>(null);
  const [reason, setReason] = useState('');
  const [working, setWorking] = useState(false);

  const query = { view, search, page, limit: LIMIT };
  const { data, error, loading, reload } = useLiveData<CompanyList>(() => AdminApiService.getCompanies(query), JSON.stringify(query));
  const companies = data?.data || [];
  const lastPage = Math.max(1, Math.ceil((data?.total || 0) / LIMIT));
  if (data && page > lastPage) setPage(lastPage); // The last one on this page was just decided

  const ask = (action: Action, company: CompanyCheck) => {
    setReason('');
    setAsking({ action, company });
  };

  const decide = async () => {
    if (!asking || working) return;
    const { action, company } = asking;
    if (ACTIONS[action].needsReason && !reason.trim()) {
      showToast('Write a reason. The employer will see it.', 'warning');
      return;
    }
    setWorking(true);
    try {
      if (action === 'verify') await AdminApiService.verifyCompany(company);
      else if (action === 'approveChange') await AdminApiService.approveCompanyChange(company.change!.id);
      else if (action === 'rejectChange') await AdminApiService.rejectCompanyChange(company.change!.id, reason.trim());
      else await AdminApiService.rejectCompany(company.employer_id, reason.trim());
      showToast(`${company.name} ${ACTIONS[action].done}`, 'success');
    } catch (failure: any) {
      showToast(failure.message || 'The company could not be changed', 'error');
    } finally {
      setWorking(false);
      setAsking(null);
      reload();
      window.dispatchEvent(new Event('notifications-updated')); // The number in the side menu
    }
  };

  const question = asking && ACTIONS[asking.action];
  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '800', color: 'var(--text-primary)' }}>Company Checks</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '4px' }}>Verify companies, and approve new names and GST numbers before anyone sees them</p>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }} role="group" aria-label="Which companies to show">
        {VIEWS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className={`btn ${view === id ? 'btn-primary' : 'btn-outline'}`}
            style={buttonStyle}
            aria-pressed={view === id}
            onClick={() => { setView(id); setPage(1); }}
          >
            {label}{data ? ` (${data.counts[id]})` : ''}
          </button>
        ))}
      </div>

      <div className="admin-card" style={{ marginBottom: '24px' }}>
        <form
          onSubmit={(e) => { e.preventDefault(); setSearch(searchText.trim()); setPage(1); reload(); }}
          className="filter-toolbar"
          style={{ background: 'var(--surface)' }}
        >
          <input
            type="text"
            aria-label="Search companies"
            placeholder="Search by company, GST number, person or email..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="navbar-search-input"
            style={{ flex: 1, minWidth: '220px', paddingLeft: '12px' }}
          />
          <button type="submit" className="btn btn-primary" style={buttonStyle}>Search</button>
        </form>
      </div>

      <div className="admin-card">
        <ListState
          loading={loading} error={error} hasData={Boolean(data)} empty={companies.length === 0} onRetry={reload}
          emptyText={search ? 'No company in this list matches the search.' : VIEWS.find(({ id }) => id === view)!.empty}
        >
          {companies.map((company) => (
            <CompanyCard key={company.employer_id} company={company} onAct={(action) => ask(action, company)} />
          ))}
          <TablePager shown={companies.length} total={data?.total || 0} what="companies" page={page} limit={LIMIT} onPage={setPage} />
        </ListState>
      </div>

      <AdminConfirmationModal
        isOpen={Boolean(asking)}
        title={question?.title || ''}
        confirmText={question?.confirm}
        variant={question?.needsReason ? 'danger' : 'success'}
        icon={question?.needsReason ? undefined : <ShieldCheck size={26} />}
        loading={working}
        onConfirm={decide}
        onCancel={() => { if (!working) setAsking(null); }}
        message={asking && question && (
          <div>
            <strong>{asking.company.name}</strong>
            {asking.action === 'approveChange' && asking.company.change?.newName && <> becomes <strong>{asking.company.change.newName}</strong></>}
            <br />
            {question.effect}
            {question.needsReason && (
              <label style={{ display: 'block', marginTop: '14px', textAlign: 'left', fontWeight: 700, color: '#334155' }}>
                Reason, shown to the employer
                <textarea
                  autoFocus
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', marginTop: '6px', padding: '10px', border: '1px solid #CBD5E1', borderRadius: '8px', font: 'inherit', fontWeight: 400, resize: 'vertical' }}
                />
              </label>
            )}
          </div>
        )}
      />
    </div>
  );
};
export default CompanyChecksPage;
