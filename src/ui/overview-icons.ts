import {button} from './dom';

// Paths from the supplied home-page design, normalized to a 24px viewBox.
import paths from './overview-icons.json';

export function overviewIcon(kind:keyof typeof paths){
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.classList.add('overview-icon');
  path.setAttribute('d',paths[kind]);
  svg.append(path);
  return svg;
}

export function overviewButton(kind:keyof typeof paths,label:string,action:()=>void){
  const b=button('','overview-'+kind,action);
  b.setAttribute('aria-label',label);
  b.append(overviewIcon(kind));
  return b;
}

export function decorateScenes(host:HTMLElement,canAdd:boolean,add:()=>void){
  for(const item of host.querySelectorAll('.scene-task')){
    const name=item.querySelector('.scene-task-name')?.textContent??'';
    const kind=/回家|到家/.test(name)?'home':/离家|出门/.test(name)?'leave':/影院|观影/.test(name)?'cinema':/睡觉|睡眠|晚安/.test(name)?'sleep':'play';
    const art=item.querySelector('.scene-task-icon');
    if(art&&!art.querySelector('img'))art.replaceChildren(overviewIcon(kind));
  }
  if(canAdd){
    const b=overviewButton('add','添加自动化',add);
    b.dataset.focusKey='add-scene';
    host.append(b);
    host.hidden=false;
  }
}
