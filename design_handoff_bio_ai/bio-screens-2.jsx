// Bio-Optimize AI — screens part 2: Results, Dashboard, Trend, Coaching, Activity, Profile, Auth, Onboarding

// ─── RESULTS SCREEN ──────────────────────────────────────────
function ResultsScreen({ theme, onNav }) {
  const grouped = {};
  BIOMARKERS.forEach(b => { (grouped[b.cat] = grouped[b.cat] || []).push(b); });
  const customCount = BIOMARKERS.filter(b => b.custom).length;
  return (
    <Screen theme={theme} padTop={20} padBottom={120}>
      {/* Top bar */}
      <div style={{ padding: '40px 16px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button onClick={() => onNav && onNav('home')} style={{
          width: 40, height: 40, borderRadius: 999, background: theme.card,
          border: `0.5px solid ${theme.border}`, color: theme.text, cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M15 5l-7 7 7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Resultat</div>
        <button style={{
          width: 40, height: 40, borderRadius: 999, background: theme.card,
          border: `0.5px solid ${theme.border}`, color: theme.text, cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 3v12M7 8l5-5 5 5M5 17v2a2 2 0 002 2h10a2 2 0 002-2v-2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
      </div>

      {/* Meta card */}
      <div style={{ padding: '0 16px 16px' }}>
        <BioCard theme={theme} padding={16}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, letterSpacing: 1.2, textTransform: 'uppercase', color: theme.muted }}>Karolinska Lab</div>
              <div style={{ fontSize: 17, fontWeight: 700, marginTop: 4 }}>4 maj 2026</div>
              <div style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>Provtagning kl 08:24</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, color: theme.muted, fontWeight: 600 }}>OCR-konfidens</div>
              <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5,
                            color: theme.dark ? theme.accent : OK_LIGHT, marginTop: 2 }}>97%</div>
            </div>
          </div>
          <div style={{ height: 0.5, background: theme.border, margin: '14px 0' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: theme.accent, fontSize: 14 }}>★</span>
            <div style={{ fontSize: 12, color: theme.muted, lineHeight: 1.4 }}>
              <span style={{ color: theme.text, fontWeight: 600 }}>Anpassat</span> — {customCount} intervall justerade efter din profil (Kvinna, 34 år)
            </div>
          </div>
        </BioCard>
      </div>

      {/* Summary chips */}
      <div style={{ padding: '0 16px 18px', display: 'flex', gap: 8 }}>
        <div style={{ flex: 1, padding: '12px 14px', borderRadius: 14,
                      background: theme.dark ? 'rgba(0,229,199,0.08)' : 'rgba(16,185,129,0.06)',
                      border: `0.5px solid ${theme.dark ? 'rgba(0,229,199,0.2)' : 'rgba(16,185,129,0.2)'}` }}>
          <div style={{ fontSize: 11, color: theme.muted, fontWeight: 600 }}>Optimala</div>
          <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2,
                        color: theme.dark ? theme.accent : OK_LIGHT }}>{TOTAL - ABNORMAL}</div>
        </div>
        <div style={{ flex: 1, padding: '12px 14px', borderRadius: 14,
                      background: theme.dark ? 'rgba(255,93,108,0.08)' : 'rgba(226,58,74,0.05)',
                      border: `0.5px solid ${theme.dark ? 'rgba(255,93,108,0.2)' : 'rgba(226,58,74,0.18)'}` }}>
          <div style={{ fontSize: 11, color: theme.muted, fontWeight: 600 }}>Avvikande</div>
          <div style={{ fontSize: 22, fontWeight: 700, marginTop: 2,
                        color: theme.dark ? DANGER : DANGER_DARK }}>{ABNORMAL}</div>
        </div>
      </div>

      {/* Biomarkers grouped */}
      {Object.entries(grouped).map(([cat, items]) => (
        <div key={cat} style={{ marginBottom: 18 }}>
          <div style={{ padding: '0 20px 8px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <CatIcon category={cat} theme={theme} size={14} />
            <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: 0.5,
                            textTransform: 'uppercase', color: theme.muted }}>{CAT_LABELS[cat]}</span>
            <span style={{ fontSize: 12, color: theme.faint }}>· {items.length}</span>
          </div>
          <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            {items.map(b => <BiomarkerCard key={b.id} b={b} theme={theme} />)}
          </div>
        </div>
      ))}

      {/* Save buttons */}
      <div style={{ padding: '8px 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <BioButton theme={theme} fullWidth size="lg">Spara resultat</BioButton>
        <BioButton theme={theme} variant="ghost" fullWidth>Dela som PDF</BioButton>
      </div>
    </Screen>
  );
}

function BiomarkerCard({ b, theme }) {
  return (
    <BioCard theme={theme} padding={14}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{b.name}</span>
          {b.custom && <span style={{ fontSize: 10, color: theme.accent, fontWeight: 700 }}>★</span>}
        </div>
        <BioBadge kind={b.abnormal ? 'bad' : 'ok'} label={b.abnormal ? 'Avvikande' : 'Normal'} theme={theme} />
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginBottom: 8 }}>
        <span style={{ fontSize: 30, fontWeight: 700, letterSpacing: -1,
                       color: b.abnormal ? (theme.dark ? DANGER : DANGER_DARK) : theme.text,
                       fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{b.value}</span>
        <span style={{ fontSize: 13, color: theme.muted, fontWeight: 500 }}>{b.unit}</span>
      </div>
      <RefBar value={b.value} min={b.min} max={b.max} theme={theme} abnormal={b.abnormal} />
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: theme.faint, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
        <span>{b.min}</span>
        <span>Ref. {b.min}–{b.max} {b.unit}</span>
        <span>{b.max}</span>
      </div>
    </BioCard>
  );
}

// ─── DASHBOARD ───────────────────────────────────────────────
function DashboardScreen({ theme, onNav }) {
  const [period, setPeriod] = React.useState('90d');
  const [cat, setCat] = React.useState('all');
  const periods = [['30d','30d'],['90d','90d'],['6m','6 mån'],['all','Allt']];
  const cats = [['all','Alla'], ...Object.entries(CAT_LABELS).map(([k,v]) => [k, v])];
  const filtered = cat === 'all' ? BIOMARKERS : BIOMARKERS.filter(b => b.cat === cat);

  return (
    <Screen theme={theme} padTop={56}>
      <div style={{ padding: '0 20px 18px' }}>
        <div style={{ fontSize: 13, color: theme.muted }}>Översikt</div>
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: -0.7, marginTop: 2 }}>Mina värden</div>
      </div>

      {/* Period segmented */}
      <div style={{ padding: '0 16px 12px' }}>
        <div style={{ display: 'flex', padding: 3, borderRadius: 999,
                      background: theme.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,15,20,0.04)',
                      border: `0.5px solid ${theme.border}` }}>
          {periods.map(([k,l]) => (
            <button key={k} onClick={() => setPeriod(k)} style={{
              flex: 1, padding: '8px 4px', borderRadius: 999, border: 'none', cursor: 'pointer',
              background: period === k ? (theme.dark ? theme.cardHi : '#fff') : 'transparent',
              color: period === k ? theme.text : theme.muted,
              fontWeight: 600, fontSize: 13, fontFamily: 'inherit',
              boxShadow: period === k ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
            }}>{l}</button>
          ))}
        </div>
      </div>

      {/* Category chips */}
      <div style={{ padding: '0 16px 16px', overflowX: 'auto', whiteSpace: 'nowrap' }}>
        <div style={{ display: 'inline-flex', gap: 6 }}>
          {cats.map(([k,l]) => (
            <button key={k} onClick={() => setCat(k)} style={{
              padding: '7px 14px', borderRadius: 999, border: `0.5px solid ${cat === k ? 'transparent' : theme.border}`,
              background: cat === k ? theme.text : 'transparent',
              color: cat === k ? theme.bg : theme.muted,
              fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
            }}>{l}</button>
          ))}
        </div>
      </div>

      {/* Date group */}
      <div style={{ padding: '0 16px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 600 }}>4 maj 2026</div>
            <div style={{ fontSize: 11, color: theme.muted }}>{filtered.length} markörer</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <BioBadge kind="bad" label={`${filtered.filter(b => b.abnormal).length} avvikande`} theme={theme} />
            <button style={{ width: 30, height: 30, borderRadius: 8, background: 'transparent',
                              border: 'none', color: theme.faint, cursor: 'pointer' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
            </button>
          </div>
        </div>

        <BioCard theme={theme} padding={0}>
          {filtered.map((b, i) => (
            <div key={b.id} onClick={() => onNav && onNav('trend', b)} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px',
              borderBottom: i < filtered.length - 1 ? `0.5px solid ${theme.border}` : 'none',
              cursor: 'pointer',
            }}>
              <div style={{ width: 30, height: 30, borderRadius: 8,
                            background: theme.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,15,20,0.04)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <CatIcon category={b.cat} theme={theme} size={14} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{b.name}</div>
                <div style={{ fontSize: 11, color: theme.faint, marginTop: 1 }}>Ref {b.min}–{b.max} {b.unit}</div>
              </div>
              <Sparkline values={b.history} theme={theme} abnormal={b.abnormal} w={48} h={20} />
              <div style={{ textAlign: 'right', minWidth: 60 }}>
                <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: -0.3,
                              color: b.abnormal ? (theme.dark ? DANGER : DANGER_DARK) : theme.text,
                              fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{b.value}</div>
                <div style={{ fontSize: 10, color: theme.faint, marginTop: 2 }}>{b.unit}</div>
              </div>
            </div>
          ))}
        </BioCard>
      </div>
    </Screen>
  );
}

// ─── TREND SCREEN ────────────────────────────────────────────
function TrendScreen({ theme, biomarker, onNav }) {
  const b = biomarker || BIOMARKERS[2]; // default Vit D
  const data = b.history;
  const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'Maj', 'Jun'];

  return (
    <Screen theme={theme} padTop={20} padBottom={32}>
      <div style={{ padding: '40px 16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button onClick={() => onNav && onNav('dash')} style={{
          width: 40, height: 40, borderRadius: 999, background: theme.card,
          border: `0.5px solid ${theme.border}`, color: theme.text, cursor: 'pointer',
        }}>←</button>
        <div style={{ fontSize: 15, fontWeight: 600 }}>{b.name}</div>
        <div style={{ width: 40 }} />
      </div>

      {/* Big value */}
      <div style={{ padding: '0 24px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 11, color: theme.muted, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase' }}>Senaste</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6 }}>
              <span style={{ fontSize: 56, fontWeight: 700, letterSpacing: -2,
                              color: b.abnormal ? (theme.dark ? DANGER : DANGER_DARK) : theme.text,
                              fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{b.value}</span>
              <span style={{ fontSize: 16, color: theme.muted, fontWeight: 500 }}>{b.unit}</span>
            </div>
          </div>
          <BioBadge kind={b.abnormal ? 'bad' : 'ok'} size="lg" label={b.abnormal ? 'Avvikande' : 'Normal'} theme={theme} />
        </div>
      </div>

      {/* Chart */}
      <div style={{ padding: '0 16px 20px' }}>
        <BioCard theme={theme} padding={16}>
          <TrendChart data={data} min={b.min} max={b.max} theme={theme} labels={labels} abnormal={b.abnormal}/>
        </BioCard>
      </div>

      {/* History list */}
      <div style={{ padding: '0 16px' }}>
        <SectionHeader title="Historik" theme={theme} />
        <BioCard theme={theme} padding={0}>
          {data.slice().reverse().map((v, i) => {
            const date = ['4 maj','12 mar','3 jan','15 nov','22 sep','8 jul'][i];
            const abn = v < b.min || v > b.max;
            return (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '14px 16px',
                borderBottom: i < data.length - 1 ? `0.5px solid ${theme.border}` : 'none',
              }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{date}</div>
                  <div style={{ fontSize: 11, color: theme.faint, marginTop: 1 }}>2026 · 2025</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <BioBadge kind={abn ? 'bad' : 'ok'} label={abn ? 'Låg' : 'OK'} theme={theme} />
                  <div style={{ fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                                color: abn ? (theme.dark ? DANGER : DANGER_DARK) : theme.text,
                                minWidth: 40, textAlign: 'right' }}>{v}</div>
                </div>
              </div>
            );
          })}
        </BioCard>
      </div>
    </Screen>
  );
}

function TrendChart({ data, min, max, theme, labels, abnormal }) {
  const W = 320, H = 180, padX = 24, padY = 18;
  const lo = Math.min(min, ...data) - 8, hi = Math.max(max, ...data) + 8;
  const xs = (i) => padX + (i / (data.length - 1)) * (W - padX * 2);
  const ys = (v) => padY + (1 - (v - lo) / (hi - lo)) * (H - padY * 2);
  const path = data.map((v, i) => `${i === 0 ? 'M' : 'L'}${xs(i)},${ys(v)}`).join(' ');
  const areaPath = path + ` L${xs(data.length - 1)},${H - padY} L${padX},${H - padY} Z`;
  const refTop = ys(max), refBot = ys(min);
  const c = abnormal ? (theme.dark ? DANGER : DANGER_DARK) : (theme.dark ? theme.accent : OK_LIGHT);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ display: 'block' }}>
      {/* reference band */}
      <rect x={padX} y={refTop} width={W - padX * 2} height={refBot - refTop}
            fill={theme.dark ? 'rgba(0,229,199,0.06)' : 'rgba(16,185,129,0.06)'}
            stroke={theme.dark ? 'rgba(0,229,199,0.2)' : 'rgba(16,185,129,0.2)'} strokeDasharray="3 3" strokeWidth="0.5"/>
      <text x={padX + 4} y={refTop - 3} fontSize="9" fill={theme.faint}>max {max}</text>
      <text x={padX + 4} y={refBot + 10} fontSize="9" fill={theme.faint}>min {min}</text>
      {/* area */}
      <defs>
        <linearGradient id="trendG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c} stopOpacity="0.25"/>
          <stop offset="100%" stopColor={c} stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path d={areaPath} fill="url(#trendG)"/>
      {/* line */}
      <path d={path} fill="none" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      {/* points */}
      {data.map((v, i) => {
        const abn = v < min || v > max;
        const dotC = abn ? (theme.dark ? DANGER : DANGER_DARK) : (theme.dark ? theme.accent : OK_LIGHT);
        return <g key={i}>
          <circle cx={xs(i)} cy={ys(v)} r="3.5" fill={theme.bg} stroke={dotC} strokeWidth="1.8"/>
        </g>;
      })}
      {/* x labels */}
      {labels.map((l, i) => (
        <text key={i} x={xs(i)} y={H - 4} fontSize="9" textAnchor="middle" fill={theme.faint}>{l}</text>
      ))}
    </svg>
  );
}

// ─── COACHING SCREEN ─────────────────────────────────────────
function CoachingScreen({ theme, onNav }) {
  const insights = [
    { cat: 'recovery', priority: 'high', title: 'Höj D-vitamin före hösten',
      body: 'Ditt nivå (56 nmol/L) ligger under optimalt. 30 min sol mitt på dagen + 2000 IE/dag i 8 veckor förväntas ge 75–90 nmol/L.', based: ['Vitamin D'] },
    { cat: 'sleep', priority: 'high', title: 'Sänk kortisol med fönster-sömn',
      body: 'Morgonkortisol 612 nmol/L är förhöjt. Sov 22:30–06:30 i 14 dagar och dimma ljuset 1h innan. Mediterad andning 4-7-8 vid kvällen.', based: ['Kortisol AM','HRV'] },
    { cat: 'nutrition', priority: 'medium', title: 'Justera LDL via fiber',
      body: 'LDL 3.4 ligger 0.4 över referens. Lägg till 30g havre + 200g linser/vecka. Kontrollerad studie visar −0.2 mmol/L på 6 veckor.', based: ['LDL','HDL'] },
    { cat: 'training', priority: 'low', title: 'Lägg till Zon-2 cardio',
      body: 'Aktivt brukar din HRV gynnas av 2× 45 min Zon-2 (puls 130–145). Kombinera med befintligt styrkepass för optimal restitution.', based: ['HRV','Vilopuls'] },
  ];
  const catColor = (k) => ({
    training: '#A78BFA', nutrition: '#ffb547', recovery: theme.accent, sleep: '#7DB9FF',
  }[k]);
  const catLabel = (k) => ({
    training: 'Träning', nutrition: 'Kost', recovery: 'Återhämtning', sleep: 'Sömn',
  }[k]);

  return (
    <Screen theme={theme} padTop={56}>
      <div style={{ padding: '0 20px 18px' }}>
        <div style={{ fontSize: 13, color: theme.muted }}>Personliga rekommendationer</div>
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: -0.7, marginTop: 2 }}>AI Coach</div>
      </div>

      {/* Header card */}
      <div style={{ padding: '0 16px 16px' }}>
        <BioCard theme={theme} padding={16} style={{ position: 'relative', overflow: 'hidden',
          background: theme.dark
            ? `linear-gradient(135deg, rgba(167,139,250,0.12) 0%, ${theme.card} 60%)`
            : `linear-gradient(135deg, rgba(124,92,255,0.06) 0%, ${theme.card} 60%)`
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 14,
              background: `linear-gradient(135deg, ${theme.accent}, #A78BFA)`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: theme.dark ? '#0a0a0f' : '#fff',
            }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <path d="M12 2l1.8 4.6L18.5 8 14 11.5l1.5 5L12 14l-3.5 2.5L10 11.5 5.5 8l4.7-1.4L12 2z" fill="currentColor"/>
              </svg>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>4 nya insikter</div>
              <div style={{ fontSize: 12, color: theme.muted, marginTop: 2 }}>Baserat på senaste 13 markörer + HRV-trend</div>
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <BioButton theme={theme} fullWidth size="md"
              icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg>}>
              Generera ny analys
            </BioButton>
          </div>
        </BioCard>
      </div>

      {/* Insights list */}
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {insights.map((ins, i) => (
          <BioCard key={i} theme={theme} padding={16}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6,
                            padding: '4px 10px', borderRadius: 999,
                            background: `${catColor(ins.cat)}1f` }}>
                <span style={{ width: 6, height: 6, borderRadius: 99, background: catColor(ins.cat) }} />
                <span style={{ fontSize: 11, fontWeight: 600, color: catColor(ins.cat), letterSpacing: 0.3 }}>{catLabel(ins.cat).toUpperCase()}</span>
              </div>
              <span style={{ fontSize: 10, color: theme.faint, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase' }}>
                {ins.priority === 'high' ? '● Hög' : ins.priority === 'medium' ? '◐ Medel' : '○ Låg'} prio
              </span>
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: -0.2, lineHeight: 1.3 }}>{ins.title}</div>
            <div style={{ fontSize: 13, color: theme.muted, marginTop: 6, lineHeight: 1.5 }}>{ins.body}</div>
            <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
              {ins.based.map(b => (
                <span key={b} style={{
                  fontSize: 10, fontWeight: 600, padding: '4px 8px', borderRadius: 999,
                  background: theme.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,15,20,0.04)',
                  color: theme.muted,
                }}>{b}</span>
              ))}
            </div>
          </BioCard>
        ))}
      </div>
    </Screen>
  );
}

// ─── ACTIVITY SCREEN ─────────────────────────────────────────
function ActivityScreen({ theme, onNav }) {
  const fields = [
    { label: 'HRV', value: 58, unit: 'ms', range: [20,100] },
    { label: 'Vilopuls', value: 52, unit: 'bpm', range: [40,80] },
    { label: 'Sömn', value: 7.4, unit: 'h', range: [4,10] },
    { label: 'Sömnkvalitet', value: 82, unit: '%', range: [0,100] },
    { label: 'Steg', value: 9420, unit: '', range: [0,15000] },
    { label: 'Aktiva kcal', value: 540, unit: 'kcal', range: [0,1500] },
  ];
  return (
    <Screen theme={theme} padTop={20} padBottom={32}>
      <div style={{ padding: '40px 16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button onClick={() => onNav && onNav('home')} style={{
          width: 40, height: 40, borderRadius: 999, background: theme.card,
          border: `0.5px solid ${theme.border}`, color: theme.text, cursor: 'pointer',
        }}>←</button>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Logga aktivitet</div>
        <div style={{ width: 40 }} />
      </div>

      <div style={{ padding: '0 20px 18px' }}>
        <div style={{ fontSize: 28, fontWeight: 700, letterSpacing: -0.7 }}>Idag</div>
        <div style={{ fontSize: 13, color: theme.muted, marginTop: 2 }}>Måndag, 4 maj 2026</div>
      </div>

      {/* Auto-import banner */}
      <div style={{ padding: '0 16px 16px' }}>
        <BioCard theme={theme} padding={14}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 36, height: 36, borderRadius: 10,
                          background: theme.dark ? 'rgba(0,229,199,0.12)' : 'rgba(16,185,129,0.10)',
                          display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8" stroke={theme.dark ? theme.accent : OK_LIGHT} strokeWidth="2" strokeLinecap="round"/></svg>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>Synkat från Apple Health</div>
              <div style={{ fontSize: 11, color: theme.muted, marginTop: 1 }}>Senast uppdaterad 9:42</div>
            </div>
            <span style={{ fontSize: 13, color: theme.accent, fontWeight: 600 }}>Aktiv</span>
          </div>
        </BioCard>
      </div>

      {/* Fields */}
      <div style={{ padding: '0 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {fields.map(f => {
          const pct = (f.value - f.range[0]) / (f.range[1] - f.range[0]);
          return (
            <BioCard key={f.label} theme={theme} padding={14}>
              <div style={{ fontSize: 11, color: theme.muted, fontWeight: 600, letterSpacing: 0.4, textTransform: 'uppercase' }}>{f.label}</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, marginTop: 6 }}>
                <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: -0.7,
                                fontVariantNumeric: 'tabular-nums', lineHeight: 1 }}>{f.value.toLocaleString('sv-SE')}</span>
                <span style={{ fontSize: 12, color: theme.muted }}>{f.unit}</span>
              </div>
              <div style={{ height: 4, borderRadius: 99, marginTop: 10,
                            background: theme.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,15,20,0.05)',
                            overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${pct * 100}%`, background: theme.accent, borderRadius: 99 }} />
              </div>
            </BioCard>
          );
        })}
      </div>

      <div style={{ padding: '20px 16px 0' }}>
        <BioButton theme={theme} fullWidth size="lg">Spara dagens logg</BioButton>
      </div>
    </Screen>
  );
}

// ─── PROFILE SCREEN ──────────────────────────────────────────
function ProfileScreen({ theme, onNav }) {
  const [sex, setSex] = React.useState('female');
  return (
    <Screen theme={theme} padTop={56}>
      <div style={{ padding: '0 20px 24px', display: 'flex', alignItems: 'center', gap: 14 }}>
        <Avatar initial="J" theme={theme} size={64} />
        <div>
          <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5 }}>Johanna Lindqvist</div>
          <div style={{ fontSize: 13, color: theme.muted, marginTop: 2 }}>johanna@example.se</div>
        </div>
      </div>

      <SectionHeader title="Profilinformation" theme={theme} />
      <div style={{ padding: '0 16px 16px' }}>
        <BioCard theme={theme} padding={0}>
          <ProfileField theme={theme} label="Fullständigt namn" value="Johanna Lindqvist" />
          <ProfileField theme={theme} label="Födelsedatum" value="1991-08-14" />
          <div style={{ padding: '14px 16px', borderBottom: `0.5px solid ${theme.border}` }}>
            <div style={{ fontSize: 11, color: theme.muted, fontWeight: 600, marginBottom: 8, letterSpacing: 0.3, textTransform: 'uppercase' }}>Biologiskt kön</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {[['male','Man'],['female','Kvinna'],['other','Annat']].map(([k,l]) => (
                <button key={k} onClick={() => setSex(k)} style={{
                  flex: 1, padding: '10px', borderRadius: 999,
                  border: `1px solid ${sex === k ? theme.accent : theme.border}`,
                  background: sex === k ? (theme.dark ? 'rgba(0,229,199,0.10)' : 'rgba(16,185,129,0.06)') : 'transparent',
                  color: sex === k ? (theme.dark ? theme.accent : OK_LIGHT) : theme.muted,
                  fontWeight: 600, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit',
                }}>{l}</button>
              ))}
            </div>
          </div>
          <ProfileField theme={theme} label="Längd" value="168 cm" />
          <ProfileField theme={theme} label="Vikt" value="64 kg" last />
        </BioCard>
      </div>

      <SectionHeader title="Inställningar" theme={theme} />
      <div style={{ padding: '0 16px 16px' }}>
        <BioCard theme={theme} padding={0}>
          {[
            ['Notifikationer', 'På', '🔔'],
            ['Apple Health', 'Synkat', '❤️'],
            ['Språk', 'Svenska', '🌐'],
            ['Integritet', '', '🔒'],
          ].map(([l, v, ic], i, arr) => (
            <div key={l} style={{
              display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px',
              borderBottom: i < arr.length - 1 ? `0.5px solid ${theme.border}` : 'none',
            }}>
              <span style={{ fontSize: 16, opacity: 0.7 }}>{ic}</span>
              <div style={{ flex: 1, fontSize: 14, fontWeight: 500 }}>{l}</div>
              {v && <div style={{ fontSize: 13, color: theme.muted }}>{v}</div>}
              <svg width="8" height="14" viewBox="0 0 8 14"><path d="M1 1l6 6-6 6" stroke={theme.faint} strokeWidth="2" fill="none" strokeLinecap="round"/></svg>
            </div>
          ))}
        </BioCard>
      </div>

      <div style={{ padding: '0 16px' }}>
        <BioButton theme={theme} variant="ghost" fullWidth>Logga ut</BioButton>
      </div>
    </Screen>
  );
}

function ProfileField({ theme, label, value, last }) {
  return (
    <div style={{ padding: '14px 16px', borderBottom: last ? 'none' : `0.5px solid ${theme.border}`,
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div>
        <div style={{ fontSize: 11, color: theme.muted, fontWeight: 600, letterSpacing: 0.3, textTransform: 'uppercase' }}>{label}</div>
        <div style={{ fontSize: 14, fontWeight: 500, marginTop: 4 }}>{value}</div>
      </div>
      <svg width="8" height="14" viewBox="0 0 8 14"><path d="M1 1l6 6-6 6" stroke={theme.faint} strokeWidth="2" fill="none" strokeLinecap="round"/></svg>
    </div>
  );
}

// ─── AUTH SCREEN ─────────────────────────────────────────────
function AuthScreen({ theme }) {
  return (
    <div style={{ width: '100%', height: '100%', background: theme.bg, color: theme.text,
                  display: 'flex', flexDirection: 'column', padding: '70px 24px 32px',
                  position: 'relative', overflow: 'hidden' }}>
      {/* glow */}
      <div style={{ position: 'absolute', top: -100, left: -100, width: 320, height: 320,
                    background: `radial-gradient(circle, ${theme.accentGlow} 0%, transparent 70%)`,
                    pointerEvents: 'none' }} />
      <div style={{ position: 'absolute', bottom: -120, right: -100, width: 320, height: 320,
                    background: theme.dark ? 'radial-gradient(circle, rgba(167,139,250,0.18) 0%, transparent 70%)'
                                            : 'radial-gradient(circle, rgba(124,92,255,0.10) 0%, transparent 70%)',
                    pointerEvents: 'none' }} />

      <div style={{ marginBottom: 48 }}>
        <Logomark theme={theme} />
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', position: 'relative', zIndex: 2 }}>
        <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: -1, lineHeight: 1.05 }}>
          Förstå din<br/>
          <span style={{ color: theme.accent }}>biologi</span>.
        </div>
        <div style={{ fontSize: 15, color: theme.muted, marginTop: 14, lineHeight: 1.5, maxWidth: 280 }}>
          Skanna ditt blodprov. AI tolkar värdena och översätter dem till handling.
        </div>

        <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <input placeholder="namn@email.se" style={{
            height: 52, padding: '0 16px', borderRadius: 14,
            background: theme.card, border: `0.5px solid ${theme.border}`,
            color: theme.text, fontSize: 15, fontFamily: 'inherit', outline: 'none',
          }}/>
          <input type="password" placeholder="Lösenord" style={{
            height: 52, padding: '0 16px', borderRadius: 14,
            background: theme.card, border: `0.5px solid ${theme.border}`,
            color: theme.text, fontSize: 15, fontFamily: 'inherit', outline: 'none',
          }}/>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, position: 'relative', zIndex: 2 }}>
        <BioButton theme={theme} fullWidth size="lg">Logga in</BioButton>
        <BioButton theme={theme} variant="ghost" fullWidth>Skapa konto</BioButton>
        <div style={{ textAlign: 'center', fontSize: 12, color: theme.faint, marginTop: 4 }}>
          Genom att fortsätta godkänner du våra villkor
        </div>
      </div>
    </div>
  );
}

function Logomark({ theme }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <div style={{ width: 36, height: 36, borderRadius: 10,
                    background: `linear-gradient(135deg, ${theme.accent}, #A78BFA)`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: theme.dark ? '#0a0a0f' : '#fff' }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
          <path d="M12 3v18M5 8c4 1 10 1 14 0M5 16c4-1 10-1 14 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </svg>
      </div>
      <span style={{ fontSize: 17, fontWeight: 700, letterSpacing: -0.3 }}>Bio<span style={{ color: theme.accent }}>·</span>AI</span>
    </div>
  );
}

// ─── ONBOARDING SCREEN ───────────────────────────────────────
function OnboardingScreen({ theme }) {
  return (
    <div style={{ width: '100%', height: '100%', background: theme.bg, color: theme.text,
                  display: 'flex', flexDirection: 'column', padding: '70px 24px 32px',
                  position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 60, left: '50%', transform: 'translateX(-50%)',
                    width: 280, height: 280, pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', inset: 0, borderRadius: 999,
                      background: `radial-gradient(circle, ${theme.accentGlow} 0%, transparent 60%)` }}/>
        {/* concentric rings */}
        <svg width="280" height="280" viewBox="0 0 280 280" style={{ position: 'relative' }}>
          {[60, 90, 120].map(r => (
            <circle key={r} cx="140" cy="140" r={r}
                    stroke={theme.accent} strokeWidth="0.8" fill="none" opacity={1 - r/180}/>
          ))}
          <circle cx="140" cy="140" r="40" fill={theme.accent} fillOpacity="0.15"/>
          <circle cx="140" cy="140" r="40" stroke={theme.accent} strokeWidth="1.5" fill="none"/>
          <text x="140" y="148" fontSize="24" fontWeight="700" fill={theme.accent} textAnchor="middle">86</text>
        </svg>
      </div>

      <div style={{ flex: 1 }} />

      <div style={{ position: 'relative', zIndex: 2 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1.5, color: theme.accent, textTransform: 'uppercase' }}>02 / 03</div>
        <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: -0.8, marginTop: 12, lineHeight: 1.15 }}>
          Personliga referensintervall.
        </div>
        <div style={{ fontSize: 15, color: theme.muted, marginTop: 12, lineHeight: 1.5 }}>
          Vi anpassar normalvärden efter ålder, kön och historik — så du ser vad som faktiskt är optimalt för <em>din</em> biologi.
        </div>

        {/* dots */}
        <div style={{ display: 'flex', gap: 6, marginTop: 28, marginBottom: 24 }}>
          {[0,1,2].map(i => (
            <div key={i} style={{
              height: 6, width: i === 1 ? 22 : 6, borderRadius: 99,
              background: i === 1 ? theme.accent : theme.border,
              transition: 'all 0.2s',
            }}/>
          ))}
        </div>

        <BioButton theme={theme} fullWidth size="lg">Nästa</BioButton>
        <div style={{ textAlign: 'center', marginTop: 14, fontSize: 13, color: theme.muted, fontWeight: 500 }}>Hoppa över</div>
      </div>
    </div>
  );
}

Object.assign(window, {
  ResultsScreen, BiomarkerCard, DashboardScreen, TrendScreen, TrendChart,
  CoachingScreen, ActivityScreen, ProfileScreen, ProfileField,
  AuthScreen, Logomark, OnboardingScreen,
});
