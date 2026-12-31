export const generateId = (): string => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
};

export const formatSalary = (min?: number, max?: number): string => {
  if (!min && !max) return 'Not Disclosed';
  const format = (n: number) => {
    if (n >= 100000) return (n / 100000).toFixed(1).replace(/\.0$/, '') + ' LPA';
    if (n >= 1000) return (n / 1000).toFixed(0) + 'K';
    return n.toString();
  };
  if (min !== undefined && max !== undefined) return `₹${format(min)} - ₹${format(max)}`;
  if (min !== undefined) return `₹${format(min)}+`;
  return `Up to ₹${format(max || 0)}`;
};

export const timeAgo = (dateStr?: string | null): string => {
  if (!dateStr) return 'Just now';
  const str = String(dateStr).trim();
  if (/^\d+[mhdws]\s+ago$/i.test(str) || str.toLowerCase() === 'just now') {
    return str;
  }
  const date = new Date(str);
  if (isNaN(date.getTime())) return 'Just now';
  const now = new Date();
  const diff = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (diff <= 0 || diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  if (diff < 2592000) return `${Math.floor(diff / 604800)}w ago`;
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const formatDate = (dateStr?: string | null): string => {
  if (!dateStr) return 'Recently';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'Recently';
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

export const truncate = (text: string, len: number = 100): string => {
  if (!text || text.length <= len) return text;
  return text.substring(0, len) + '...';
};

export const capitalize = (str: string): string => {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
};

export const titleCase = (str: string): string => {
  if (!str) return '';
  return str.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
};

export const isValidEmail = (email: string): boolean => {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
};

export const isValidPhone = (phone: string): boolean => {
  return /^\d{10}$/.test(phone.replace(/\D/g, ''));
};

export const getInitials = (name: any): string => {
  if (!name || typeof name !== 'string') return '?';
  const trimmed = name.trim();
  if (!trimmed) return '?';
  return trimmed.split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
};

export const getCompanyColor = (seed: string): string => {
  const colors = [
    '#4F46E5', '#7C3AED', '#06B6D4', '#10B981', '#F59E0B',
    '#EF4444', '#EC4899', '#8B5CF6', '#0891B2', '#059669',
    '#D97706', '#DC2626', '#DB2777', '#6D28D9', '#0E7490'
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

export const formatNumber = (num: number): string => {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};

export const formatSalaryRange = (min?: number | string | null, max?: number | string | null): string => {
  const minValue = Number(min) || 0;
  const maxValue = Number(max) || 0;

  if (minValue <= 0 && maxValue <= 0) return 'Not Disclosed';

  const format = (value: number) =>
    value.toLocaleString('en-IN');

  if (minValue > 0 && maxValue > 0) {
    return `₹${format(minValue)} - ₹${format(maxValue)}`;
  }
  if (minValue > 0) return `₹${format(minValue)}+`;
  return `Up to ₹${format(maxValue)}`;
};

/**
 * Jobs posted on the website hold a yearly salary and jobs from the mobile app a monthly one. From one lakh
 * up it counts as yearly, the same rule as on the job cards.
 */
export const isYearlySalary = (min?: number | string | null, max?: number | string | null): boolean =>
  Math.max(Number(min) || 0, Number(max) || 0) >= 100000;

export const escapeHtml = (str: string): string => {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
};

/** A link we can safely open from text someone else typed, or null. Only http and https are allowed. */
export const safeWebLink = (value?: string | null): string | null => {
  const text = String(value || '').trim();
  if (!text) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
};

/** Opens a window with one picture and prints it. The title is a file name someone uploaded, so it is set as text. */
export const printImage = (imageUrl: string, title: string) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;
  const page = printWindow.document;
  page.title = title;
  page.body.style.cssText = 'margin: 0; display: flex; align-items: center; justify-content: center; height: 100vh; background: #fff;';
  const image = page.createElement('img');
  image.style.cssText = 'max-width: 100%; max-height: 100%; object-fit: contain;';
  image.addEventListener('load', () => {
    printWindow.print();
    printWindow.close();
  });
  image.src = imageUrl;
  page.body.append(image);
};

/**
 * Universal Clipboard Copy supporting HTTP IP address, non-secure context, and mobile devices
 */
export const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard && (window.isSecureContext || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) {
    console.warn('Navigator clipboard API failed, using fallback:', err);
  }

  // Fallback for non-HTTPS / IP network access / mobile webviews
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-999999px';
    textArea.style.top = '-999999px';
    textArea.setAttribute('readonly', '');
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    return successful;
  } catch (err) {
    console.error('Fallback copyToClipboard failed:', err);
    return false;
  }
};

/**
 * Universal Share Helper supporting Web Share API + Clipboard Fallback
 */
export const shareContent = async (
  title: string,
  text: string,
  url: string,
  onCopySuccess?: () => void
): Promise<void> => {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return;
    } catch (err: any) {
      if (err && (err.name === 'AbortError' || err.code === 20)) {
        return; // User dismissed share modal cleanly
      }
      console.warn('Native share failed, trying clipboard fallback:', err);
    }
  }

  const copied = await copyToClipboard(url);
  if (copied && onCopySuccess) {
    onCopySuccess();
  }
};

export function safeJsonParse<T = any>(val: any, fallback: T = null as unknown as T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val !== 'string') return val;
  const trimmed = val.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return fallback;
  try {
    return JSON.parse(trimmed);
  } catch {
    return fallback;
  }
}

