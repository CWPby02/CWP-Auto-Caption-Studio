/* CWP Auto Caption Studio — video playback and control engine */
(() => {
  const $=selector=>document.querySelector(selector);
  const video=$("#projectVideo");
  const urls=new Map();
  const seek=$("#videoSeek");
  const playButton=$("#playPauseBtn");
  const muteButton=$("#muteBtn");
  const volume=$("#volumeControl");
  const speed=$("#playbackSpeed");
  const currentTime=$("#currentTime");
  const totalTime=$("#totalTime");
  const status=$("#previewStatus");
  const details=$("#previewDetails");

  const timeLabel=value=>{
    if(!Number.isFinite(value)||value<0)return "00:00";
    const minutes=Math.floor(value/60);
    const seconds=Math.floor(value%60);
    const hours=Math.floor(minutes/60);
    return hours?String(hours).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0")+":"+String(seconds).padStart(2,"0"):String(minutes).padStart(2,"0")+":"+String(seconds).padStart(2,"0");
  };
  function syncPlayButton(){
    const playing=!video.paused&&!video.ended;
    playButton.textContent=playing?"Ⅱ":"▶";
    playButton.setAttribute("aria-label",playing?"Pause video":"Play video");
  }
  function syncMuteButton(){
    muteButton.textContent=video.muted||video.volume===0?"×":"◖))";
    muteButton.setAttribute("aria-label",video.muted||video.volume===0?"Unmute video":"Mute video");
  }
  function updateProgress(){
    currentTime.textContent=timeLabel(video.currentTime);
    if(Number.isFinite(video.duration)&&video.duration>0){
      seek.value=String(Math.round(video.currentTime/video.duration*1000));
      totalTime.textContent=timeLabel(video.duration);
    }
  }
  function attachVideo(id,blob){
    const old=urls.get(id);
    if(old)URL.revokeObjectURL(old);
    const url=URL.createObjectURL(blob);
    urls.set(id,url);
    video.src=url;
    video.hidden=false;
    video.load();
  }
  async function openProject(project){
    window.CWPStudio.state.currentProjectId=project.id;
    window.CWPCaptionEditor?.loadProject(project);
    $("#previewTitle").textContent=project.name;
    details.textContent=`${project.fileName||"Video"} · ${((project.fileSize||0)/1024/1024).toFixed(1)} MB · Created ${new Date(project.createdAt).toLocaleString()}`;
    status.textContent="Loading video from this device…";
    status.hidden=false;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.hidden=true;
    seek.value="0";currentTime.textContent="00:00";totalTime.textContent="00:00";
    try{
      const saved=await window.CWPMediaStorage.get(project.id);
      if(saved?.blob){attachVideo(project.id,saved.blob);}
      else status.textContent="Video file is not available in local storage. Please create the project again and re-select the original video.";
    }catch(error){
      console.error("Could not restore video:",error);
      status.textContent="Could not open the saved video. Browser storage may be unavailable.";
    }
    $("#previewModal").classList.add("open");
    $("#previewModal").setAttribute("aria-hidden","false");
  }
  async function deleteVideo(id){
    const url=urls.get(id);
    if(url){URL.revokeObjectURL(url);urls.delete(id);}
    if(window.CWPMediaStorage)await window.CWPMediaStorage.remove(id);
  }
  function closePreview(){
    video.pause();
    $("#previewModal").classList.remove("open");
    $("#previewModal").setAttribute("aria-hidden","true");
  }

  playButton.addEventListener("click",()=>{if(video.paused)video.play().catch(error=>console.warn("Playback could not start:",error));else video.pause();});
  video.addEventListener("play",syncPlayButton);
  video.addEventListener("pause",syncPlayButton);
  video.addEventListener("ended",syncPlayButton);
  video.addEventListener("timeupdate",updateProgress);
  video.addEventListener("loadedmetadata",()=>{
    updateProgress();
    const id=window.CWPStudio.state.currentProjectId;
    const project=window.CWPStudio.state.projects.find(item=>item.id===id);
    if(project&&Number.isFinite(video.duration)){
      project.duration=video.duration;
      project.width=video.videoWidth||null;
      project.height=video.videoHeight||null;
      window.CWPStudio.saveProjects();
    }
    const dimensions=video.videoWidth&&video.videoHeight?`${video.videoWidth} × ${video.videoHeight}`:"Resolution unavailable";
    details.textContent+=` · ${timeLabel(video.duration)} · ${dimensions}`;
    status.hidden=true;
  });
  seek.addEventListener("input",()=>{
    if(Number.isFinite(video.duration)&&video.duration>0){
      video.currentTime=(Number(seek.value)/1000)*video.duration;
      updateProgress();
    }
  });
  muteButton.addEventListener("click",()=>{video.muted=!video.muted;syncMuteButton();});
  volume.addEventListener("input",()=>{
    video.volume=Number(volume.value);
    video.muted=video.volume===0;
    syncMuteButton();
  });
  speed.addEventListener("change",()=>{video.playbackRate=Number(speed.value)||1;});
  $("#fullscreenBtn").addEventListener("click",async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(video.requestFullscreen)await video.requestFullscreen();
      else if(video.webkitEnterFullscreen)video.webkitEnterFullscreen();
    }catch(error){console.warn("Fullscreen is not available:",error);}
  });
  video.addEventListener("volumechange",syncMuteButton);
  video.addEventListener("error",()=>{
    if(!video.hidden)status.textContent="This video format or codec could not be played by your browser. Try an MP4 video encoded with H.264.";
    status.hidden=false;
  });
  $("#previewModal").addEventListener("click",event=>{if(event.target===$("#previewModal"))closePreview();});
  window.CWPVideoEngine={openProject,closePreview,deleteVideo};
})();