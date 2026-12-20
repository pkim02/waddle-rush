export const ink='#101449',blue='#253fa1',sun='#ffcd21',pink='#ff3652',ice='#a1ecff',snow='#fffef7'
export const accents=[pink,sun]
export const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n))
export function rect(c,x,y,w,h,color){
  c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
}
export function box(c,x,y,w,h,color='white',r=4){
  rect(c,x+r,y,w-r*2,h,color);rect(c,x,y+r,w,h-2*r,color)
  if(r>2)rect(c,x+Math.floor(r/2),y+Math.floor(r/2),w-2*Math.floor(r/2),h-2*Math.floor(r/2),color)
}
export function badge(c,x,y,w,h,bg=ink){
  box(c,x-w/2-2,y-h/2-2,w+4,h+6,ink,5)
  box(c,x-w/2,y-h/2,w,h,bg)
}
export function word(c,s,x,y,size=22,color='white',stroke=0,limit=400){
  const ko=/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(s)
  c.textAlign='center';c.textBaseline='middle';c.lineJoin='round'
  c.font=ko?Math.round(size*.74)+'px GameKR, sans-serif':size+'px Jersey, monospace'
  if(ko)y+=1
  if(stroke){c.lineWidth=stroke;c.strokeStyle=ink;c.strokeText(s,x,y+1,limit)}
  c.fillStyle=color;c.fillText(s,x,y,limit)
}
export function ellipse(c,x,y,rx,ry,color){
  for(let i=-Math.floor(ry);i<=ry;i++){
    const r=Math.round(rx*Math.sqrt(1-(i/(ry+.45))**2))
    if(r>0)rect(c,x-r,y+i,2*r,1,color)
  }
}
function pivot(c,x,y,z=1,flip=1){
  c.save();c.translate(Math.round(x),Math.round(y));c.scale(flip*z,z)
}
const white='#fffef4',shade='#a0bced',dark='#192066',indigo='#293d9d',light='#537bdf',orange='#ff8316'
export function penguin(c,x,y,z,p=0,{t=0,face=p?-1:1,left=.18,right=.18,squat=0,walk=0,blink=false,happy=false,hurt=false}={}){
  const wool=accents[p],seam=p?'#ff8019':'#ac123e',trim=p?'#fff599':'#ff9291'
  pivot(c,x,y,z,face)
  const bounce=Math.round(Math.sin(t*13)*walk*2)
  // Boots
  for(const s of [-1,1]){
    let h=Math.min(0,s*bounce)*2
    ellipse(c,s*7,13+h,7,3,ink);ellipse(c,s*7,13+h,6,2,orange);ellipse(c,s*7+1,12+h,5,1,sun)
  }
  c.translate(0,13);c.scale(1+squat*.12,1-squat*.38);c.translate(0,-13+Math.abs(bounce)*-.5)
  // Articulated flippers
  for(const s of [-1,1]){
    let f=(s*face===-1?left:right)
    c.save();c.translate(s*9,1);c.rotate(-s*(f-.13)*2.52)
    ellipse(c,s*5,4,4,8,ink);ellipse(c,s*5,4,3,7,indigo)
    rect(c,s*5-1,0,2,6,light);c.restore()
  }
  ellipse(c,0,0,13,14,ink);ellipse(c,0,-4,13,12,ink)
  ellipse(c,0,0,12,13,dark);ellipse(c,0,-4,12,11,indigo)
  ellipse(c,1,-6,10,8,'#3252bb');ellipse(c,-3,-12,4,1,light)
  rect(c,-6,-12,3,1,ice);rect(c,-8,-11,2,1,light)
  ellipse(c,1,6,10,7,shade);ellipse(c,2,5,9,6,white)
  ellipse(c,-3,-3,6,7,white);ellipse(c,6,-3,6,7,white)
  ellipse(c,2,0,8,5,white)
  for(const s of [-1,1]){
    const ex=s*5+2
    if(hurt){rect(c,ex-2,-5,4,1,ink);rect(c,ex-1,-6,2,3,ink)}
    else if(blink||happy){rect(c,ex-2,-4,4,1,ink);if(happy)rect(c,ex-1,-5,2,1,ink)}
    else {ellipse(c,ex,-4,2,2,ink);rect(c,ex-1,-6,1,2,'white');rect(c,ex,-3,1,1,blue)}
    rect(c,ex+(s<0?-4:0),-1,3,2,'#ff938c')
  }
  ellipse(c,3,-1,3,happy?3:1,'#9a2936');if(happy)rect(c,2,0,3,2,pink)
  ellipse(c,3,-2,3,1,orange);rect(c,2,-3,2,1,sun)
  // Wind-blown knit scarf
  let wave=Math.round(1.4*Math.sin(12*t))
  box(c,-19,1+wave,11,5,ink,1);box(c,-18,2+wave,10,3,wool,1)
  rect(c,-20,1+wave,3,2,wool);rect(c,-20,4+wave,3,1,seam)
  box(c,-13,1,25,5,ink,2);box(c,-12,1,23,4,seam,1)
  rect(c,-11,1,21,2,wool);rect(c,-8,1,6,1,trim);rect(c,-8,3,4,3,seam);rect(c,-8,2,3,3,wool)
  c.restore()
}
export function fish(c,x,y,z=1,gold=false,flip=1) {
  pivot(c,x,y,z,flip)
  let fill=gold?sun:'#ff6050',lo=gold?orange:'#da2252'
  for(let i=0;i<6;i++){rect(c,5+i,-i,2,2*i+1,ink);if(i>1&&i<5)rect(c,5+i,1-i,1,2*i-1,fill)}
  ellipse(c,-1,0,8,6,ink);ellipse(c,-1,0,7,5,lo);ellipse(c,-1,-1,7,4,fill)
  rect(c,-5,-4,6,1,white);box(c,-6,2,10,2,white,1);rect(c,-6,-2,2,3,ink);rect(c,-6,-2,1,1,white)
  rect(c,0,-2,2,4,lo);rect(c,2,-1,1,2,lo)
  c.restore()
}
export function egg(c,x,y,z=1,gold=false){
  pivot(c,x,y,z)
  ellipse(c,0,1,8,8,ink);ellipse(c,0,-2,7,8,ink);ellipse(c,0,1,7,7,gold?orange:shade)
  ellipse(c,0,-2,6,7,gold?sun:white);ellipse(c,-2,1,4,5,gold?sun:white)
  rect(c,-3,-6,2,3,'white');rect(c,1,-1,3,3,gold?'#f99718':'#58c4e6');rect(c,-4,4,2,2,gold?'#f99718':'#58c4e6')
  c.restore()
}
export function thorn(c,x,y,z=1,t=0){
  pivot(c,x,y,z)
  for(let i=0;i<8;i++){
    let a=i*Math.PI/4+.8*t
    for(let j=5;j<11;j++)rect(c,Math.cos(a)*j-1,Math.sin(a)*j-1,3,3,ink)
  }
  ellipse(c,0,0,9,8,ink);ellipse(c,0,0,7,6,'#622492');ellipse(c,-1,-3,5,3,'#a963d9')
  for(let s of [-1,1]) {rect(c,s*3-2,-2,4,4,white);rect(c,s*2-1,-1,2,3,ink);rect(c,s*4-2,-3,4,2,ink)}
  rect(c,-2,4,4,1,pink); c.restore()
}
export function copter(c,x,y,z,p,t=0,opts={}){
  pivot(c,x,y,z,p?-1:1)
  rect(c,-25,1,22,5,ink);rect(c,-24,2,20,3,accents[p]);box(c,-27,-3,5,9,ink,1);rect(c,-26,-2,3,5,accents[p])
  rect(c,-11,11,3,6,ink);rect(c,9,11,3,6,ink);rect(c,-17,16,34,2,ink)
  ellipse(c,0,0,18,15,ink);ellipse(c,0,0,17,14,'#5fc8f2');ellipse(c,1,-2,15,11,'#c5f8ff')
  penguin(c,2,-2,.75,p,{...opts,face:1,t})
  box(c,-17,4,34,9,ink,3);box(c,-16,5,32,7,accents[p],2);rect(c,-12,5,23,1,white);rect(c,12,7,3,3,white)
  rect(c,-2,-20,4,6,ink);let w=7+Math.round(Math.abs(Math.sin(t*21))*19)
  box(c,-w,-21,w*2,3,ink,1);rect(c,-w+2,-20,w*2-4,1,'#93e0ff')
  c.restore()
}
export function flake(c,x,y,z=1,color=white){
  pivot(c,x,y,z)
  for(const a of [0,Math.PI/4,Math.PI/2,-Math.PI/4]){c.save();c.rotate(a);rect(c,-1,-6,2,12,color);c.restore()}
  c.restore()
}
export function snowball(c,x,y,z=1){
  pivot(c,x,y,z);ellipse(c,0,0,9,9,ink);ellipse(c,0,0,8,8,'#70b8fa');ellipse(c,-1,-1,7,7,white)
  rect(c,1,2,3,1,ice);rect(c,-4,-4,2,1,ice);c.restore()
}
export function platform(c,x,y,w){
  box(c,x-w/2-2,y-1,w+4,14,ink,4)
  box(c,x-w/2,y,w,11,'#4888e4',3);box(c,x-w/2,y,w,7,'#7decff',2)
  box(c,x-w/2,y,w,4,white,1)
  for(let j=6;j<w-3;j+=14) rect(c,x-w/2+j,y+4,4,3,white)
}
export function flag(c,x,y,z=1,p=0){
  pivot(c,x,y,z);rect(c,-1,-1,3,20,ink);box(c,-1,-2,16,12,ink,1)
  rect(c,1,-1,13,9,accents[p]);rect(c,3,0,2,6,white);c.restore()
}
export function sparkle(c,x,y,z=1){
  pivot(c,x,y,z)
  for(let i=6;i>=0;i--){
    const w=i===0?6:i<2?3:i<3?2:1
    for(let s of [-1,1])rect(c,-w,i*s,2*w,1,i<2?white:sun)
  }
  c.restore()
}
export function stick(c,points,x,y,w,h,color,legs=false){
  if(!points)return
  const p=points.map(q=>q&&[x+q[0]*w,y+q[1]*h])
  const mid=(i,j)=>p[i]&&p[j]&&[(p[i][0]+p[j][0])/2,(p[i][1]+p[j][1])/2]
  let edges=[[p[0],mid(1,2)],...[ [1,2],[1,3],[3,5],[2,4],[4,6],[1,7],[2,8],[7,8],...(legs?[[7,9],[8,10],[9,11],[10,12]]:[]) ].map(([a,b])=>[p[a],p[b]])]
  const r=clamp(Math.min(h,w)/52,1.6,5)
  c.save();c.lineCap='round'
  for(const outline of [true,false]){
    c.strokeStyle=c.fillStyle=outline?ink:color;c.lineWidth=r*(outline?2.3:1.3)
    for(let [a,b] of edges)if(a&&b){c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke()}
    for(let i=0;i<(legs?13:9);i++)if(p[i]){c.beginPath();c.arc(...p[i],r*((i===0?2.1:1)+(outline?.45:0)),0,Math.PI*2);c.fill()}
  }
  c.restore()
}
