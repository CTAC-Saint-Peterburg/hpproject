import {useTranslation} from 'react-i18next';
import {groups,offsets,useTypeSettings} from './typeSettings';
import SpellHint from '../Pot/SpellHint';

export default function TypeSettings(){
  const {t}=useTranslation(), {sizes,change}=useTypeSettings();
  return <section className="audio-settings type-settings"><h2>{t('type.title')}</h2>
    {Object.entries(groups).map(([group,keys])=><fieldset key={group}><legend>{t({menu:'type.menu',brewing:'mode.brewing',defense:'arena.title'}[group])}</legend>
      {keys.map(key=>{
        const offset=sizes[key], level=t('type.level'+offsets.indexOf(offset));
        return <div key={key} className="type-row"><label>{t('type.'+key)} · {level}
          <input type="range" min="-4" max="4" step="2" value={offset} aria-valuetext={level} onChange={e=>change(key,Number(e.target.value))}/></label>
          {key==='menuText'?<button type="button" tabIndex={-1} aria-disabled="true">{t('menu.play')}</button>
            :key.endsWith('Icons')?<span className="type-icon" style={{'--sample':(30+offset)+'px'}}><SpellHint spellId={2} labelKey="brewing.coolLabel"/></span>
            :<span style={{fontSize:(14+offset)+'px'}}>{key==='arenaLabels'?t('arena.disoriented',{seconds:3}):t(key==='recipe'?'ingredients.1':'display.selectTarget')}</span>}
        </div>;
      })}
    </fieldset>)}
  </section>;
}
