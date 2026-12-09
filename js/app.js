/* CWP Auto Caption Studio — Phase 2 video engine foundation */
(() => {
  const STORAGE_KEY = "cwp-caption-studio-projects-v1";
  const THEME_KEY = "cwp-caption-studio-theme-v1";
  const $ = (selector, scope=document) => scope.querySelector(selector);
  const $$ = (selector, scope=document) => [...scope.querySelectorAll(selector)];
  const state = { projects: [], currentProjectId: null, selectedFile: null, selectedFileUrl: null };

  const loadProjects = () => {
    try { const data=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]"); return Array.isArray(data)?data:[]; }
    catch { return []; }
  };
  const saveProjects = () => {
    try { localStorage.setItem(STORAGE_KEY,JSON.stringify(state.projects)); return true; }
    catch(error){console.error("Could not save projects:",error);return false;}
  };
  const formatDate = value => new Intl.DateTimeFormat(undefined,{dateStyle:"medium"}).format(new Date(value));
  const escapeHTML = value => String(value).replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));

  function applyTheme(theme){
    const resolved=theme==="system"?(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):theme;
    document.documentElement.dataset.theme=resolved;
    localStorage.setItem(THEME_KEY,theme);
    const select=$("#themeSelect");
    if(select)select.value=theme;
    $("#themeToggle").textContent=resolved==="dark"?"☼":"☾";
  }
  applyTheme(localStorage.getItem(THEME_KEY)||"dark");
  $("#themeToggle").addEventListener("click",()=>applyTheme(document.documentElement.dataset.theme==="dark"?"light":"dark"));
  $("#themeSelect").addEventListener("change",event=>applyTheme(event.target.value));
  if(window.matchMedia)window.matchMedia("(prefers-color-scheme: light)").addEventListener?.("change",()=>{if(localStorage.getItem(THEME_KEY)==="system")applyTheme("system");});

  const views={dashboard:$("#dashboardView"),projects:$("#projectsView"),templates:$("#templatesView"),settings:$("#settingsView")};
  function showView(name){
    Object.entries(views).forEach(([key,view])=>view.classList.toggle("active-view",key===name));
    $$(".nav-item[data-view]").forEach(button=>button.classList.toggle("active",button.dataset.view===name));
    $("#pageName").textContent=name[0].toUpperCase()+name.slice(1);
    $("#sidebar").classList.remove("open");
    window.scrollTo({top:0,behavior:"smooth"});
  }
  $$("[data-view]").forEach(button=>button.addEventListener("click",()=>showView(button.dataset.view)));
  $$("[data-goto]").forEach(button=>button.addEventListener("click",()=>showView(button.dataset.goto)));
  $("#menuToggle").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
  document.addEventListener("click",event=>{if(window.innerWidth<=760&&$("#sidebar").classList.contains("open")&&!$("#sidebar").contains(event.target)&&!$("#menuToggle").contains(event.target))$("#sidebar").classList.remove("open");});

  function renderProjects(){
    const recent=$("#recentProjects"),all=$("#allProjects");
    const projectCard=project=>`<article class="project-card" data-project-id="${escapeHTML(project.id)}" tabindex="0" role="button" aria-label="Open ${escapeHTML(project.name)}"><div class="project-thumb">▶</div><div class="project-info"><strong>${escapeHTML(project.name)}</strong><small>${escapeHTML(project.fileName||"Video project")} · ${formatDate(project.createdAt)}</small></div></article>`;
    recent.innerHTML=state.projects.slice(0,3).map(projectCard).join("");
    const query=($("#projectSearch")?.value||"").toLowerCase();
    const filtered=state.projects.filter(project=>project.name.toLowerCase().includes(query)||(project.fileName||"").toLowerCase().includes(query));
    all.innerHTML=filtered.map(projectCard).join("");
    $("#recentEmpty").hidden=state.projects.length>0;
    $("#projectsEmpty").hidden=filtered.length>0;
    [...$$(".project-card")].forEach(card=>{
      const open=()=>window.CWPStudio.openProject(card.dataset.projectId);
      card.addEventListener("click",open);
      card.addEventListener("keydown",event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();open();}});
    });
  }
  $("#projectSearch").addEventListener("input",renderProjects);

  async function removeProject(id){
    const project=state.projects.find(item=>item.id===id);
    state.projects=state.projects.filter(item=>item.id!==id);
    if(!saveProjects()){alert("Could not update the project list.");return;}
    try{await window.CWPVideoEngine.deleteVideo(id);}catch(error){console.error("Could not delete local video:",error);}
    renderProjects();
  }
  $("#clearProjectsBtn").addEventListener("click",async()=>{
    if(!state.projects.length)return alert("There are no saved projects to clear.");
    if(!confirm("Delete all saved project details and video files from this browser? This cannot be undone."))return;
    const ids=state.projects.map(item=>item.id);
    state.projects=[];
    if(!saveProjects())return alert("Could not clear the project list.");
    for(const id of ids){try{await window.CWPVideoEngine.deleteVideo(id);}catch(error){console.warn(error);}}
    renderProjects();
  });

  window.CWPStudio={
    state,$,showView,renderProjects,saveProjects,
    addProject(project){state.projects.unshift(project);if(!saveProjects()){state.projects.shift();alert("Could not save project details in this browser.");return false;}renderProjects();showView("projects");return true;},
    openProject(id){const project=state.projects.find(item=>item.id===id);if(!project)return;state.currentProjectId=id;window.CWPVideoEngine.openProject(project);},
    deleteProject(id){return removeProject(id);}
  };
  state.projects=loadProjects();
  renderProjects();

  $("#newProjectBtn").addEventListener("click",()=>window.CWPUpload.open());
  $("#projectsNewBtn").addEventListener("click",()=>window.CWPUpload.open());
  $("#emptyCreateBtn").addEventListener("click",()=>window.CWPUpload.open());
  $("#quickUpload").addEventListener("click",()=>window.CWPUpload.open());
  $("#heroUploadBtn").addEventListener("click",()=>window.CWPUpload.open());
  $("#donePreview").addEventListener("click",()=>window.CWPVideoEngine.closePreview());
  $("#closePreview").addEventListener("click",()=>window.CWPVideoEngine.closePreview());
  $("#deleteCurrentProject").addEventListener("click",async()=>{
    const id=state.currentProjectId;
    if(id&&confirm("Delete this project and its saved video from this device?")){
      window.CWPVideoEngine.closePreview();
      await window.CWPStudio.deleteProject(id);
    }
  });
  $("#closeModal").addEventListener("click",()=>window.CWPUpload.close());
  $("#cancelUpload").addEventListener("click",()=>window.CWPUpload.close());
  $("#chooseFileBtn").addEventListener("click",()=>$("#videoInput").click());
  $("#videoInput").addEventListener("change",event=>window.CWPUpload.handleFile(event.target.files?.[0]));
  $("#createProjectBtn").addEventListener("click",()=>window.CWPUpload.createProject());
})();
