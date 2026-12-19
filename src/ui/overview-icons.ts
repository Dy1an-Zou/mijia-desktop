import {button} from './dom';

// Paths from the supplied home-page design, normalized to a 24px viewBox.
const paths={
  home:'M3 11 12 4l9 7M5 10v10h4v-6h6v6h4V10',
  leave:'M14 4h5v16h-5M10 12H3m3-3-3 3 3 3',
  cinema:'M5 5h14q2 0 2 2v8q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zm5 4 4 2-4 2zM8 21h8',
  sleep:'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  add:'M12 5v14M5 12h14',
  temperature:'M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0z',
  humidity:'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z',
  light:'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z',
  climate:'M5 5h14q2 0 2 2v5q0 2-2 2H5q-2 0-2-2V7q0-2 2-2zM6 11h12M7 18v2M12 18v3M17 18v2',
  curtain:'M3 4h18M6 4c2 5 2 11 0 16M18 4c-2 5-2 11 0 16',
  fan:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM13.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0ZM12 10.5c0-3 2-5 4-4M13.5 12c3 0 5 2 4 4M12 13.5c0 3-2 5-4 4M10.5 12c-3 0-5-2-4-4',
  switch:'M7 3h10q3 0 3 3v12q0 3-3 3H7q-3 0-3-3V6q0-3 3-3zM9.5 3v18M14.5 3v18',
  camera:'M18 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM14 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM9 21h6M12 16v5',
  tv:'M3 5h18v13H3zM9 21h6',
  washer:'M4 21V3h16v18zM7 6h3M16.5 13a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0Z',
  airer:'M3 7h18M5 7l-2 8m6-8v10m6-10v10m4-10 2 8',
  sensor:'M9 3v11a4 4 0 1 0 5 0V5q0-4-5-2zM17 5h3m-3 4h2',
  device:'M7 3h10q3 0 3 3v12q0 3-3 3H7q-3 0-3-3V6q0-3 3-3zM10 17h4',
  layout:'M3 4h7v7H3zM14 4h7v4h-7zM3 15h7v5H3zM14 12h7v8h-7z',
  settings:'M9 5 10 2h4l1 3 2 1 3-.5 2 3-2.5 2.5v2l2.5 2.5-2 3-3-.5-2 1-1 3h-4l-1-3-2-1-3 .5-2-3L4.5 13v-2L2 8.5l2-3 3 .5zM15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0Z',
  play:'M6 4v16l13-8z',
  down:'m6 9 6 6 6-6'
} as const;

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
