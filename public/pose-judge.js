export const poseTitle='아스트라 포즈 대결'
export const judgeName='GPT-6.3 Astra'
export const instructions='가운데 포즈 3개를 따라 하세요. 찰칵 소리가 날 때까지 자세를 유지하면 GPT-6.3 Astra가 10점 만점으로 채점해요.'
export const privacy='카메라 영상은 이 Mac에만 머물러요. 관절을 선으로 이은 그림 한 장을 OpenAI에 보내며 Codex 사용량이 차감돼요.'
export const judgeError='인터넷 연결과 Codex의 ChatGPT 로그인 상태를 확인해 주세요.'
export async function submitPoses(poses,signal){
  const res=await fetch('/judge',{method:'POST',headers:{'Content-Type':'application/json','X-Waddle':'pose-off'},body:JSON.stringify(poses),signal})
  if(!res.ok)throw Error('채점을 마치지 못했어요')
  return res.json()
}
