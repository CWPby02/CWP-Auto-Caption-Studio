/* CWP Auto Caption Studio — editable timed captions and SRT export */
(() => {
  const $=s=>document.querySelector(s);let segments=[],projectId=null;
  const esc=v=>String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const stamp=v=>{const n=Math.max(0,Math.round(Number(v||0)*1000)),h=Math.floor(n/3600000),m=Math.floor(n%3600000/60000),s=Math.floor(n%60000/1000),ms=n%1000;return [h,m,s].map(x=>String(x).padStart(2,"0")).join(":")+"."+String(ms).padStart(3,"0");};
  function save(){const p=window.CWPStudio.state.projects.find(x=>x.id===projectId);if(p){p.captions=segments;window.CWPStudio.saveProjects();}}
  function render(){const list=$("#captionList");if(!list)return;if(!segments.length){list.innerHTML='<div class="caption-empty">Your generated captions will appear here.</div>';$("#downloadSrtBtn").disabled=true;return;}$("#downloadSrtBtn").disabled=false;list.innerHTML=segments.map((x,i)=>'<article class="caption-row" data-index="'+i+'"><div class="caption-row-head"><strong>Caption '+(i+1)+'</strong><span>'+stamp(x.start)+' – '+stamp(x.end)+'</span></div><textarea class="caption-text" rows="2" aria-label="Caption text '+(i+1)+'">'+esc(x.text)+'</textarea><div class="caption-timing"><label>Start (s)<input class="caption-start" type="number" min="0" step="0.1" value="'+Number(x.start).toFixed(2)+'"></label><label>End (s)<input class="caption-end" type="number" min="0" step="0.1" value="'+Number(x.end).toFixed(2)+'"></label></div></article>').join("");}
  function normalize(items){return(items||[]).map(x=>({text:String(x.text||"").trim(),start:Math.max(0,Number(x.start)||0),end:Math.max(0,Number(x.end)||0)})).filter(x=>x.text);}
  function setSegments(items,id){projectId=id||window.CWPStudio.state.currentProjectId;segments=normalize(items);save();render();}
  function appendSegments(items,id){projectId=id||projectId||window.CWPStudio.state.currentProjectId;segments.push(...normalize(items));save();render();}
  function clearSegments(id){projectId=id||window.CWPStudio.state.currentProjectId;segments=[];save();render();}
  function loadProject(p){projectId=p.id;segments=Array.isArray(p.captions)?p.captions:[];render();}
  function toSRT(){return segments.map((x,i)=>(i+1)+"\n"+stamp(x.start).replace(".",",")+" --> "+stamp(x.end).replace(".",",")+"\n"+x.text+"\n").join("\n");}
  function download(){if(!segments.length)return;const url=URL.createObjectURL(new Blob([toSRT()],{type:"text/plain;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="cwp-captions.srt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  $("#captionList").addEventListener("input",e=>{const row=e.target.closest(".caption-row");if(!row)return;const x=segments[Number(row.dataset.index)];if(!x)return;if(e.target.classList.contains("caption-text"))x.text=e.target.value;if(e.target.classList.contains("caption-start"))x.start=Math.max(0,Number(e.target.value)||0);if(e.target.classList.contains("caption-end"))x.end=Math.max(0,Number(e.target.value)||0);save();});
  $("#downloadSrtBtn").addEventListener("click",download);
  window.CWPCaptionEditor={status:"ready",setSegments,appendSegments,clearSegments,loadProject,getSegments:()=>segments,toSRT,downloadSRT:download};
})();