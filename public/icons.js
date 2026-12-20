const icons={
  bot:'M7 0h2v3h3v1h2v3h2v5h-2v2h-2v1H4v-1H2v-2H0V7h2V4h2V3h3zM4 6v4h3V6zM9 6v4h3V6zM6 12v1h4v-1z',
  volume:'M1 6h3V5h1V4h1V3h1V2h2v12H7v-1H6v-1H5v-1H4v-1H1zM10 5h1v1h1v4h-1v1h-1zM12 3h1v1h1v2h1v4h-1v2h-1v1h-1v-2h1V5h-1z',
  muted:'M1 6h3V5h1V4h1V3h1V2h2v12H7v-1H6v-1H5v-1H4v-1H1zM10 5h2v2h1V5h2v2h-1v2h1v2h-2V9h-1v2h-2V9h1V7h-1z',
  full:'M1 1h6v2H3v4H1zM9 1h6v6h-2V3H9zM1 9h2v4h4v2H1zM13 9h2v6H9v-2h4z',
  shrink:'M1 5h4V1h2v6H1zM9 1h2v4h4v2H9zM1 9h6v6H5v-4H1zM9 9h6v2h-4v4H9z',
  pause:'M3 2h4v12H3zM9 2h4v12H9z',
  back:'M7 1h2v2H7v2H5v2h10v2H5v2h2v2h2v2H7v-1H5v-2H3v-2H1V6h2V4h2V2h2z',
  trophy:'M3 1h10v2h3v5h-2v2h-3v1H9v2h3v2H4v-2h3v-2H5v-1H2V8H0V3h3zM2 5v2h1v1h1V7H3V5zM13 5v2h-1v1h1V7h1V5zM5 3v3h1V4h2V3z',
  game:'M3 3h10v1h1v2h1v3h1v4h-1v1h-3v-1h-1v-1h-1v-1H6v1H5v1H4v1H1v-1H0V9h1V6h1V4h1zM4 5v2H2v1h2v2h1V8h2V7H5V5zM11 5v2h2V5zM9 8v2h2V8z',
  star:'M6 1h1v3h1v1h1v1h3v1H9v1H8v1H7v4H6V9H5V8H4V7H1V6h3V5h1V4h1zM12 0h1v2h2v1h-2v2h-1V3h-2V2h2zM12 9h1v2h2v1h-2v2h-1v-2h-2v-1h2z',
  camera:'M1 3h9v1h1v2h1V5h1V4h2v8h-2v-1h-1v-1h-1v2h-1v1H1v-1H0V4h1zM2 5v2h3V5z',
  key:'M0 3h16v10H0zM2 5v1h2V5zM5 5v1h2V5zM8 5v1h2V5zM11 5v1h3V5zM2 7v1h2V7zM5 7v1h2V7zM8 7v1h2V7zM11 7v1h3V7zM4 10v1h8v-1z',
  play:'M3 1h2v1h2v1h1v1h2v1h2v1h1v1h2v2h-2v1h-1v1h-2v1H8v1H7v1H5v1H3z',
  home:'M7 1h2v1h1v1h1v1h1v1h1v1h1v1h1v2h-2v6H9v-4H7v4H3V9H1V7h1V6h1V5h1V4h1V3h1V2h1z'
}
export function icon(i){
  if(i==='players')return '<svg aria-hidden="true" viewBox="0 0 26 16">'+['#ff4354','#ffdb28'].map((col,i)=>'<g transform="translate('+i*11+' 0)"><path fill="#111446" d="M4 0h6v1h2v2h1v6h1v2h1v5H0v-5h1V9h1V3h1V1h1z"/><path fill="'+col+'" d="M5 2h4v1h1v1h1v4h-1v1H5V8H4V4h1zM4 10h7v1h1v1h1v2H2v-2h1v-1h1z"/></g>').join('')+'</svg>'
  return '<svg aria-hidden="true" viewBox="0 0 16 16"><path fill-rule="evenodd" d="'+icons[i]+'"/></svg>'
}
export function button(id,text,i='',cls=''){
  return '<button type="button" class="btn '+cls+'" data-act="'+id+'">'+(i?icon(i):'')+text+'</button>'
}
export function tool(id,label,i){
  return '<button type="button" class="btn icon" data-act="'+id+'" aria-label="'+label+'" title="'+label+'">'+icon(i)+'</button>'
}
