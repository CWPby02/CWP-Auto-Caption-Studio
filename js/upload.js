/* CWP Auto Caption Studio — upload and project creation */
(() => {
  const $ = selector => document.querySelector(selector);
  const modal=$("#uploadModal"), input=$("#videoInput"), drop=$("#dropZone");
  const state=window.CWPStudio.state;

  function open(){
    modal.classList.add("open");
    modal.setAttribute("aria-hidden","false");
    $("#modalError").textContent="";
    setTimeout(()=>$("#projectName").focus(),50);
  }
  function close(){
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden","true");
    if(state.selectedFileUrl){URL.revokeObjectURL(state.selectedFileUrl);state.selectedFileUrl=null;}
    state.selectedFile=null;
    input.value="";
    $("#selectedFile").textContent="";
    $("#projectName").value="";
    $("#createProjectBtn").disabled=true;
  }
  function handleFile(file){
    $("#modalError").textContent="";
    if(!file) return;
    if(!file.type.startsWith("video/")) {
      $("#modalError").textContent="Please choose a supported video file.";
      return;
    }
    if(state.selectedFileUrl) URL.revokeObjectURL(state.selectedFileUrl);
    state.selectedFile=file;
    state.selectedFileUrl=URL.createObjectURL(file);
    $("#selectedFile").textContent=`Selected: ${file.name} · ${(file.size/1024/1024).toFixed(1)} MB`;
    if(!$("#projectName").value) $("#projectName").value=file.name.replace(/\.[^.]+$/,"").slice(0,60);
    $("#createProjectBtn").disabled=false;
  }

  async function createProject(){
    if(!state.selectedFile){$("#modalError").textContent="Choose a video first.";return;}
    const button=$("#createProjectBtn");
    const name=$("#projectName").value.trim() || "Untitled project";
    const file=state.selectedFile;
    const project={
      id:crypto.randomUUID?crypto.randomUUID():String(Date.now()),
      name,fileName:file.name,fileSize:file.size,mimeType:file.type,
      createdAt:new Date().toISOString(),duration:null,mediaSaved:false
    };
    button.disabled=true;
    button.textContent="Saving video…";
    $("#modalError").textContent="Saving the video on this device. Please keep this tab open.";
    try {
      await window.CWPMediaStorage.save(project.id,file);
      project.mediaSaved=true;
    } catch(error) {
      console.error("IndexedDB save failed:",error);
      $("#modalError").textContent="Could not save this video on the device. Check free storage space and browser permissions, then try again. "+(error?.name==="QuotaExceededError"?"Device storage may be full.":"");
      button.textContent="Create project";
      button.disabled=false;
      return;
    }
    if(window.CWPStudio.addProject(project)){
      close();
      await window.CWPVideoEngine.openProject(project);
    } else {
      await window.CWPMediaStorage.remove(project.id).catch(()=>{});
      button.textContent="Create project";
      button.disabled=false;
    }
  }

  ["dragenter","dragover"].forEach(type=>drop.addEventListener(type,event=>{event.preventDefault();drop.classList.add("drag-over");}));
  ["dragleave","drop"].forEach(type=>drop.addEventListener(type,event=>{event.preventDefault();drop.classList.remove("drag-over");}));
  drop.addEventListener("drop",event=>handleFile(event.dataTransfer.files?.[0]));
  $("#projectName").addEventListener("input",()=>{if($("#projectName").value.trim()&&state.selectedFile)$("#createProjectBtn").disabled=false;});
  modal.addEventListener("click",event=>{if(event.target===modal)close();});
  window.CWPUpload={open,close,handleFile,createProject};
})();
