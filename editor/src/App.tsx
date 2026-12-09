import { useState } from 'react';

import { setLang, useLang } from './i18n';
import { EffectSwitcherApp } from './effect-switcher/EffectSwitcherApp';
import { ModularMbApp } from './modular-mb/ModularMbApp';
import { ScopePanel } from './scope/ScopePanel';
import { FreestyleApp } from './freestyle/FreestyleApp';
import { FeelItApp } from './drummer/FeelItApp';

type Project = 'switcher' | 'amp' | 'mmb' | 'scope' | 'freestyle' | 'feelit';

/** `?app=freestyle` opent de freestyle-machine (spinoffs/freestyle-machine/
 *  MOCKUP.md) meteen, zonder de editorkop: een eigen scherm voor de laptop
 *  van de rapper. */
function initialProject(): Project {
  const app = new URLSearchParams(window.location.search).get('app');
  // `?app=feelit`: de meespelende drummer (src/drummer), een pagina voor de telefoon.
  if (app === 'feelit' || app === 'feel-it') return 'feelit';
  return app === 'freestyle' ? 'freestyle' : 'mmb';
}

export function App(): JSX.Element {
  // Modular MB is waar het werk zit, dus daar begin je.
  const [project, setProject] = useState<Project>(initialProject);

  if (project === 'freestyle') return <FreestyleApp onExit={() => setProject('mmb')} />;
  if (project === 'feelit') return <FeelItApp onExit={() => setProject('mmb')} />;

  return (
    <main style={{ fontFamily: 'var(--mb-font-sans)', padding: 16, position: 'relative' }}>
      {/* Op een smal scherm (telefoon) lopen logo en tabs door op een tweede
          regel; anders is de pagina breder dan het scherm en zoomt de
          browser alles uit, ook het toetsenbord. */}
      <header style={{ display: 'flex', alignItems: 'center', gap: '8px 16px', marginBottom: 16, flexWrap: 'wrap' }}>
        <BrainMark />
        <h1 style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.01em' }}>
          Music<span style={{ color: 'var(--mb-accent)' }}>Brain</span>{' '}
          <span
            style={{
              fontFamily: 'var(--mb-font-mono)',
              fontSize: 11,
              fontWeight: 400,
              textTransform: 'uppercase',
              letterSpacing: '0.14em',
              color: '#6b7280',
            }}
          >
            editor
          </span>
        </h1>
        <nav style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          <ProjectButton current={project} value="switcher" set={setProject}>
            Effect-switcher
          </ProjectButton>
          <ProjectButton current={project} value="amp" set={setProject}>
            Amp-switcher
          </ProjectButton>
          <ProjectButton current={project} value="mmb" set={setProject}>
            Modular MB
          </ProjectButton>
          <ProjectButton current={project} value="scope" set={setProject}>
            Scope
          </ProjectButton>
          <ProjectButton current={project} value="freestyle" set={setProject}>
            Freestyle
          </ProjectButton>
        </nav>
        <LangSwitch />
      </header>

      {project === 'switcher' && <EffectSwitcherApp />}

      {project === 'amp' && (
        <section>
          <p style={{ color: '#6b7280' }}>
            Amp-switcher editor: nog niet geïmplementeerd. Dit project routeert
            preamp-out → poweramp-in en poweramp-out → speakers, met mute-tijd.
          </p>
        </section>
      )}

      {project === 'mmb' && <ModularMbApp />}

      {project === 'scope' && (
        <section>
          <p style={{ marginTop: 0 }}>
            Live CV-vs-time trace van <code>mb_simulator</code> via{' '}
            <code>tools/scope-bridge</code> (ws://localhost:8765).
          </p>
          <ScopePanel />
        </section>
      )}
    </main>
  );
}

/** Taalwissel: klein en grijs in de hoek rechtsboven (los van de kop, zodat
 *  hij op een telefoon geen eigen regel kost), buiten de speelmodus. Toont
 *  de huidige taal; tikken wisselt. Een link met ?lang=en doet hetzelfde. */
function LangSwitch(): JSX.Element {
  const lang = useLang();
  return (
    <button type="button" onClick={() => setLang(lang === 'nl' ? 'en' : 'nl')}
      title={lang === 'nl' ? 'Taal: Nederlands — switch to English' : 'Language: English — naar het Nederlands'}
      aria-label={lang === 'nl' ? 'Switch to English' : 'Naar het Nederlands'}
      style={{
        position: 'absolute', top: 4, right: 6, display: 'inline-flex', alignItems: 'center', gap: 3, padding: '2px 4px',
        border: 'none', background: 'none', color: '#9ca3af', fontSize: 11, fontFamily: 'var(--mb-font-mono)', cursor: 'pointer',
      }}>
      <svg aria-hidden width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1">
        <circle cx="6" cy="6" r="5" /><ellipse cx="6" cy="6" rx="2.2" ry="5" /><path d="M1 6h10M2 3.2h8M2 8.8h8" />
      </svg>
      {lang.toUpperCase()}
    </button>
  );
}

/** Patch-brain merk — jack-nodes + kabelbogen; amber, matcht de site-header. */
function BrainMark(): JSX.Element {
  return (
    <svg width="40" height="34" viewBox="0 0 70 60" role="img" aria-label="MusicBrain">
      <g fill="none" stroke="var(--mb-accent)" strokeWidth={3} strokeLinecap="round">
        <path d="M14 42 Q 12 18 33 13" />
        <path d="M33 13 Q 58 12 57 33" />
        <path d="M14 42 Q 20 54 38 51" />
        <path d="M38 51 Q 54 48 57 33" />
        <path d="M25 32 Q 35 24 46 33" />
      </g>
      <g fill="#ffffff" stroke="var(--mb-accent)" strokeWidth={3}>
        <circle cx={14} cy={42} r={5.5} />
        <circle cx={33} cy={13} r={5.5} />
        <circle cx={57} cy={33} r={5.5} />
        <circle cx={38} cy={51} r={5.5} />
      </g>
      <circle cx={35.5} cy={31} r={4} fill="var(--mb-accent)" />
    </svg>
  );
}

function ProjectButton(props: {
  current: Project;
  value: Project;
  set: (p: Project) => void;
  children: React.ReactNode;
}): JSX.Element {
  const active = props.current === props.value;
  return (
    <button
      onClick={() => props.set(props.value)}
      style={{
        padding: '4px 12px',
        borderRadius: 4,
        border: active ? '1px solid var(--mb-accent-strong)' : '1px solid #cbd2d9',
        background: active ? 'var(--mb-accent)' : '#f5f7fa',
        color: active ? 'var(--mb-on-accent)' : '#1f2933',
        cursor: 'pointer',
        fontSize: 13,
        fontWeight: active ? 600 : 400,
      }}
    >
      {props.children}
    </button>
  );
}
