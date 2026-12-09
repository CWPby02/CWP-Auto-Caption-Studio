(() => {
  const $=selector=>document.querySelector(selector);
  const video=$("#projectVideo"), urls=new Map();
  function setCurrentVideo(id,file){const old=urls.get(id);if(old)URL.revokeObjectURL(old);urls.set(id,URL.createObjectURL(file));}
  function openProject(project){
    $("#previewTitle").textContent=project.name;
    const url=urls.get(project.id);
    if(url){video.src=url;video.hidden=false;}
    else {video.removeAttribute("src");video.load();video.hidden=true;}
    $("#previewDetails").textContent=`${project.fileName||"Video"} · ${(project.fileSize/1024/1024).toFixed(1)} MB · Created ${new Date(project.createdAt).toLocaleString()}`;
    $("#previewModal").classList.add("open");$("#previewModal").setAttribute("aria-hidden","false");
  }
  function closePreview(){video.pause();$("#previewModal").classList.remove("open");$("#previewModal").setAttribute("aria-hidden","true");}
  video.addEventListener("loadedmetadata",()=>{
    const id=window.CWPStudio.state.currentProjectId;
    const project=window.CWPStudio.state.projects.find(item=>item.id===id);
    if(project){project.duration=video.duration;window.CWPStudio.saveProjects();}
  });
  $("#previewModal").addEventListener("click",event=>{if(event.target===$("#previewModal"))closePreview();});
  window.CWPVideoEngine={setCurrentVideo,openProject,closePreview};
})();