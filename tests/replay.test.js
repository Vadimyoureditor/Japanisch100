const { chromium } = require('playwright');
const URL='file:///home/user/japanisch100/index.html';
const MOCK=`(function(){window.__yt={loads:[],cues:[],block:{}};
 window.YT={Player:function(id,o){const self=this,el=document.getElementById(id),f=document.createElement('iframe');f.id=id;f.__tag=Math.random();f.src='about:blank';el.replaceWith(f);window.__yt.p=self;window.__yt.host=o.host;window.__yt.made=(window.__yt.made||0)+1;
  let st=-1,t0=0,base=0,vid=o.videoId;const now=()=>performance.now()/1000,cur=()=>st===1?base+(now()-t0):base,fire=x=>{st=x;o.events.onStateChange&&o.events.onStateChange({data:x})};
  self.vid=()=>vid;self.getCurrentTime=()=>cur();self.getDuration=()=>window.__yt.dur||240;self.end=()=>{base=cur();fire(0)};self.getPlayerState=()=>st;
  self.playVideo=()=>{if(window.__yt.block[vid]){o.events.onError({data:150});return}t0=now();fire(1)};
  self.pauseVideo=()=>{base=cur();fire(2)};self.seekTo=x=>{base=x;t0=now()};
  self.loadVideoById=x=>{vid=x.videoId;base=x.startSeconds||0;t0=now();window.__yt.loads.push(vid+'@'+base.toFixed(1));fire(1)};
  self.cueVideoById=x=>{vid=x.videoId;base=x.startSeconds||0;window.__yt.cues.push(vid);fire(5)};
  setTimeout(()=>o.events.onReady&&o.events.onReady({target:self}),30)}};
 setTimeout(()=>window.onYouTubeIframeAPIReady&&window.onYouTubeIframeAPIReady(),10)})();`;

let fail=0;const ok=(c,m,x='')=>{console.log(c?'OK  ':'FAIL',m,x);if(!c)fail++};
const LRC='[00:01.00]夏の終わり | natsu no owari\n[00:05.00]ささやき | sasayaki\n[00:09.00]さよなら | sayonara\n[00:13.00]またね | mata ne';
(async()=>{const b=await chromium.launch(),errs=[];const ctx=await b.newContext({viewport:{width:1280,height:860}});
 await ctx.route(/youtube\.com\/iframe_api/,r=>r.fulfill({status:200,contentType:'text/javascript',body:MOCK}));
 const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
 await p.addInitScript(l=>{if(sessionStorage.getItem('i'))return;sessionStorage.setItem('i',1);localStorage.setItem('jp100.v1',JSON.stringify({opt:{ytok:true,lrok:true},lyrp:{lsw:l}}))},LRC);
 await p.goto(URL);await p.click('.tab[data-v=song]');await p.evaluate(()=>__tvm(true));await p.click('.cov[data-v=lsw]');await p.waitForSelector('#sgd[data-sg=lsw]');await p.waitForTimeout(500);
 await p.evaluate(()=>{window.__yt.dur=16});
 const st=async n=>console.log(n,JSON.stringify(await p.evaluate(()=>({t:+window.__yt.p.getCurrentTime().toFixed(1),s:window.__yt.p.getPlayerState(),sub:(document.querySelector('#ysub')||{}).textContent,subH:(document.querySelector('#ysub')||{}).hidden,ka:!!document.querySelector('.krtv'),kal:(document.querySelector('.krtv .kal.cur')||{}).textContent,heard:JSON.parse(localStorage.getItem('jp100.v1')).heard,toast:(document.querySelector('#toast')||{}).textContent}))));
 
 await p.evaluate(()=>window.__yt.p.playVideo());await p.waitForTimeout(6000);ok(await p.evaluate(()=>document.querySelector('#ysub').hidden),'Beim ersten Anhören noch keine Untertitel');
 await p.waitForTimeout(9000);ok(/またね/.test(await p.evaluate(()=>document.querySelector('#ysub').textContent)),'Erstes Anhören: am Ende freigeschaltet, Untertitel erscheinen');
 await p.evaluate(()=>window.__yt.p.end());await p.waitForTimeout(3000);
 // Zweites Mal über den Fernseher wählen (wie ein Nutzer)
 await p.click('.krmb');await p.waitForSelector('.krmenu');await p.click('.krmenu .cov[data-v=lsw]');
 await p.waitForTimeout(1500);
 const a=await p.evaluate(()=>({t:window.__yt.p.getCurrentTime(),kal:(document.querySelector('.krtv .kal.cur')||{}).textContent||''}));
 ok(a.t<3&&/夏の終わり/.test(a.kal),'Nach dem Ende im TV neu gewählt: Karaoke beginnt am Anfang',JSON.stringify(a));
 await p.waitForTimeout(5000);
 ok(/ささやき/.test(await p.evaluate(()=>(document.querySelector('.krtv .kal.cur')||{}).textContent||'')),'Liedtext läuft beim zweiten Mal mit');
 ok(!errs.filter(e=>!/font|ERR_FAILED/.test(e)).length,'keine Fehler',JSON.stringify(errs));
 await b.close();console.log(fail?fail+' FEHLER':'ALLES OK');process.exit(fail?1:0)})();