import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import missions from '../../static/missions.json';
import { useGameStore } from '../Stores/GameStore';
import { MenuMeasureContext } from './menuMeasureContext';
import ModePreview from './ModePreview';
import { useSpinStore } from '../Spin/SpinStore';

export default function ModeSelector({ mode, onMode, onDefense }) {
  const { t } = useTranslation(), measuring = useContext(MenuMeasureContext);
  const s = useGameStore(), brewing = mode === 'brewing';
  const modes = s.guide.completed ? ['brewing','defense','spin','guide'] : ['guide','brewing','defense','spin'];
  const switchMode = direction => onMode(modes[(modes.indexOf(mode) + direction + modes.length) % modes.length]);
  const missionLabel = (id, m) => `${t(m.name)} · ${m.rewardPotion ? t('potions.' + m.rewardPotion + '.name') : ''} · ${m.timeLimit ? t('time.seconds', { value: m.timeLimit }) : t('time.unlimited')} · ${'★'.repeat(s.records[id] || 0)}`;
  return <section className="mode-selector" aria-label={t('mode.choose')}>
    <h2>{t('mode.choose')}</h2>
    <div className="mode-carousel">
      <button className="mode-arrow" aria-label={t('mode.previous')} onClick={() => switchMode(-1)}>‹</button>
      <div className="mode-preview">
        {!measuring && <ModePreview mode={mode} rating={s.records[s.selectedLevel] || 0} equipment={s.equippedItems} />}
        <strong className="mode-name" aria-live="polite">{t(mode === 'guide' ? 'guide.title' : brewing ? 'mode.brewing' : mode === 'spin' ? 'spin.title' : 'arena.title')}</strong>
      </div>
      <button className="mode-arrow" aria-label={t('mode.next')} onClick={() => switchMode(1)}>›</button>
    </div>
    <div className="mode-actions">
      {brewing ? <label className="mode-mission"><span className="sr-only">{t('menu.mission')}</span>
        <span className="mode-mission-value" aria-hidden="true">{missionLabel(s.selectedLevel, missions[s.selectedLevel])}</span>
        <select aria-label={t('menu.mission')} value={s.selectedLevel} onChange={e => s.setLevel(e.target.value)}>
          {Object.entries(missions).sort(([, a], [, b]) => a.difficulty - b.difficulty).map(([id, m]) => <option key={id} value={id}>
            {missionLabel(id, m)}
          </option>)}
        </select>
      </label> : <p className="mode-defense-note">{t(mode === 'guide' ? 'guide.summary' : mode === 'spin' ? 'spin.prepare' : 'mode.prepare')}</p>}
      <button className="mode-play" onClick={() => mode === 'guide' ? s.enterGuide() : brewing ? s.beginMission(s.selectedLevel) : mode === 'spin' ? useSpinStore.getState().enter() : onDefense()}>{t('menu.play')}</button>
    </div>
  </section>;
}
