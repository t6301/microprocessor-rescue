(()=>{
'use strict';
const $=s=>document.querySelector(s),lesson=window.CH5_LESSON,clips=window.CH5_AUDIO||{},audio=$('#narration');
const STORE='microprocessor-ch5-records-v1',PREFS='microprocessor-ch5-prefs-v1';
let records={},prefs={voice:true,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,volume:.65,delay:3};
try{records=JSON.parse(localStorage.getItem(STORE)||'{}');if(!records||typeof records!=='object'||Array.isArray(records))records={};}catch{}
try{prefs={...prefs,...JSON.parse(localStorage.getItem(PREFS)||'{}')};}catch{}
prefs.volume=Number.isFinite(Number(prefs.volume))?Math.min(1,Math.max(0,Number(prefs.volume))):.65;
if(![3,5,8].includes(Number(prefs.delay)))prefs.delay=3;
let missionIndex=0,epoch=0,current=null,raf=0,last=0,paused=false,mode='waiting',selectedPrediction=null,started=false,workingCompleted=false,lastLine=null;
function savePrefs(){try{localStorage.setItem(PREFS,JSON.stringify(prefs));}catch{}}
function storeRecords(){try{localStorage.setItem(STORE,JSON.stringify(records));}catch{$('#workStatus').textContent='瀏覽器無法儲存紀錄，請在離開前下載。';}}
function renderProgress(){const done=lesson.missions.filter(m=>records[m.id]?.completed).length;$('#progressText').textContent=done+' / '+lesson.missions.length;$('#progressBar').style.width=done/lesson.missions.length*100+'%';const units=['5-1','5-2','5-3','5-4'],names=['中斷的認識','控制原理與優先順序','中斷式資料傳輸','中斷控制器晶片'];$('#missionNav').innerHTML=units.map((unit,u)=>`<section class="unit-block"><h2>${unit}<span>${names[u]}</span></h2>${lesson.missions.map((m,i)=>m.section===unit?`<button data-mission="${i}" aria-current="${i===missionIndex}"><span class="nav-number">${records[m.id]?.completed?'✓':String(i+1).padStart(2,'0')}</span><span class="nav-title">${m.title}</span></button>`:'').join('')}</section>`).join('');$('#missionNav').querySelectorAll('button').forEach(b=>b.onclick=()=>{if(!started){$('#bootDialog').showModal();return;}runMission(Number(b.dataset.mission));});}
function setMode(next){mode=next;$('#scene').dataset.state=next;syncControls();}
function syncControls(){const active=!!current;$('#pauseBtn').disabled=!active;$('#pauseBtn').textContent=paused?'繼續播放':'暫停';$('#skipBtn').disabled=!active||current.kind==='gate';$('#replayBtn').disabled=mode==='waiting'||current?.kind==='gate';}
function stopSegment(){cancelAnimationFrame(raf);audio.pause();if(current){const old=current;current=null;old.resolve(false);}paused=false;syncControls();}
function conceal(){for(const s of ['#workbench','#answerOptions']){$(s).hidden=true;$(s).inert=true;}$('#completion').hidden=true;$('#helpPanel').hidden=true;$('#waitPanel').hidden=true;$('#predictionFeedback').hidden=true;}
function setSpeaker(who){$('#scene').dataset.speaker=who;$('#speakerName').textContent=who==='teacher'?'指導老師':'實習工程師 · 小岑';}
function updateProgress(value){$('#lineProgress').style.width=Math.min(100,value*100)+'%';}
function finishSegment(ok=true){if(!current)return;const old=current;current=null;cancelAnimationFrame(raf);audio.pause();if(old.kind==='line'){const node=$('#dialogueText');node.textContent=old.text;node.scrollTop=node.scrollHeight;updateProgress(1);$('#voiceState').textContent='本幕結束';}else{$('#waitPanel').hidden=true;}syncControls();old.resolve(ok);}
function frame(now){
  if(!current)return;
  const dt=Math.max(0,(now-last)/1000);last=now;
  if(!paused){
    current.elapsed+=dt;
    if(current.kind==='line'){
      let elapsed=current.elapsed;
      if(prefs.voice&&!current.failed&&audio.currentTime>0&&!audio.paused)elapsed=audio.currentTime;
      const duration=prefs.voice&&!current.failed&&Number.isFinite(audio.duration)&&audio.duration>0?audio.duration:current.duration;
      const ratio=Math.min(1,elapsed/duration),characters=Math.floor(current.text.length*ratio),node=$('#dialogueText');
      node.textContent=current.text.slice(0,characters);node.scrollTop=node.scrollHeight;updateProgress(ratio);
      if((audio.ended&&prefs.voice&&!current.failed)||elapsed>=duration){finishSegment();return;}
    }else{const remaining=Math.max(0,current.duration-current.elapsed);$('#countdownNumber').textContent=Math.ceil(remaining);if(remaining<=0){finishSegment();return;}}
  }
  raf=requestAnimationFrame(frame);
}
function beginAudio(segment){
  if(!prefs.voice||!segment.file){segment.failed=true;$('#voiceState').textContent='文字閱讀模式';return;}
  audio.src=segment.file;audio.volume=prefs.volume;
  audio.play().then(()=>{if(current===segment)$('#voiceState').textContent='口述播放中';}).catch(()=>{if(current!==segment)return;segment.failed=true;$('#voiceState').textContent='文字閱讀模式';$('#readingStatus').textContent='配音暫未播放，依文字閱讀時間繼續；可按重播本幕再試。';});
}
audio.addEventListener('error',()=>{if(current?.kind==='line'){current.failed=true;$('#voiceState').textContent='配音未載入，改用閱讀計時';}});
function speak(key,text,who,keepMode=false){
  stopSegment();if(!keepMode)setMode('narrating');setSpeaker(who);$('#dialogueText').textContent='';$('#voiceState').textContent=prefs.voice?'準備口述':'文字閱讀模式';$('#readingStatus').textContent='對談文字會依序出現，聽完後再進入下一幕。';updateProgress(0);
  const data=clips[key]||{};lastLine={key,text,who};
  return new Promise(resolve=>{const segment={kind:'line',key,text,who,file:data.file,duration:data.seconds||Math.max(7,text.length*.16),elapsed:0,failed:false,resolve};current=segment;beginAudio(segment);last=performance.now();syncControls();raf=requestAnimationFrame(frame);});
}
function wait(seconds,title){
  stopSegment();setMode('countdown');$('#waitPanel').hidden=false;$('#countdownNumber').textContent=seconds;$('#waitTitle').textContent=title;$('#readingStatus').textContent='思考倒數中，選項與操作區尚未開放。';
  return new Promise(resolve=>{current={kind:'gate',duration:seconds,elapsed:0,resolve};last=performance.now();syncControls();raf=requestAnimationFrame(frame);});
}
function togglePause(){if(!current)return;paused=!paused;if(paused){audio.pause();$('#readingStatus').textContent='已暫停，按「繼續播放」後再接續。';$('#voiceState').textContent='暫停中';}else{last=performance.now();if(current.kind==='line'&&prefs.voice&&!current.failed){const segment=current;audio.play().catch(()=>{if(current===segment)segment.failed=true;});}$('#readingStatus').textContent=current.kind==='gate'?'倒數繼續。':'對談繼續。';}syncControls();}
function status(message,type=''){const node=$('#workStatus');node.textContent=message;node.className='work-status'+(type?' '+type:'');if(type==='error'){$('#studyGuide').open=true;node.textContent+='　需要提示可看上方「看圖解說」。';}}
function complete(summary,data){
  if(workingCompleted)return;workingCompleted=true;
  const mission=lesson.missions[missionIndex],entry={mission:mission.title,source:mission.section+' '+mission.pages,completed:true,prediction:selectedPrediction,summary,data,completedAt:new Date().toISOString()};
  records[mission.id]=entry;storeRecords();renderProgress();status(summary,'success');$('#completion').hidden=false;$('#completionDetail').textContent=summary;$('#nextMission').textContent=missionIndex<lesson.missions.length-1?'接手下一項任務 →':'結束班次，查看交班紀錄 →';
}
function incidentVisual(id){const labels={stack:['FR → CS → IP','Stack / SP − 6','IRET / SP ＋ 6'],vector:['向量 n → 4×n','IP低・IP高・CS低・CS高','CS×16＋IP'],mask:['CLI → IF＝0','INTR等待 / NMI上升緣','STI → IF＝1'],polling:['固定：從0開始','巡更：從上次的下一個','檢查 → 服務'],daisy:['CPU → 前級 → 後級','有請求的前級先認可','服務完成再往後'],encoder:['IR0 → 輸入7','0＝請求','11111 ＋ A2A1A0'],transfer:['裝置提出INT','CPU接受 → INTA認可','CPU讀資料 → IRET'],pcpriority:['NMI → 主0 → 主1','主2＝從PIC的入口','從8…15 → 主3…7'],registers:['IRR＝有人請求','IMR＝先遮罩','PIC ISR＝正在服務'],capacity:['一主 s 從','主剩 8−s / 從有 8×s','可用線＝8＋7×s'],cas:['主PIC輸出CAS','從PIC讀入識別碼','相符者回應向量']};return '<div class="board-flow">'+labels[id].map(line=>'<b>'+line+'</b>').join('<span>↓</span>')+'</div>';}
function updateStudy(m){$('#guideImage').src='assets/diagrams/'+m.id+'.svg';$('#guideImage').alt=m.title+'的課本式圖解';$('#guidePage').textContent=m.section+' '+m.pages;$('#guidePoints').innerHTML=m.guide.map((t,i)=>'<li><b>'+String(i+1).padStart(2,'0')+'</b><span>'+t+'</span></li>').join('');$('#guideZoomImg').src=$('#guideImage').src;$('#guideZoomImg').alt=$('#guideImage').alt;$('#guideCaption').textContent='依課本相應圖表重繪的教學示意；配合上方頁碼對照。';}
async function runMission(index,withIntro=false){
  epoch++;const token=epoch;stopSegment();missionIndex=index;selectedPrediction=null;workingCompleted=false;conceal();renderProgress();
  const m=lesson.missions[index];updateStudy(m);$('#sceneCode').textContent='事件 '+String(index+1).padStart(2,'0')+' / '+m.section;$('#sourceBadge').textContent=m.pages;$('#missionTitle').textContent=m.title;$('#sceneDescription').textContent=m.scene;$('#scene').classList.toggle('server',m.image==='server');$('#stepLabel').textContent='情境對談 → 思考預判 → 動手處理';$('#workTitle').textContent=m.title;$('#workGoal').textContent=m.goal;$('#sceneVisual').innerHTML=incidentVisual(m.id);status('觀察目前配置，試著動手調整。');
  $('#scene').scrollIntoView({behavior:'auto',block:'start'});
  if(withIntro){if(!await speak('intro',lesson.intro,'teacher')||token!==epoch)return;}
  for(let j=0;j<m.dialogue.length;j++){const d=m.dialogue[j];$('#stepLabel').textContent='對談 '+(j+1)+' / 3';if(!await speak('m'+index+'-d'+j,d.text,d.who)||token!==epoch)return;}
  if(!await wait(Number(prefs.delay),'先想一想，選項即將出現。')||token!==epoch)return;
  setMode('answering');$('#stepLabel').textContent='輪到你預判';$('#readingStatus').textContent='選擇你的判斷。選答後先聽老師解析，再開放操作。';$('#answerOptions').hidden=false;$('#answerOptions').inert=false;$('#answerOptions').innerHTML=m.choices.map((c,i)=>`<button data-answer="${i}"><b>${i===0?'A':'B'}</b><span>${c}</span></button>`).join('');
  $('#answerOptions').scrollIntoView({behavior:prefs.motion?'smooth':'auto',block:'nearest'});
  $('#answerOptions').querySelectorAll('button').forEach(b=>b.onclick=async()=>{
    if(mode!=='answering')return;
    selectedPrediction={choice:Number(b.dataset.answer),text:m.choices[Number(b.dataset.answer)],correct:Number(b.dataset.answer)===m.answer};$('#answerOptions').hidden=true;$('#answerOptions').inert=true;$('#predictionFeedback').hidden=false;$('#predictionFeedback').textContent=selectedPrediction.correct?'預判正確。接著聽老師說明怎麼動手處理。':'預判已記錄。先聽老師釐清概念，再到操作區驗證。';$('#stepLabel').textContent='老師解析與操作準備';
    if(!await speak('m'+index+'-explain',m.explain,'teacher')||token!==epoch)return;
    if(!await wait(2,'準備接手，操作區即將開放。')||token!==epoch)return;
    setMode('working');$('#workbench').hidden=false;$('#workbench').inert=false;$('#stepLabel').textContent='動手處理中';$('#readingStatus').textContent='操作區已開放。向下操作；有疑問可按「問老師」。';window.CH5Games[m.id]($('#gameArea'),{status:(message,type)=>{if(token===epoch)status(message,type);},complete:(summary,data)=>{if(token===epoch)complete(summary,data);},defer:(action,milliseconds)=>setTimeout(()=>{if(token===epoch)action();},milliseconds)});$('#workbench').scrollIntoView({behavior:prefs.motion?'smooth':'auto',block:'start'});
  });
}
function showRecords(){if(current&&!paused)togglePause();$('#recordsList').innerHTML=lesson.missions.map(m=>{const r=records[m.id];return `<div class="record-line"><b>${r?.completed?'✓':'○'} ${m.title}</b><p>${r?.completed?r.summary:'尚未完成操作驗收。'}</p>${r?.completed?'<p>預判：'+(r.prediction?.correct?'正確':'已經解析修正')+'｜'+m.pages+'</p>':''}</div>`;}).join('');$('#recordsDialog').showModal();}
$('#pauseBtn').onclick=togglePause;
$('#skipBtn').onclick=()=>{if(current?.kind==='line')finishSegment();};
$('#replayBtn').onclick=async()=>{
  if(!lastLine||current?.kind==='gate')return;
  if(current?.kind==='line'){
    const active=current;audio.pause();active.elapsed=0;active.failed=false;$('#dialogueText').textContent='';updateProgress(0);paused=false;beginAudio(active);last=performance.now();syncControls();
  }else if(mode==='working'){await speak('m'+missionIndex+'-explain',lesson.missions[missionIndex].explain,'teacher',true);}
  else if(mode==='answering'){const m=lesson.missions[missionIndex],d=m.dialogue[2];await speak('m'+missionIndex+'-d2',d.text,d.who,true);}
};
$('#voiceToggle').checked=!!prefs.voice;$('#motionToggle').checked=!!prefs.motion;$('#volumeSlider').value=Math.round(prefs.volume*100);$('#delaySelect').value=String(prefs.delay);document.body.classList.toggle('reduced-motion',!prefs.motion);
$('#voiceToggle').onchange=()=>{prefs.voice=$('#voiceToggle').checked;savePrefs();if(current?.kind==='line'){if(!prefs.voice){current.elapsed=Math.max(current.elapsed,audio.currentTime||0);audio.pause();current.failed=true;$('#voiceState').textContent='文字閱讀模式';}else{$('#voiceState').textContent='下幕啟用口述；或按重播本幕';}}};
$('#motionToggle').onchange=()=>{prefs.motion=$('#motionToggle').checked;document.body.classList.toggle('reduced-motion',!prefs.motion);savePrefs();};
$('#volumeSlider').oninput=()=>{prefs.volume=Number($('#volumeSlider').value)/100;audio.volume=prefs.volume;savePrefs();};$('#delaySelect').onchange=()=>{prefs.delay=Number($('#delaySelect').value);savePrefs();};
$('#askBtn').onclick=async()=>{if(mode!=='working')return;const m=lesson.missions[missionIndex];$('#helpPanel').hidden=false;$('#helpQuestion').textContent=m.qa.q;$('#helpAnswer').textContent=m.qa.a;await speak('m'+missionIndex+'-qa',m.qa.a,'teacher',true);};
$('#closeHelp').onclick=()=>{$('#helpPanel').hidden=true;if(current?.key.endsWith('-qa'))stopSegment();};
$('#nextMission').onclick=async()=>{if(missionIndex<lesson.missions.length-1){runMission(missionIndex+1);$('#scene').scrollIntoView({behavior:prefs.motion?'smooth':'auto',block:'start'});}else{const token=epoch;$('#nextMission').disabled=true;await speak('closing',lesson.closing,'teacher',true);if(token===epoch){$('#nextMission').disabled=false;showRecords();}}};
$('#showRecords').onclick=showRecords;$('#closeRecords').onclick=()=>$('#recordsDialog').close();
$('#downloadRecords').onclick=()=>{const obj={course:lesson.title,chapter:lesson.chapter,exportedAt:new Date().toISOString(),completed:lesson.missions.filter(m=>records[m.id]?.completed).length,total:lesson.missions.length,records:lesson.missions.map(m=>records[m.id]||{mission:m.title,completed:false})};const blob=new Blob([JSON.stringify(obj,null,2)],{type:'application/json;charset=utf-8'}),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='中斷救援隊_交班紀錄_'+new Date().toISOString().slice(0,10)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);};
$('#newShift').onclick=()=>{if(!confirm('開新班次會封存目前的本機紀錄並重新開始。要繼續嗎？'))return;try{localStorage.setItem(STORE+'-previous',JSON.stringify(records));}catch{}records={};storeRecords();$('#recordsDialog').close();runMission(0);};
async function start(voice){prefs.voice=voice;$('#voiceToggle').checked=voice;savePrefs();started=true;$('#bootDialog').close();await runMission(0,true);}
$('#startBtn').onclick=()=>start(true);$('#silentBtn').onclick=()=>start(false);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&current&&!paused)togglePause();});
$('#zoomGuide').onclick=()=>{if(current&&!paused)togglePause();$('#guideDialog').showModal();};$('#closeGuide').onclick=()=>$('#guideDialog').close();$('#toggleZoom').onclick=()=>$('#guideDialog').classList.toggle('zoomed');
if(window.CH5_VOICE_PENDING){prefs.voice=false;$('#voiceToggle').checked=false;$('#voiceToggle').disabled=true;$('#startBtn').disabled=true;$('#startBtn').textContent='個人音色準備中';$('#silentBtn').textContent='先看圖與文字，開始任務';$('#voicePendingNote').hidden=false;}
if(window.CH5_VOICE_PARTIAL){$('#startBtn').textContent='開始任務 · 聆聽老師開場';$('#voicePendingNote').hidden=false;$('#voicePendingNote').textContent='已匯入老師 Lee cc 開場口述；其餘對談目前使用動態文字。';}
renderProgress();updateStudy(lesson.missions[0]);$('#bootDialog').showModal();
})();
