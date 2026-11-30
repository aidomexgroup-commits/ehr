export function formatPrice(amount: number | string, unit = 'UGX per month'): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num) || num < 0) return '—';
  const formatted = new Intl.NumberFormat('en-UG', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
  return `UGX ${formatted}`;
}

export function formatPricePerPeriod(amount: number | string, period: 'night' | 'week' | 'month' | 'year' = 'month'): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num) || num < 0) return '—';
  const formatted = new Intl.NumberFormat('en-UG', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
  return `UGX ${formatted}/${period}`;
}

export function formatPriceShort(amount: number | string): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num) || num < 0) return '—';
  const formatted = new Intl.NumberFormat('en-UG', {
    style: 'decimal',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
  return `UGX ${formatted}`;
}

export function formatAsCurrency(amount: number | string): string {
  return formatPrice(amount, 'UGX');
}

export function formatDate(date: string | Date, opts?: Intl.DateTimeFormatOptions): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-UG', opts ?? { day: 'numeric', month: 'short' }).format(d);
}

export function formatDateFull(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-UG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatRelativeTime(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '—';
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  const hours = Math.floor(minutes / 60);
  if (hours < 1) return `${minutes}m ago`;
  const days = Math.floor(hours / 24);
  if (days < 1) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  const weeks = Math.floor(days / 7);
  if (weeks < 4) return `${weeks}w ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  const years = Math.floor(days / 365);
  return `${years}y ago`;
}

export function formatRating(rating: number | string | null | undefined): string {
  if (rating == null) return '—';
  const num = typeof rating === 'string' ? Number(rating) : rating;
  if (!Number.isFinite(num)) return '—';
  return `${num.toFixed(1)}`;
}

export function classNames(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}

export function truncate(text: string, maxLength = 80): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3).trimEnd() + '…';
}

export function highlightTerm(text: string, term: string): string {
  if (!term.trim()) return text;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part) => (regex.test(part) ? `<mark>${part}</mark>` : part)).join('');
}

export function phoneLabel(phone: string | undefined, showPhone = true, showWhatsApp = false): string {
  if (!phone) return 'Contact';
  if (showWhatsApp && showPhone) return 'Call/WhatsApp';
  if (showWhatsApp) return 'WhatsApp';
  return 'Call';
}

export function whatsappUrl(phone: string, message?: string): string {
  const clean = phone.replace(/[^+\d]/g, '');
  const url = `https://wa.me/${clean}`;
  return message ? `${url}?text=${encodeURIComponent(message)}` : url;
}

export function mailtoUrl(email: string, subject?: string, body?: string): string {
  const params: string[] = [];
  if (subject) params.push(`subject=${encodeURIComponent(subject)}`);
  if (body) params.push(`body=${encodeURIComponent(body)}`);
  const q = params.join('&');
  return q ? `mailto:${encodeURIComponent(email)}?${q}` : `mailto:${encodeURIComponent(email)}`;
}

export function slugToTitle(slug: string): string {
  return slug
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
    .replace(/[^a-z0-9 ]/gi, '')
    .trim();
}

export function initials(name: string): string {
  return name
    .split(/[\s-]+/)
    .map((part) => part.charAt(0).toUpperCase())
    .slice(0, 2)
    .join('');
}

export function badgeClass(status?: string): string {
  if (status === 'published') return 'badge badge-success';
  if (status === 'pending' || status === 'draft') return 'badge badge-warning';
  if (status === 'archived') return 'badge badge-neutral';
  if (status === 'flagged') return 'badge badge-danger';
  return 'badge badge-neutral';
}

export function priceColor(amount: number | string): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num) || num <= 0) return 'var(--color-muted)';
  if (num < 50000) return 'var(--color-success)';
  if (num < 150000) return 'var(--color-primary-dark)';
  if (num < 500000) return '#8f6400';
  return 'var(--color-danger)';
}

export const formatRent = formatPricePerPeriod;

export function estimateUploadSize(mediaList: File[]): string {
  const totalBytes = mediaList.reduce((acc, f) => acc + f.size, 0);
  if (totalBytes === 0) return '0 MB';
  const mb = totalBytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}
