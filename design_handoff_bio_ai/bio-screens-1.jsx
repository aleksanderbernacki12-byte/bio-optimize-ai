// Bio-Optimize AI — biomarker data, screens

// ─── Sample data ─────────────────────────────────────────────
const BIOMARKERS = [
  { id: 'hgb',  cat: 'iron',           name: 'Hemoglobin',     value: 142, unit: 'g/L',    min: 130, max: 170, custom: true,  history: [128,131,135,138,140,142] },
  { id: 'fer',  cat: 'iron',           name: 'Ferritin',       value: 38,  unit: 'µg/L',   min: 30,  max: 400, custom: true,  history: [22,25,28,32,35,38] },
  { id: 'vd',   cat: 'vitamins',      name: 'Vitamin D',      value: 56,  unit: 'nmol/L', min: 75,  max: 250, abnormal: true, history: [42,48,50,52,54,56] },
  { id: 'b12',  cat: 'vitamins',      name: 'Vitamin B12',    value: 412, unit: 'pmol/L', min: 145, max: 569, history: [380,395,400,408,410,412] },
  { id: 'fol',  cat: 'vitamins',      name: 'Folate',         value: 18,  unit: 'nmol/L', min: 7,   max: 45,  history: [12,14,15,16,17,18] },
  { id: 'tsh',  cat: 'hormones',      name: 'TSH',            value: 1.8, unit: 'mIU/L',  min: 0.4, max: 4.0, history: [2.1,2.0,1.9,1.85,1.8,1.8] },
  { id: 'tes',  cat: 'hormones',      name: 'Testosteron',    value: 22.5,unit: 'nmol/L', min: 8.6, max: 29,  custom: true, history: [18,19.5,20,21,22,22.5] },
  { id: 'cor',  cat: 'hormones',      name: 'Kortisol AM',    value: 612, unit: 'nmol/L', min: 170, max: 540, abnormal: true, history: [480,520,560,580,600,612] },
  { id: 'crp',  cat: 'inflammation', name: 'hs-CRP',         value: 0.8, unit: 'mg/L',   min: 0,   max: 3.0, history: [1.4,1.2,1.0,0.9,0.85,0.8] },
  { id: 'glu',  cat: 'metabolic',    name: 'Fasteglukos',    value: 5.2, unit: 'mmol/L', min: 4.0, max: 5.6, history: [5.5,5.4,5.3,5.3,5.2,5.2] },
  { id: 'hba',  cat: 'metabolic',    name: 'HbA1c',          value: 35,  unit: 'mmol/mol', min: 20, max: 42, history: [38,37,36,36,35,35] },
  { id: 'ldl',  cat: 'cardiovascular', name: 'LDL',          value: 3.4, unit: 'mmol/L', min: 0,   max: 3.0, abnormal: true, history: [3.8,3.7,3.6,3.5,3.5,3.4] },
  { id: 'hdl',  cat: 'cardiovascular', name: 'HDL',          value: 1.6, unit: 'mmol/L', min: 1.0, max: 3.0, history: [1.4,1.45,1.5,1.55,1.58,1.6] },
];

const CAT_LABELS = {
  iron: 'Järn', vitamins: 'Vitaminer', hormones: 'Hormoner',
  inflammation: 'Inflammation', metabolic: 'Metabol', cardiovascular: 'Kardiovaskulärt',
};

const TOTAL = BIOMARKERS.length;
const ABNORMAL = BIOMARKERS.filter(b => b.abnormal).length;

// ─── Screen wrapper ──────────────────────────────────────────
function Screen({ children, theme, scroll = true, padTop = 56, padBottom = 110 }) {
  return (
    <div style={{
      width: '100%', height: '100%',
      background: theme.bg, color: theme.text,
      overflow: scroll ? 'auto' : 'hidden',
      paddingTop: padTop, paddingBottom: padBottom,
      boxSizing: 'border-box',
    }}>{children}</div>
  );
}

// ─── HOME SCREEN ─────────────────────────────────────────────
function HomeScreen({ theme, onNav }) {
  const lastDate = '4 maj 2026';
  return (
    <Screen theme={theme}>
      {/* Header */}
      <div style={{ padding: '0 20px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 13, color: theme.muted, fontWeight: 500 }}>Måndag, 4 maj</div>
          <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.6, marginTop: 2 }}>Hej, Johanna</div>
        </div>
        <Avatar initial="J" theme={theme} />
      </div>

      {/* Hero status card */}
      <div style={{ padding: '0 16px 14px' }}>
        <BioCard theme={theme} padding={18} style={{
          background: theme.dark
            ? `linear-gradient(140deg, ${theme.cardHi} 0%, ${theme.card} 80%)`
            : `linear-gradient(140deg, ${theme.cardHi} 0%, ${theme.card} 80%)`,
          position: 'relative', overflow: 'hidden',
        }}>
          {/* glow */}
          <div style={{
            position: 'absolute', top: -40, right: -40, width: 180, height: 180,
            background: `radial-gradient(circle, ${theme.accentGlow} 0%, transparent 70%)`,
            pointerEvents: 'none',
          }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: 1.3, textTransform: 'uppercase', color: theme.muted }}>
                Senaste mätning
              </div>
              <div style={{ fontSize: 13, marginTop: 4, color: theme.text }}>{lastDate} · {TOTAL} biomarkörer</div>
            </div>
            <BioBadge kind="bad" label={`${ABNORMAL} avvikande`} theme={theme} />
          </div>

          {/* score ring + label */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 8 }}>
            <ScoreRing score={86} theme={theme} size={92} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, color: theme.muted, fontWeight: 500 }}>Hälsoindex</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 2 }}>
                <span style={{ fontSize: 38, fontWeight: 700, letterSpacing: -1.4, color: theme.text, lineHeight: 1 }}>86</span>
                <span style={{ fontSize: 14, color: theme.muted }}>/ 100</span>
              </div>
              <div style={{ fontSize: 12, color: theme.dark ? theme.accent : OK_LIGHT, fontWeight: 600, marginTop: 4 }}>
                ↑ 4 sedan förra provet
              </div>
            </div>
          </div>
        </BioCard>
      </div>

      {/* Quick stats */}
      <div style={{ padding: '0 16px 14px', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
        <StatCard theme={theme} label="Totalt" value={TOTAL} />
        <StatCard theme={theme} label="Avvikande" value={ABNORMAL} accent="bad" />
        <StatCard theme={theme} label="Optimala" value={TOTAL - ABNORMAL} accent="ok" />
      </div>

      {/* Primary CTA */}
      <div style={{ padding: '0 16px 12px' }}>
        <BioButton theme={theme} fullWidth size="lg" onClick={() => onNav && onNav('scan')}
          icon={<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg>}>
          Nytt blodprov
        </BioButton>
      </div>

      {/* Trends row */}
      <SectionHeader title="Trender" theme={theme} />
      <div style={{ padding: '0 16px 14px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {BIOMARKERS.slice(0, 4).map(b => (
          <BioCard key={b.id} theme={theme} padding={14}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <CatIcon category={b.cat} theme={theme} size={14} />
                <span style={{ fontSize: 12, fontWeight: 500, color: theme.muted }}>{b.name}</span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5,
                              color: b.abnormal ? (theme.dark ? DANGER : DANGER_DARK) : theme.text,
                              fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{b.value}</div>
                <div style={{ fontSize: 10, color: theme.faint, marginTop: 2 }}>{b.unit}</div>
              </div>
              <Sparkline values={b.history} theme={theme} abnormal={b.abnormal} w={56} h={26} />
            </div>
          </BioCard>
        ))}
      </div>

      {/* Coach card */}
      <SectionHeader title="AI Coach" action="Visa allt" theme={theme} />
      <div style={{ padding: '0 16px' }}>
        <BioCard theme={theme} padding={16}>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{
              width: 38, height: 38, borderRadius: 12, flexShrink: 0,
              background: `linear-gradient(135deg, ${theme.accent}, ${theme.dark ? '#A78BFA' : '#7c5cff'})`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: theme.dark ? '#0a0a0f' : '#fff',
            }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z" fill="currentColor"/></svg>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.6, color: theme.muted, textTransform: 'uppercase' }}>Idag · Återhämtning</div>
              <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2, lineHeight: 1.35 }}>
                Höj D-vitamin med 30 min sol och fet fisk 3×/vecka.
              </div>
              <div style={{ fontSize: 12, color: theme.muted, marginTop: 6, lineHeight: 1.4 }}>
                Ditt värde 56 nmol/L är under optimalt intervall (75–125).
              </div>
            </div>
          </div>
        </BioCard>
      </div>
    </Screen>
  );
}

function StatCard({ theme, label, value, accent }) {
  const color = accent === 'bad' ? (theme.dark ? DANGER : DANGER_DARK)
              : accent === 'ok'  ? (theme.dark ? theme.accent : OK_LIGHT)
              : theme.text;
  return (
    <BioCard theme={theme} padding={12}>
      <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.4, color: theme.muted, textTransform: 'uppercase' }}>{label}</div>
      <div style={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.7, marginTop: 6, color, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </BioCard>
  );
}

function ScoreRing({ score, theme, size = 80 }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (score / 100) * circ;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
      <circle cx={size/2} cy={size/2} r={r} stroke={theme.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,15,20,0.06)'} strokeWidth={stroke} fill="none"/>
      <circle cx={size/2} cy={size/2} r={r} stroke={theme.accent} strokeWidth={stroke} fill="none"
              strokeDasharray={`${dash} ${circ}`} strokeLinecap="round" />
    </svg>
  );
}

// ─── SCANNER SCREEN ──────────────────────────────────────────
function ScannerScreen({ theme, onNav }) {
  return (
    <div style={{ width: '100%', height: '100%', background: '#000', position: 'relative', color: '#fff' }}>
      {/* Camera viewfinder mock */}
      <div style={{ position: 'absolute', inset: 0,
        background: 'radial-gradient(ellipse at center, #1a1a22 0%, #000 80%)' }} />

      {/* Striped placeholder for "lab document" */}
      <div style={{
        position: 'absolute', top: '20%', left: '50%', transform: 'translateX(-50%)',
        width: 240, height: 320, borderRadius: 8,
        background: 'repeating-linear-gradient(45deg, rgba(255,255,255,0.04) 0 8px, transparent 8px 16px), rgba(255,255,255,0.06)',
        border: '1px solid rgba(255,255,255,0.12)',
      }}>
        <div style={{ padding: 14, fontSize: 9, fontFamily: 'ui-monospace, monospace',
                      color: 'rgba(255,255,255,0.5)', letterSpacing: 0.2, lineHeight: 1.6 }}>
          KAROLINSKA<br/>
          LABORATORIET<br/><br/>
          ─────────────<br/>
          HEMOGLOBIN<br/>
          B-HB · 142 g/L<br/>
          Ref 130–170<br/><br/>
          FERRITIN<br/>
          S-FERR · 38 µg/L<br/>
          Ref 30–400<br/><br/>
          D-VITAMIN<br/>
          S-25(OH)D · 56*<br/>
          Ref 75–250<br/><br/>
          [...]
        </div>
      </div>

      {/* Frame brackets */}
      <FrameBracket theme={theme} />

      {/* Top bar */}
      <div style={{ position: 'absolute', top: 56, left: 16, right: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', zIndex: 5 }}>
        <button onClick={() => onNav && onNav('home')} style={{
          width: 36, height: 36, borderRadius: 999, background: 'rgba(255,255,255,0.12)',
          border: 'none', color: '#fff', backdropFilter: 'blur(12px)', cursor: 'pointer',
        }}>✕</button>
        <div style={{ padding: '8px 14px', borderRadius: 999, background: 'rgba(255,255,255,0.12)',
                      backdropFilter: 'blur(12px)', fontSize: 13, fontWeight: 600 }}>Skanna blodprov</div>
        <button style={{
          width: 36, height: 36, borderRadius: 999, background: 'rgba(255,255,255,0.12)',
          border: 'none', color: '#fff', backdropFilter: 'blur(12px)', cursor: 'pointer',
        }}>?</button>
      </div>

      {/* Hint */}
      <div style={{ position: 'absolute', top: '60%', left: 0, right: 0, textAlign: 'center', zIndex: 5 }}>
        <div style={{ display: 'inline-flex', gap: 8, alignItems: 'center',
                      padding: '10px 16px', borderRadius: 999,
                      background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(10px)',
                      border: '0.5px solid rgba(255,255,255,0.12)',
                      fontSize: 12 }}>
          <span style={{ width: 6, height: 6, borderRadius: 99, background: theme.accent,
                         boxShadow: `0 0 8px ${theme.accent}` }} />
          Rikta in labbsvaret inom ramen
        </div>
      </div>

      {/* Mode selector */}
      <div style={{ position: 'absolute', bottom: 200, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 8, zIndex: 5 }}>
        {['PDF', 'Foto', 'Manuell'].map((m, i) => (
          <div key={m} style={{
            padding: '8px 16px', borderRadius: 999, fontSize: 13, fontWeight: 600,
            background: i === 1 ? '#fff' : 'rgba(255,255,255,0.10)',
            color: i === 1 ? '#000' : '#fff',
            backdropFilter: 'blur(12px)',
          }}>{m}</div>
        ))}
      </div>

      {/* Capture controls */}
      <div style={{ position: 'absolute', bottom: 80, left: 0, right: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'space-around', zIndex: 5 }}>
        <div style={{
          width: 52, height: 52, borderRadius: 14,
          background: 'rgba(255,255,255,0.12)', backdropFilter: 'blur(12px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="5" width="18" height="14" rx="2" stroke="#fff" strokeWidth="1.6"/>
            <circle cx="9" cy="11" r="1.5" fill="#fff"/>
            <path d="M3 17l5-5 4 4 3-3 6 6" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round"/>
          </svg>
        </div>
        <button onClick={() => onNav && onNav('analyze')} style={{
          width: 76, height: 76, borderRadius: 999, background: '#fff', border: 'none',
          padding: 4, cursor: 'pointer',
        }}>
          <div style={{ width: '100%', height: '100%', borderRadius: 999, background: '#fff',
                        border: '3px solid #000' }} />
        </button>
        <div style={{
          width: 52, height: 52, borderRadius: 14,
          background: 'rgba(255,255,255,0.12)', backdropFilter: 'blur(12px)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M14 3h5a2 2 0 012 2v5M21 14v5a2 2 0 01-2 2h-5M10 21H5a2 2 0 01-2-2v-5M3 10V5a2 2 0 012-2h5" stroke="#fff" strokeWidth="1.6" strokeLinecap="round"/>
          </svg>
        </div>
      </div>
    </div>
  );
}

function FrameBracket({ theme }) {
  const c = theme.accent;
  const corner = (style) => (
    <svg width="28" height="28" viewBox="0 0 28 28" style={style}>
      <path d="M2 10V4a2 2 0 012-2h6" stroke={c} strokeWidth="2" fill="none" strokeLinecap="round"/>
    </svg>
  );
  return (
    <>
      <div style={{ position: 'absolute', top: '20%', left: 'calc(50% - 120px)' }}>{corner({})}</div>
      <div style={{ position: 'absolute', top: '20%', right: 'calc(50% - 120px)', transform: 'scaleX(-1)' }}>{corner({})}</div>
      <div style={{ position: 'absolute', top: 'calc(20% + 320px - 28px)', left: 'calc(50% - 120px)', transform: 'scaleY(-1)' }}>{corner({})}</div>
      <div style={{ position: 'absolute', top: 'calc(20% + 320px - 28px)', right: 'calc(50% - 120px)', transform: 'scale(-1, -1)' }}>{corner({})}</div>
    </>
  );
}

// ─── ANALYZING SCREEN ────────────────────────────────────────
function AnalyzingScreen({ theme, onDone }) {
  React.useEffect(() => {
    const id = setTimeout(() => onDone && onDone(), 2400);
    return () => clearTimeout(id);
  }, []);
  const steps = [
    { label: 'OCR-tolkning', done: true },
    { label: 'Identifierar biomarkörer', done: true },
    { label: 'Anpassar referensintervall', done: false, active: true },
    { label: 'Sparar resultat', done: false },
  ];
  return (
    <div style={{ width: '100%', height: '100%', background: theme.bg, color: theme.text,
                  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  padding: '0 32px' }}>
      {/* Pulse */}
      <div style={{ position: 'relative', marginBottom: 32 }}>
        <div style={{ width: 96, height: 96, borderRadius: 999,
                      background: `radial-gradient(circle, ${theme.accent}40 0%, transparent 70%)`,
                      animation: 'bioPulse 2s ease-in-out infinite' }}/>
        <div style={{ position: 'absolute', inset: 24, borderRadius: 999,
                      background: theme.accent, color: theme.accentOn,
                      display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
            <path d="M12 3l1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7L12 3z" fill="currentColor"/>
          </svg>
        </div>
      </div>
      <style>{`@keyframes bioPulse { 0%,100% { transform: scale(1); opacity: 0.7;} 50% { transform: scale(1.4); opacity: 0;} }`}</style>
      <div style={{ fontSize: 11, letterSpacing: 1.4, textTransform: 'uppercase', color: theme.muted, fontWeight: 600 }}>GPT-4o · OCR</div>
      <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5, marginTop: 8, textAlign: 'center' }}>Analyserar provet</div>
      <div style={{ fontSize: 13, color: theme.muted, marginTop: 6, textAlign: 'center', lineHeight: 1.4 }}>
        13 biomarkörer hittade · matchar mot din profil
      </div>
      <div style={{ width: '100%', maxWidth: 280, marginTop: 28, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {steps.map((s, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13,
                                color: s.done ? theme.text : s.active ? theme.text : theme.faint }}>
            <div style={{
              width: 18, height: 18, borderRadius: 999,
              background: s.done ? theme.accent : 'transparent',
              border: s.done ? 'none' : `1.5px solid ${s.active ? theme.accent : theme.border}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              {s.done && <svg width="10" height="10" viewBox="0 0 12 12"><path d="M2 6.5l2.5 2.5L10 3.5" stroke={theme.accentOn} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round"/></svg>}
              {s.active && <div style={{ width: 6, height: 6, borderRadius: 99, background: theme.accent,
                                          animation: 'bioPulse 1.2s infinite' }} />}
            </div>
            {s.label}
          </div>
        ))}
      </div>
    </div>
  );
}

Object.assign(window, {
  BIOMARKERS, CAT_LABELS, TOTAL, ABNORMAL,
  Screen, HomeScreen, StatCard, ScoreRing,
  ScannerScreen, AnalyzingScreen,
});
