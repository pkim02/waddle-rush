// Original hand-lettered Hangul. Coordinates are on a 16-row sprite grid.
const glyph={
  뒤:[[0,0,10,3],[0,2,3,6],[0,6,10,3],[0,10,11,3],[4,12,3,4],[12,0,4,16]],
  뚱:[[0,0,7,2],[0,0,3,5],[0,4,7,2],[8,0,7,2],[8,0,3,5],[8,4,7,2],[0,7,15,2],[6,8,3,3],
    [3,10,9,2],[2,11,3,4],[10,11,3,4],[3,14,9,2]],
  러:[[0,0,10,3],[6,2,4,7],[0,6,10,3],[0,8,4,7],[0,13,10,3],[12,0,4,16],[9,6,4,3]],
  시:[[4,0,4,8],[3,6,6,4],[2,8,4,4],[6,8,4,4],[1,10,4,4],[7,10,4,4],[0,12,4,3],[8,12,4,3],[13,0,4,16]],
  '!':[[0,0,5,9],[0,8,4,3],[0,12,4,4]]
}
export function logo(canvas){
  canvas.width=212;canvas.height=86
  const c=canvas.getContext('2d')
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
  function line(str,x0,y0,w,h,colors){
    let start=x0
    const pts=[]
    Array.from(str).forEach((ch,k)=>{
      const offset=k===0||k===str.length-1?2:0
      for(const [l,top,width,height] of glyph[ch]){
        for(let j=Math.round(top*h/16);j<Math.round((top+height)*h/16);j++){
          const x=start+Math.round(l*w)+Math.floor((h-j)*.12)
          pts.push([x,y0+j+offset,Math.round((l+width)*w)-Math.round(l*w),j])
        }
      }
      start+=Math.round((ch==='시'?19:18)*w)
    })
    for(const [out,yoff,color] of [[4,5,'#11134a'],[4,2,'#11134a'],[4,0,'#11134a'],[2,4,'#2541aa'],[2,2,'#3867d9'],[2,1,'#152061']]){
      for(const [x,y,n] of pts)rect(x-out,y+yoff-out,n+out*2,1+out*2,color)
    }
    for(const [x,y,n,j] of pts){
      const f=j/h
      rect(x,y,n,1,colors[f<.09?0:f<.5?1:f<.8?2:f<.91?3:4])
    }
  }
  for(const s of [-1,1])for(let j=0;j<3;j++){
    const w=29-5*j,x=s===1?180:32-w
    rect(x-2,47+7*j-2,w+4,8,'#12154e');rect(x,47+7*j,w,4,'#a8eaff');rect(x,47+7*j,w,2,'#fff')
  }
  line('뒤뚱뒤뚱',24,4,2.32,29,['#fff','#ffffff','#d8f6ff','#a2e5ff','#80baff'])
  line('러시!',25,39,3.78,36,['#fffdac','#ffe849','#ffbf16','#ff9523','#ff7026'])
  for(const [x,y,z] of [[14,24,1],[197,27,1],[6,34,0],[205,16,0]]){
    for(let j=-4;j<=4;j++){
      const w=(Math.abs(j)>1?0:Math.abs(j)===1?1:3)*(z+1)
      rect(x-w,y+j*(z+1),2*w+z+1,z+1,'white')
    }
  }
}
