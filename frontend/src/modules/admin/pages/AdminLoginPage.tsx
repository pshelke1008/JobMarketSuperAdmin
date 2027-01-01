import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../../hooks/useAuth';
import { isAdminRole } from '../../../types';
import { useToast } from '../../../hooks/useToast';
import logo from '../../../assets/logo/logo-tagline.svg';
import '../../admin/styles/admin.css';

export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, verifyLoginCode, currentUser } = useAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaToken, setMfaToken] = useState('');
  const [codeMessage, setCodeMessage] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (currentUser) {
      if (isAdminRole(currentUser.role)) {
        navigate('/admin/dashboard');
      }
      // If candidate or employer is logged in, do NOT redirect away from /admin/login so they can log in as Admin
    }
  }, [currentUser, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      showToast('Please enter email and password', 'error');
      return;
    }

    setIsLoading(true);
    try {
      const result = mfaToken ? await verifyLoginCode(mfaToken, otpCode) : await login(email, password);
      if (result.success) {
        showToast('Access Granted. Welcome to the Admin Control Panel.', 'success');
        navigate('/admin/dashboard');
      } else if (result.mfaToken) {
        setMfaToken(result.mfaToken);
        setCodeMessage(result.message || 'We emailed you a 6-digit code. Enter it to finish signing in.');
      } else {
        showToast(result.error || 'Invalid credentials or access denied.', 'error');
      }
    } catch (err) {
      showToast('Login failed. Please check network connection.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="auth-page" style={{ background: 'var(--bg-dark)', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="auth-form-container" style={{ width: '420px', background: 'var(--surface)', padding: '40px', borderRadius: '8px', boxShadow: 'var(--shadow-2xl)', border: '1px solid var(--border)' }}>
        
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <img src={logo} alt="GreatKaam. Sahi kaam. Sahi log." width={306} height={62} style={{ display: 'block', margin: '0 auto 20px', maxWidth: '100%', objectFit: 'contain' }} />
          <h2 style={{ fontSize: '24px', fontWeight: '800', color: 'var(--text-primary)' }}>Admin Control Panel</h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '4px' }}>Authorized personnel access only</p>
        </div>



        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {mfaToken ? (
          <div className="form-group">
            <label className="form-label" style={{ fontSize: '12px', fontWeight: '600' }}>6-digit login code</label>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '4px 0 10px' }}>{codeMessage}</p>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="form-input"
              style={{ background: 'var(--border-light)', padding: '10px 14px' }}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
              autoFocus
              required
            />
            <button
              type="button"
              onClick={() => { setMfaToken(''); setOtpCode(''); }}
              style={{ marginTop: '8px', cursor: 'pointer', color: 'var(--primary)', fontSize: '12px' }}
            >
              Start again
            </button>
          </div>
          ) : (
          <>
          <div className="form-group">
            <label className="form-label" style={{ fontSize: '12px', fontWeight: '600' }}>Admin Email</label>
            <input
              type="email"
              className="form-input"
              style={{ background: 'var(--border-light)', padding: '10px 14px' }}
              placeholder="Enter admin email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label" style={{ fontSize: '12px', fontWeight: '600' }}>Password</label>
            <div style={{ position: 'relative' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                className="form-input"
                style={{ background: 'var(--border-light)', padding: '10px 14px', width: '100%' }}
                placeholder="Enter password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: 'var(--text-secondary)' }}
              >
                {showPassword ? '👁️' : '👁️‍🗨️'}
              </button>
            </div>
          </div>
          </>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', padding: '12px', marginTop: '8px', background: 'var(--gradient-accent)' }}
            disabled={isLoading}
          >
            {isLoading ? 'Authenticating...' : mfaToken ? 'Verify code' : 'Secure Login'}
          </button>
        </form>

        <div style={{ marginTop: '24px', textAlign: 'center', fontSize: '11px', color: 'var(--text-tertiary)' }}>
          🔒 This session is monitored and recorded for auditing purposes.
        </div>
      </div>
    </div>
  );
};
export default AdminLoginPage;
