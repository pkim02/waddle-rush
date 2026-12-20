import {clamp,ink,blue,ice,snow,accents,ellipse,rect,box,sparkle} from './art.js'

// Render the tracked person in lane coordinates. A stable torso length rather
// than the frame bounds determines scale, so crouching doesn't enlarge the person.
export function actor(c,p,m,t,x,y,size=1,gear='mittens'){
  const {sprite,points:pts,torso,aspect}=m
  const h=size*87/torso,w=h*aspect
  const centerX=(pts[7][0]+pts[8][0])*.5,centerY=(pts[7][1]+pts[8][1])*.5
  const top=y-centerY*h,left=x-centerX*w
  const project=q=>[left+q[0]*w,top+q[1]*h]
  const color=accents[p],bright=p?'#fff6ac':'#ff9a9f',dark=p?'#dd6b05':'#a41749'
  const fraction=m.solo?1:.5
  const sourceX=m.solo?0:(1-p)*.5
  c.save()
  c.translate(left+(1-sourceX)*w,top)
  c.scale(-1,1)
  c.imageSmoothingEnabled=true
  c.drawImage(sprite,sourceX*sprite.width,0,sprite.width*fraction,sprite.height,0,0,w*fraction,h)
  c.restore()
  const head=pts[0]
  // Team beanie and a pom-pom, kept clear of the eyes.
  if(head){
    const [hx,hy]=project(head)
    c.save();c.translate(hx,hy-17*size);c.scale(size,size)
    c.rotate(clamp(Math.atan2(pts[2][1]-pts[1][1],(pts[2][0]-pts[1][0])*aspect),-.45,.45))
    ellipse(c,0,-14,22,16,ink);ellipse(c,0,-14,19,14,dark);ellipse(c,-2,-15,17,12,color)
    rect(c,-12,-22,10,3,bright);rect(c,-15,-19,4,4,bright)
    box(c,-24,-12,48,13,ink,3);box(c,-21,-10,42,8,snow,2)
    for(let i=-16;i<=16;i+=8)rect(c,i,-8,3,6,ice)
    ellipse(c,0,-32,9,8,ink);ellipse(c,0,-32,7,6,snow)
    rect(c,1,-32,5,4,ice)
    c.restore()
  }
  for(const s of [0,1]){
    const hand=pts[5+s],elbow=pts[3+s]
    if(!hand)continue
    const [hx,hy]=project(hand)
    c.save();c.translate(hx,hy);c.scale(size,size)
    if(elbow)c.rotate(Math.atan2(hand[1]-elbow[1],(hand[0]-elbow[0])*aspect))
    if(gear==='wings'){
      for(let i=-1;i<=1;i++){
        const width=i===0?29:23
        ellipse(c,12,i*9,width,9,ink);ellipse(c,12,i*9,width-3,6,blue)
        ellipse(c,16,i*9,width-10,3,'#5081d8')
      }
      box(c,-13,-16,10,33,ink,2);rect(c,-11,-13,6,27,color)
    } else {
      ellipse(c,6,0,14,12,ink);ellipse(c,6,0,12,10,color)
      rect(c,5,-7,7,3,bright);rect(c,-3,5,12,4,dark)
      box(c,-11,-11,8,23,ink,2);rect(c,-9,-8,4,16,snow)
    }
    c.restore()
    if(gear==='wings'&&m.flap>.55)sparkle(c,hx+Math.cos(6*t+s)*19,hy-23,1.35)
  }
}
