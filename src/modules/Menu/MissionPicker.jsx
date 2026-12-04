import {useRef} from 'react';
import {useTranslation} from 'react-i18next';

export default function MissionPicker({value,options,onChange}){
  const {t}=useTranslation(), dialog=useRef(null);
  const selectedLabel = options.find(item => item.id === value)?.label;
  return <div className="mode-mission">
    <button className="mode-mission-value" aria-haspopup="dialog" aria-label={t('menu.mission')+' · '+selectedLabel}
      onClick={()=>{dialog.current.showModal();dialog.current.querySelector('[aria-current=true]')?.focus();}}>
      {selectedLabel}</button>
    <dialog ref={dialog} className="mission-dialog" aria-label={t('menu.mission')} onClick={e=>{if(e.target===dialog.current)dialog.current.close();}}>
      <div><h2>{t('menu.mission')}</h2><div className="mission-list">{options.map(item=><button key={item.id} aria-current={item.id===value}
        onClick={()=>{dialog.current.close();onChange(item.id);}}>{item.label}</button>)}</div>
        <button onClick={()=>dialog.current.close()}>{t('menu.back')}</button></div>
    </dialog>
  </div>;
}
