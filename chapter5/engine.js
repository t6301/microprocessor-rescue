(function(root){
'use strict';
const hex=(n,width=4)=>Number(n).toString(16).toUpperCase().padStart(width,'0')+'h';
function stack(){return {step:0,sp:0x1000,fr:0x0202,cs:0x1200,ip:0x0102,saved:[],history:[]};}
const stackSteps=['FR','CS','IP','VECTOR','SERVICE','IRET'];
function stackAction(s,action){
  const expected=stackSteps[s.step];
  if(action!==expected)return {ok:false,message:action==='RET'?'RET 不能完整還原中斷保存的旗標；請依流程使用 IRET。':'目前應先完成 '+expected+'。保存順序為 FR→CS→IP。'};
  if(s.step<3){s.sp-=2;s.saved.push({reg:action,value:s[action.toLowerCase()],address:s.sp});}
  if(action==='VECTOR'){s.cs=0x2000;s.ip=0x0080;}
  if(action==='IRET'){for(const reg of ['ip','cs','fr']){const v=s.saved.pop();s[reg]=v.value;s.sp+=2;}}
  s.step++;s.history.push(action);return {ok:true,done:s.step===6};
}
function vectorRange(n){return {start:n*4,end:n*4+3};}
function decodeVector(bytes){if(bytes.length!==4||bytes.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error('需要4個有效Byte');const ip=bytes[0]+bytes[1]*256,cs=bytes[2]+bytes[3]*256;return {ip,cs,address:cs*16+ip};}
function interrupt(kind,iflag,previous=0,level=1){if(kind==='NMI')return previous===0&&level===1;if(kind==='INTR')return iflag===1&&level===1;return kind==='INT';}
const pollStart=(mode,last,count=4)=>mode==='fixed'?0:(last+1+count)%count;
function daisy(order,requests){return order.find(id=>requests.includes(id))??null;}
function encoder(requests){if(!requests.length)return null;const ir=Math.min(...requests);return {ir,pin:7-ir,code:ir.toString(2).padStart(3,'0'),vector:0xF8+ir};}
function transfer(){return {step:0,clock:0,read:0,bytes:[0x41,0x42,0x43],log:[]};}
function transferAction(s,action){
  if(s.step===0&&action==='MAIN'){s.clock++;s.log.push('主程式執行第 '+s.clock+' 步');if(s.clock===3)s.step=1;return {ok:true,done:false};}
  const expected={1:'REQUEST',2:'ACCEPT',3:'ACK',4:'READ',5:'IRET'}[s.step];
  if(action!==expected)return {ok:false,message:action==='DIRECT'?'中斷式 I/O 的傳輸仍由 CPU 控制，不能跳過 CPU 直接搬移。':'流程還未到這一步。先看請求、接受、認可與資料讀取的箭頭。'};
  if(action==='READ'){s.read++;if(s.read===3)s.step=5;}else s.step++;
  s.log.push(action==='READ'?'CPU 讀取 '+hex(s.bytes[s.read-1],2):action);
  return {ok:true,done:s.step===6};
}
const pcRank=['NMI',0,1,8,9,10,11,12,13,14,15,3,4,5,6,7];
function pcWinner(requests){return pcRank.find(n=>requests.includes(n));}
function pic(){return {irr:(1<<1)|(1<<3),imr:0,isr:0,served:[]};}
function picWinner(s){const bits=s.irr&~s.imr;for(let i=0;i<8;i++)if(bits&(1<<i))return i;return null;}
function picAccept(s){if(s.isr)return {ok:false,message:'本關不模擬巢狀中斷，請先完成正在進行的服務。'};const n=picWinner(s);if(n===null)return {ok:false,message:'目前沒有未遮罩的待處理請求。'};s.irr&=~(1<<n);s.isr=1<<n;return {ok:true,ir:n};}
function picFinish(s){if(!s.isr)return {ok:false,message:'目前沒有正在服務的裝置。'};const n=Math.log2(s.isr);s.served.push(n);s.isr=0;return {ok:true,ir:n};}
function capacity(connections){const s=connections.length;if(s>8||connections.some(c=>c===''||!Number.isInteger(Number(c))||Number(c)<0||Number(c)>7)||new Set(connections.map(Number)).size!==s)return {ok:false,message:'每個從 PIC 必須使用不同的主 PIC 輸入，且最多8個。'};return {ok:true,slave:s,pics:s+1,masterLines:8-s,slaveLines:8*s,total:8+7*s};}
const casWinner=bits=>bits==='011'?'A':bits==='110'?'B':null;
const api={hex,stack,stackSteps,stackAction,vectorRange,decodeVector,interrupt,pollStart,daisy,encoder,transfer,transferAction,pcRank,pcWinner,pic,picWinner,picAccept,picFinish,capacity,casWinner};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CH5Engine=api;
})(typeof window!=='undefined'?window:globalThis);
