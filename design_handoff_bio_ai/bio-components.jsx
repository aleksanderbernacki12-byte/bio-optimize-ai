// Bio-Optimize AI — shared UI atoms

// ──────────────────────────────────────────────
// Theme tokens
// ──────────────────────────────────────────────
const BIO = {
  dark: {
    bg: '#0a0a0f',
    bgRaised: '#11121a',
    card: '#16171f',
    cardHi: '#1d1f2a',
    border: 'rgba(255,255,255,0.07)',
    borderStrong: 'rgba(255,255,255,0.12)',
    text: '#f4f5f8',
    muted: 'rgba(244,245,248,0.55)',
    faint: 'rgba(244,245,248,0.32)',
  },
  light: {
    bg: '#f6f6f4',
    bgRaised: '#fbfbf9',
    card: '#ffffff',
    cardHi: '#fafaf7',
    border: 'rgba(15,15,20,0.07)',
    borderStrong: 'rgba(15,15,20,0.12)',
    text: '#0e0f15',
    muted: 'rgba(14,15,21,0.58)',
    faint: 'rgba(14,15,21,0.34)',
  },
};

// Default accent — teal/cyan biohacker green-ish
const ACCENTS = {
  teal:   { primary: '#00E5C7', on: '#00211d', glow: 'rgba(0,229,199,0.18)' },
  violet: { primary: '#A78BFA', on: '#1c103a', glow: 'rgba(167,139,250,0.20)' },
  lime:   { primary: '#C8FF3D', on: '#1a2300', glow: 'rgba(200,255,61,0.18)' },
  classic:{ primary: '#00ff88', on: '#001a0d', glow: 'rgba(0,255,136,0.18)' },
};

const DANGER = '#ff5d6c';
const DANGER_DARK = '#e23a4a';
const WARN = '#ffb547';
const OK_LIGHT = '#10b981';

function useTheme(dark, accentKey = 'teal') {
  const t = dark ? BIO.dark : BIO.light;
  const a = ACCENTS[accentKey] || ACCENTS.teal;
  return { ...t, accent: a.primary, accentOn: a.on, accentGlow: a.glow, dark };
}

// ──────────────────────────────────────────────
// Card
// ──────────────────────────────────────────────
function BioCard({ children, theme, style = {}, padding = 16, raised = false, onClick }) {
  return (
    <div onClick={onClick} style={{
      background: raised ? theme.cardHi : theme.card,
      border: `0.5px solid ${theme.border}`,
      borderRadius: 18,
      padding,
      boxShadow: theme.dark
        ? '0 1px 0 rgba(255,255,255,0.03) inset'
        : '0 1px 2px rgba(15,15,20,0.04), 0 1px 0 rgba(255,255,255,0.6) inset',
      ...style,
    }}>{children}</div>
  );
}

// ──────────────────────────────────────────────
// Badge — normal / abnormal / neutral
// ──────────────────────────────────────────────
function BioBadge({ kind = 'ok', label, theme, size = 'sm' }) {
  const palettes = {
    ok:   { bg: theme.dark ? 'rgba(0,229,199,0.13)' : 'rgba(16,185,129,0.13)',
            fg: theme.dark ? theme.accent : OK_LIGHT,
            dot: theme.dark ? theme.accent : OK_LIGHT },
    bad:  { bg: theme.dark ? 'rgba(255,93,108,0.14)' : 'rgba(226,58,74,0.10)',
            fg: theme.dark ? DANGER : DANGER_DARK,
            dot: theme.dark ? DANGER : DANGER_DARK },
    warn: { bg: theme.dark ? 'rgba(255,181,71,0.14)' : 'rgba(217,119,6,0.10)',
            fg: theme.dark ? WARN : '#b45309',
            dot: theme.dark ? WARN : '#b45309' },
    neutral: { bg: theme.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,15,20,0.05)',
               fg: theme.muted, dot: theme.faint },
  };
  const p = palettes[kind];
  const px = size === 'lg' ? 12 : 8;
  const py = size === 'lg' ? 6 : 3;
  const fs = size === 'lg' ? 12 : 10.5;
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: `${py}px ${px}px`, borderRadius: 999,
      background: p.bg, color: p.fg,
      fontSize: fs, fontWeight: 600, letterSpacing: 0.2,
      lineHeight: 1, whiteSpace: 'nowrap',
    }}>
      <span style={{ width: 5, height: 5, borderRadius: 999, background: p.dot }} />
      {label}
    </span>
  );
}

// ──────────────────────────────────────────────
// Reference bar — value's position in a min..max range
// ──────────────────────────────────────────────
function RefBar({ value, min, max, theme, abnormal }) {
  const pad = (max - min) * 0.15;
  const lo = min - pad, hi = max + pad;
  const pct = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
  const minPct = (min - lo) / (hi - lo);
  const maxPct = (max - lo) / (hi - lo);
  const ok = !abnormal;
  const dotColor = ok ? (theme.dark ? theme.accent : OK_LIGHT) : (theme.dark ? DANGER : DANGER_DARK);
  return (
    <div style={{ position: 'relative', height: 22 }}>
      {/* track */}
      <div style={{
        position: 'absolute', left: 0, right: 0, top: 9, height: 4, borderRadius: 99,
        background: theme.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,15,20,0.06)',
      }} />
      {/* normal range */}
      <div style={{
        position: 'absolute', left: `${minPct * 100}%`, width: `${(maxPct - minPct) * 100}%`,
        top: 8, height: 6, borderRadius: 99,
        background: theme.dark ? 'rgba(0,229,199,0.20)' : 'rgba(16,185,129,0.18)',
        boxShadow: theme.dark ? 'inset 0 0 0 0.5px rgba(0,229,199,0.4)' : 'inset 0 0 0 0.5px rgba(16,185,129,0.4)',
      }} />
      {/* dot */}
      <div style={{
        position: 'absolute', left: `${pct * 100}%`, top: 4, width: 14, height: 14,
        marginLeft: -7, borderRadius: 999,
        background: theme.bg,
        border: `2px solid ${dotColor}`,
        boxShadow: `0 0 0 3px ${theme.dark ? 'rgba(0,0,0,0.4)' : 'rgba(255,255,255,0.7)'}, 0 1px 3px rgba(0,0,0,0.15)`,
      }} />
      {/* tick min */}
      <div style={{
        position: 'absolute', left: `${minPct * 100}%`, top: 14, height: 8, width: 0.5,
        background: theme.faint,
      }} />
      <div style={{
        position: 'absolute', left: `${maxPct * 100}%`, top: 14, height: 8, width: 0.5,
        background: theme.faint,
      }} />
    </div>
  );
}

// ──────────────────────────────────────────────
// Big number with unit
// ──────────────────────────────────────────────
function BigNumber({ value, unit, theme, color, size = 36 }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
      <span style={{
        fontSize: size, fontWeight: 700, letterSpacing: -1.2,
        color: color || theme.text,
        fontVariantNumeric: 'tabular-nums',
        lineHeight: 1,
      }}>{value}</span>
      <span style={{ fontSize: 13, color: theme.muted, fontWeight: 500 }}>{unit}</span>
    </div>
  );
}

// ──────────────────────────────────────────────
// Primary button (filled accent)
// ──────────────────────────────────────────────
function BioButton({ children, theme, variant = 'primary', icon, fullWidth, onClick, size = 'md' }) {
  const h = size === 'lg' ? 56 : size === 'sm' ? 36 : 48;
  const fs = size === 'lg' ? 16 : size === 'sm' ? 13 : 15;
  const base = {
    height: h, padding: '0 18px', borderRadius: 999,
    fontSize: fs, fontWeight: 600, letterSpacing: -0.1,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8,
    border: 'none', cursor: 'pointer', width: fullWidth ? '100%' : 'auto',
    fontFamily: 'inherit',
  };
  const styles = {
    primary: { ...base, background: theme.accent, color: theme.accentOn,
               boxShadow: `0 6px 18px ${theme.accentGlow}` },
    secondary: { ...base, background: 'transparent', color: theme.accent,
                 border: `1.5px solid ${theme.accent}` },
    ghost: { ...base, background: theme.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,15,20,0.04)',
             color: theme.text, border: `0.5px solid ${theme.border}` },
    dark: { ...base, background: theme.dark ? '#fff' : '#0e0f15',
            color: theme.dark ? '#0e0f15' : '#fff' },
  };
  return (
    <button onClick={onClick} style={styles[variant]}>
      {icon}
      {children}
    </button>
  );
}

// ──────────────────────────────────────────────
// Greeting avatar — initial letter
// ──────────────────────────────────────────────
function Avatar({ initial = 'J', theme, size = 44 }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: 999,
      background: `linear-gradient(135deg, ${theme.accent}, ${theme.dark ? '#A78BFA' : '#7c5cff'})`,
      color: theme.dark ? '#0a0a0f' : '#fff',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: 700, fontSize: size * 0.42, letterSpacing: -0.3,
      boxShadow: `0 0 0 2px ${theme.bg}, 0 0 0 3px ${theme.accent}40`,
    }}>{initial}</div>
  );
}

// ──────────────────────────────────────────────
// Bottom tab bar (floating glass)
// ──────────────────────────────────────────────
function TabBar({ active, onTab, theme }) {
  const tabs = [
    { key: 'home',    label: 'Hem', icon: 'home' },
    { key: 'dash',    label: 'Data', icon: 'dash' },
    { key: 'scan',    label: '', icon: 'scan', primary: true },
    { key: 'coach',   label: 'Coach', icon: 'coach' },
    { key: 'profile', label: 'Profil', icon: 'profile' },
  ];
  const Icon = ({ name, active }) => {
    const c = active ? theme.text : theme.muted;
    const s = 22;
    if (name === 'home') return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M3 11.5L12 4l9 7.5V20a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1v-8.5z" stroke={c} strokeWidth="1.7" strokeLinejoin="round"/></svg>;
    if (name === 'dash') return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M4 19V11M10 19V5M16 19v-9M22 19H2" stroke={c} strokeWidth="1.7" strokeLinecap="round"/></svg>;
    if (name === 'coach') return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M12 3l1.8 4.6L18.5 9l-3.7 3.2L16 17.5 12 15l-4 2.5 1.2-5.3L5.5 9l4.7-1.4L12 3z" stroke={c} strokeWidth="1.6" strokeLinejoin="round"/></svg>;
    if (name === 'profile') return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="8.5" r="3.5" stroke={c} strokeWidth="1.7"/><path d="M5 20c.7-3.5 3.6-5.5 7-5.5s6.3 2 7 5.5" stroke={c} strokeWidth="1.7" strokeLinecap="round"/></svg>;
    return null;
  };
  return (
    <div style={{
      position: 'absolute', bottom: 18, left: 14, right: 14, zIndex: 30,
      display: 'flex', alignItems: 'center', gap: 10,
    }}>
      <div style={{
        flex: 1, height: 64, borderRadius: 999,
        background: theme.dark ? 'rgba(22,23,31,0.78)' : 'rgba(255,255,255,0.78)',
        backdropFilter: 'blur(20px) saturate(180%)',
        WebkitBackdropFilter: 'blur(20px) saturate(180%)',
        border: `0.5px solid ${theme.border}`,
        boxShadow: theme.dark
          ? '0 8px 24px rgba(0,0,0,0.5)'
          : '0 8px 24px rgba(15,15,20,0.08)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-around',
        padding: '0 8px',
      }}>
        {tabs.filter(t => !t.primary).map(t => (
          <button key={t.key} onClick={() => onTab && onTab(t.key)} style={{
            background: 'none', border: 'none', cursor: 'pointer',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
            padding: '8px 12px', borderRadius: 12,
            color: active === t.key ? theme.text : theme.muted,
          }}>
            <Icon name={t.icon} active={active === t.key} />
            <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: 0.1 }}>{t.label}</span>
          </button>
        ))}
      </div>
      <button onClick={() => onTab && onTab('scan')} style={{
        width: 64, height: 64, borderRadius: 999,
        background: theme.accent, color: theme.accentOn,
        border: 'none', cursor: 'pointer',
        boxShadow: `0 8px 24px ${theme.accentGlow}, 0 0 0 0.5px ${theme.borderStrong}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
          <path d="M4 8V6a2 2 0 012-2h2M16 4h2a2 2 0 012 2v2M20 16v2a2 2 0 01-2 2h-2M8 20H6a2 2 0 01-2-2v-2" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="2"/>
        </svg>
      </button>
    </div>
  );
}

// ──────────────────────────────────────────────
// Mini sparkline
// ──────────────────────────────────────────────
function Sparkline({ values, theme, color, abnormal, w = 60, h = 20 }) {
  const min = Math.min(...values), max = Math.max(...values);
  const range = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 4) - 2;
    return `${x},${y}`;
  }).join(' ');
  const stroke = color || (abnormal ? (theme.dark ? DANGER : DANGER_DARK) : (theme.dark ? theme.accent : OK_LIGHT));
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: 'block' }}>
      <polyline points={pts} fill="none" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

// ──────────────────────────────────────────────
// Category icon (small abstract glyph)
// ──────────────────────────────────────────────
function CatIcon({ category, theme, size = 18 }) {
  const c = theme.text;
  const s = size;
  switch (category) {
    case 'iron': // drop
      return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M12 3s7 7 7 12a7 7 0 11-14 0c0-5 7-12 7-12z" stroke={c} strokeWidth="1.6"/></svg>;
    case 'vitamins': // sun-leaf
      return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4" stroke={c} strokeWidth="1.6"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.5 5.5l2 2M16.5 16.5l2 2M18.5 5.5l-2 2M7.5 16.5l-2 2" stroke={c} strokeWidth="1.6" strokeLinecap="round"/></svg>;
    case 'hormones':
      return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><circle cx="8" cy="14" r="4" stroke={c} strokeWidth="1.6"/><circle cx="16" cy="10" r="4" stroke={c} strokeWidth="1.6"/></svg>;
    case 'inflammation': // flame
      return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M12 21c-4 0-7-2.5-7-6 0-2.5 1.5-4 3-5 0 2 2 3 2 0 0-3 1-5 4-7 0 4 2 4 4 7 1 1.5 1 3 1 5 0 3.5-3 6-7 6z" stroke={c} strokeWidth="1.6" strokeLinejoin="round"/></svg>;
    case 'metabolic':
      return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M3 13l4-2 3 4 4-8 3 6 4-3" stroke={c} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>;
    case 'cardiovascular':
      return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><path d="M12 21s-7-5-7-11a4 4 0 017-2.5A4 4 0 0119 10c0 6-7 11-7 11z" stroke={c} strokeWidth="1.6" strokeLinejoin="round"/></svg>;
    default:
      return <svg width={s} height={s} viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke={c} strokeWidth="1.6"/></svg>;
  }
}

// ──────────────────────────────────────────────
// Section header w optional action
// ──────────────────────────────────────────────
function SectionHeader({ title, action, theme }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '0 4px', marginBottom: 10,
    }}>
      <div style={{ fontSize: 13, fontWeight: 600, letterSpacing: 0.4,
                    textTransform: 'uppercase', color: theme.muted }}>{title}</div>
      {action && <div style={{ fontSize: 13, color: theme.accent, fontWeight: 600 }}>{action}</div>}
    </div>
  );
}

Object.assign(window, {
  BIO, ACCENTS, DANGER, DANGER_DARK, WARN, OK_LIGHT, useTheme,
  BioCard, BioBadge, RefBar, BigNumber, BioButton, Avatar,
  TabBar, Sparkline, CatIcon, SectionHeader,
});
