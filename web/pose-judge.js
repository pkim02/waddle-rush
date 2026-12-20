// Public edition. No network calls, pictures, storage or server credentials.
export const poseTitle='포즈 대결'
export const judgeName='동작 일치도'
export const instructions='가운데 포즈 3개를 따라 하세요. 찰칵 소리가 날 때까지 유지하면 팔 각도와 몸의 기울기를 비교해요.'
export const privacy='카메라 영상과 관절 좌표는 이 기기 안에서만 처리해요. 포즈를 각각 10점 만점으로 채점하고 평균을 내요.'
export const judgeError='두 손과 팔꿈치가 모두 보이는지 확인하고 다시 시도해 주세요.'
const middle=(a,b)=>a&&b&&[(a[0]+b[0])/2,(a[1]+b[1])/2]
function vectors(p){
  const neck=middle(p[1],p[2]),waist=middle(p[7],p[8])
  return [[p[1],p[3]],[p[3],p[5]],[p[2],p[4]],[p[4],p[6]],[waist,neck],[neck,p[0]]].map(([a,b])=>{
    if(!a||!b)return null
    const x=b[0]-a[0],y=b[1]-a[1]
    return Math.hypot(x,y)<.005?null:Math.atan2(y,x)
  })
}
export function compare(target,player){
  const goal=vectors(target),actual=vectors(player)
  // Directions are independent of limb length, position and image scale.
  return goal.map((angle,i)=>{
    if(angle==null||actual[i]==null)return 0
    const error=Math.acos(Math.max(-1,Math.min(1,Math.cos(actual[i]-angle))))*180/Math.PI
    const allowed=i<4?10:7, miss=i<4?83:38
    return (i<4?2:1)*Math.max(0,Math.min(1,(miss-error)/(miss-allowed)))
  })
}
export async function submitPoses(rows){
  const panels=[1,2].map(p=>rows.map(([goal,...both])=>compare(goal,both[p-1])))
  const scores=panels.map(player=>Math.round(player.flat().reduce((a,b)=>a+b,0)/rows.length))
  const a=scores[0]<=scores[1]?0:1
  const gaps=[0,2,4].map(j=>panels[a].reduce((sum,r)=>sum+r[j]+r[j+1],0)/(j===4?2:4))
  const help=['왼쪽 팔꿈치와 손목의 높이를 확인해 보세요!','오른쪽 팔꿈치와 손목의 높이를 확인해 보세요!','머리와 몸의 기울기도 맞춰 보세요!']
  const hidden=rows.some(r=>!r[a+1].slice(3,7).every(Boolean))
  const comment=hidden?'팔꿈치와 손목이 모두 보이게 서 보세요!':Math.min(...scores)>=9?'두 선수 모두 포즈를 멋지게 따라 했어요!':help[gaps.indexOf(Math.min(...gaps))]
  return {scores,comment}
}
