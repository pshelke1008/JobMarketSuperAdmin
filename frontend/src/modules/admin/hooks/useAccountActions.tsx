import React, { useCallback, useRef, useState } from 'react';
import { ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import { useToast } from '../../../hooks/useToast';
import { AdminConfirmationModal } from '../components/AdminConfirmationModal';
import { AdminApiService } from '../services/adminApi';

type Question = Pick<React.ComponentProps<typeof AdminConfirmationModal>, 'title' | 'message' | 'confirmText' | 'variant' | 'icon'> & {
  onConfirm: () => Promise<void>;
};

const BLOCK_EFFECT = {
  user: 'The user will be immediately logged out and prevented from accessing the platform or applying to jobs.',
  worker: 'The worker will be prevented from logging in, applying to jobs, and accessing their profile.',
  employer: 'The employer will be blocked from posting jobs, accessing applicants, and managing company listings.',
};

/** Opening a profile, blocking, activating and deleting an account: the same on the user, worker and employer pages. */
export function useAccountActions(kind: keyof typeof BLOCK_EFFECT, onChanged: () => void) {
  const { showToast } = useToast();
  const [profile, setProfile] = useState<any>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [question, setQuestion] = useState<Question | null>(null);
  const [working, setWorking] = useState(false);
  const wanted = useRef<string | null>(null);

  const closeProfile = useCallback(() => {
    wanted.current = null;
    setProfileOpen(false);
  }, []);

  const openProfile = useCallback(async (userId: string) => {
    wanted.current = userId;
    setProfile(null); // Never the last person's profile under a new one
    setProfileLoading(true);
    setProfileOpen(true);
    try {
      const details = await AdminApiService.getUser(userId);
      if (wanted.current === userId) setProfile(details);
    } catch (error: any) {
      if (wanted.current !== userId) return;
      showToast(error.message || 'The profile could not be loaded', 'error');
      setProfileOpen(false);
    } finally {
      if (wanted.current === userId) setProfileLoading(false);
    }
  }, [showToast]);

  const confirm = async () => {
    if (!question || working) return;
    setWorking(true);
    try {
      await question.onConfirm();
      onChanged();
    } catch (error: any) {
      showToast(error.message || 'The account could not be changed', 'error');
    } finally {
      setWorking(false);
      setQuestion(null);
    }
  };

  const changeStatus = (userId: string, status: 'ACTIVE' | 'INACTIVE' | 'BLOCKED', name?: string) => {
    const block = status === 'BLOCKED';
    setQuestion({
      title: block ? `Block this ${kind}?` : `Activate this ${kind}?`,
      icon: block ? <ShieldAlert size={28} /> : <ShieldCheck size={28} />,
      variant: block ? 'danger' : 'success',
      confirmText: block ? 'Yes, Block Account' : 'Yes, Activate Account',
      message: (
        <div>
          Are you sure you want to {block ? 'block' : 'activate'} <strong>"{name || `this ${kind}`}"</strong>?
          <br />
          {block ? BLOCK_EFFECT[kind] : `The ${kind} will be able to log in and use the platform again.`}
        </div>
      ),
      onConfirm: async () => {
        await AdminApiService.updateUserStatus(userId, block ? 'BLOCKED' : 'ACTIVE');
        showToast(`${name || 'The account'} is now ${block ? 'blocked' : 'active'}`, 'success');
        if (wanted.current === userId) {
          const details = await AdminApiService.getUser(userId).catch(() => null);
          if (details && wanted.current === userId) setProfile(details);
        }
      },
    });
  };

  const deleteAccount = (userId: string, name?: string) => setQuestion({
    title: `Permanently delete this ${kind}?`,
    icon: <Trash2 size={28} />,
    variant: 'danger',
    confirmText: 'Yes, Delete Permanently',
    message: (
      <div>
        Are you sure you want to delete <strong>"{name || `this ${kind}`}"</strong>?
        <br />
        <span style={{ color: '#dc2626', fontWeight: '600' }}>
          Warning: This will permanently remove their profile, jobs, and applications. This action cannot be undone.
        </span>
      </div>
    ),
    onConfirm: async () => {
      await AdminApiService.deleteUser(userId);
      showToast(`${name || 'The account'} was permanently deleted`, 'success');
      closeProfile();
    },
  });

  const dialog = (
    <AdminConfirmationModal
      isOpen={Boolean(question)}
      title={question?.title || ''}
      message={question?.message || ''}
      confirmText={question?.confirmText}
      cancelText="Cancel"
      variant={question?.variant}
      icon={question?.icon}
      loading={working}
      onConfirm={confirm}
      onCancel={() => { if (!working) setQuestion(null); }}
    />
  );

  return { profile, profileOpen, profileLoading, openProfile, closeProfile, changeStatus, deleteAccount, dialog };
}
