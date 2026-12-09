/* CWP Auto Caption Studio — local video playback engine */
(() => {
  const $=selector=>document.querySelector(selector);
  const video=$("#projectVideo");
  const urls=new Map();

  function attachVideo(id,blob){
    const old=urls.get(id);
    if(old) URL.revokeObjectURL(old);
    const url=URL.createObjectURL(blob);
    urls.set(id,url);
    video.src=url;
    video.hidden=false;
    video.load();
  }

  async function openProject(project){
    $("#previewTitle").textContent=project.name;
    $("#previewDetails").textContent=`${project.fileName||"Video"} · ${((project.fileSize||0)/1024/1024).toFixed(1)} MB · Created ${new Date(project.createdAt).toLocaleString()}`;
    $("#previewStatus").textContent="Loading video from this device…";
    $("#previewStatus").hidden=false;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.hidden=true;
    try {
      const saved=await window.CWPMediaStorage.get(project.id);
      if(saved?.blob){
        attachVideo(project.id,saved.blob);
        $("#previewStatus").hidden=true;
      } else {
        $("#previewStatus").textContent="Video file is not available in local storage. Please create the project again and re-select the original video.";
      }
    } catch(error) {
      console.error("Could not restore video:",error);
      $("#previewStatus").textContent="Could not open the saved video. Browser storage may be unavailable.";
    }
    $("#previewModal").classList.add("open");
    $("#previewModal").setAttribute("aria-hidden","false");
  }

  async function deleteVideo(id){
    const url=urls.get(id);
    if(url){URL.revokeObjectURL(url);urls.delete(id);}
    if(window.CWPMediaStorage) await window.CWPMediaStorage.remove(id);
  }
  function closePreview(){
    video.pause();
    $("#previewModal").classList.remove("open");
    $("#previewModal").setAttribute("aria-hidden","true");
  }

  video.addEventListener("loadedmetadata",()=>{
    const id=window.CWPStudio.state.currentProjectId;
    const project=window.CWPStudio.state.projects.find(item=>item.id===id);
    if(project && Number.isFinite(video.duration)){
      project.duration=video.duration;
      window.CWPStudio.saveProjects();
    }
  });
  video.addEventListener("error",()=>{
    if(!video.hidden) $("#previewStatus").textContent="This video format could not be played by your browser.";
    $("#previewStatus").hidden=false;
  });
  $("#previewModal").addEventListener("click",event=>{if(event.target===$("#previewModal"))closePreview();});
  window.CWPVideoEngine={openProject,closePreview,deleteVideo};
})();
