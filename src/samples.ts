import type { Stack } from './config';

export const samples: Record<Stack, string> = {
  js: 'const buildCard=(name,active)=>({name:name,active:active,items:["docs","issues","pull requests"]})\nconsole.log(buildCard("Paperloom",true))\n',
  ts: 'type Card={ name:string,active:boolean }\nconst buildCard=(name:string):Card=>({name:name,active:true})\nconsole.log(buildCard("Paperloom"))\n',
  'react-js': 'const ProjectCard=({name,active})=>{const badge=active?"Running":"Paused";return <article className="card"><h2>{name}</h2><small>{badge}</small></article>}\nexport default ProjectCard\n',
  'react-ts': 'type ProjectProps={name:string,active:boolean}\n\nexport const ProjectCard=({name,active}:ProjectProps)=>{const badges=["Open source","React","Vite"];return <article className="card" data-active={active}><h2>{name}</h2><ul>{badges.map(badge=><li key={badge}>{badge}</li>)}</ul></article>}\n',
};
