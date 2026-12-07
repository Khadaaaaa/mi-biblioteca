/* Mi Biblioteca — interfaz inicial */
const SUPABASE_URL = "https://cdcurffsiiwtxswbqbrp.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_8Owwrp6WocaP2Y2m3qGolg_eud1xHF4";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const app = document.getElementById("app");
const modal = document.getElementById("modal");
const modalContent = document.getElementById("modal-content");
const toastEl = document.getElementById("toast");
const colors = ["#FADADD","#F8CFE0","#F7D6E8","#EADCF8","#DCCFF5","#D7DDFB","#D6E8FF","#CDEBF7","#C9F0EA","#D5F2D5","#E5F2C9","#F8F0C9","#FFE4C7","#FFD9B8","#F6D5C8","#E8DCCB","#DCE3E8","#E6D9F2"];
function pastelColor(hex){const n=hex.replace("#","");const rgb=[0,2,4].map(i=>parseInt(n.slice(i,i+2),16));return "#"+rgb.map(v=>Math.round(v+(255-v)*0.62).toString(16).padStart(2,"0")).join("").toUpperCase()}
const savedSortMode = localStorage.getItem("miBibliotecaSortMode");
const validFolderSortModes=["az-numeric","za","newest","oldest"];
let folderSortMode=localStorage.getItem("miBibliotecaFolderSortMode")||"az-numeric";
let academicYearGroups=[],academicSemesterGroups=[],subjectSemesterAssignments=[],libraryPreferences={},preferenceSaveQueue=Promise.resolve();
const savedSidebarState = localStorage.getItem("miBibliotecaSidebarCollapsed_v2");
const validSortModes = ["newest","oldest","az-numeric","za"];
const legacyStatusFilter = savedSortMode === "filter-pending" ? "Pendiente" : savedSortMode === "filter-studying" ? "En estudio" : savedSortMode === "filter-studied" ? "Estudiado" : "";
let currentUser = null, subjects = [], summaries = [], academicRecords = [], activeSubject = null, viewMode = "grid", searchTerm = "", sortMode = validSortModes.includes(savedSortMode) ? savedSortMode : "az-numeric", statusFilter = legacyStatusFilter, tagFilter = "", fileTypeFilter = "", showTrash = false, currentSection = "library", sidebarCollapsed = savedSidebarState === null ? true : savedSidebarState === "true";
let toastTimer;

function naturalNameSort(a,b){return String(a.name||"").localeCompare(String(b.name||""),"es",{numeric:true,sensitivity:"base"})}
function sortFolders(items){return [...items].sort((a,b)=>folderSortMode==="za"?naturalNameSort(b,a):folderSortMode==="newest"?new Date(b.created_at||0)-new Date(a.created_at||0):folderSortMode==="oldest"?new Date(a.created_at||0)-new Date(b.created_at||0):naturalNameSort(a,b))}
function persistLibraryPreferences(){if(!currentUser)return Promise.resolve();const userId=currentUser.id,snapshot={...libraryPreferences};preferenceSaveQueue=preferenceSaveQueue.then(()=>db.from("user_library_preferences").upsert({user_id:userId,preferences:snapshot,updated_at:new Date().toISOString()},{onConflict:"user_id"})).then(({error})=>{if(error){console.error(error);toast("No se pudieron guardar tus preferencias.")}}).catch(console.error);return preferenceSaveQueue}
function subjectCardMarkup(s){return '<article class="subject-card" data-subject="'+s.id+'" style="--subject-color:'+esc(s.color||colors[0])+'"><div class="subject-cover">'+(s.image_path?'<img src="'+esc(s._imageUrl||"")+'" alt="">':'<span class="subject-symbol">'+esc(s.icon||"✳")+'</span>')+'</div><div class="subject-info"><div class="subject-title-row"><h3>'+esc(s.name)+'</h3><button type="button" class="icon-btn subject-card-menu" data-subject-menu="'+s.id+'" aria-label="Acciones de '+esc(s.name)+'" title="Acciones">···</button></div><p>'+summaries.filter(x=>x.subject_id===s.id&&!x.deleted_at).length+' resúmenes · '+subjects.filter(x=>!x.deleted_at&&x.parent_id===s.id).length+' carpetas</p></div></article>'}
function bindSubjectCards(box){if(!box)return;box.querySelectorAll("[data-subject]").forEach(el=>el.onclick=e=>{if(e.target.closest("[data-subject-menu]"))return;activeSubject=subjects.find(s=>s.id===el.dataset.subject);renderShell()});box.querySelectorAll("[data-subject-menu]").forEach(el=>el.onclick=e=>{e.stopPropagation();subjectMenu(el.dataset.subjectMenu)})}
function academicColorControl(color){return '<div class="field"><label>Color</label><div class="color-row">'+colors.map(c=>'<button type="button" class="color-choice '+(c===color?"selected":"")+'" data-academic-color="'+c+'" style="background:'+c+'"></button>').join("")+'<label class="color-picker-trigger">🎨<input type="color" data-academic-custom value="'+color+'"></label></div></div>'}
function bindAcademicColor(form,initial){let color=initial;form.querySelectorAll("[data-academic-color]").forEach(b=>b.onclick=()=>{color=b.dataset.academicColor;form.querySelectorAll("[data-academic-color]").forEach(x=>x.classList.toggle("selected",x===b))});const p=form.querySelector("[data-academic-custom]");if(p)p.oninput=()=>{color=p.value.toUpperCase();form.querySelectorAll("[data-academic-color]").forEach(x=>x.classList.remove("selected"))};return()=>color}
function academicYearDialog(y){const edit=!!y,c=y?.color||"#DCCFF5";showModal('<div class="modal-box"><h2>'+(edit?"Editar año":"Agregar año")+'</h2><form id="year-form"><div class="field"><label>Nombre del año</label><input name="name" maxlength="80" required value="'+esc(y?.name||"")+'"></div>'+academicColorControl(c)+'<div class="modal-actions">'+(edit?'<button type="button" class="btn danger academic-delete-inline" id="year-delete">Eliminar</button>':"")+'<button type="button" class="btn ghost" id="year-cancel">Cancelar</button><button class="btn">Guardar</button></div></form></div>');const f=document.getElementById("year-form"),get=bindAcademicColor(f,c);document.getElementById("year-cancel").onclick=closeModal;const d=document.getElementById("year-delete");if(d)d.onclick=()=>deleteAcademicYear(y.id);f.onsubmit=async e=>{e.preventDefault();const payload={user_id:currentUser.id,name:f.elements.name.value.trim(),color:get(),updated_at:new Date().toISOString()};if(!payload.name)return;const r=edit?await db.from("academic_year_groups").update(payload).eq("id",y.id):await db.from("academic_year_groups").insert(payload);if(r.error)return toast(r.error.message);closeModal();await refresh()}}
function academicSemesterDialog(yearId,m){const edit=!!m,c=m?.color||"#DCCFF5";showModal('<div class="modal-box"><h2>'+(edit?"Editar semestre":"Agregar semestre")+'</h2><form id="semester-form"><div class="field"><label>Nombre del semestre</label><input name="name" maxlength="80" required value="'+esc(m?.name||"")+'"></div>'+academicColorControl(c)+'<div class="modal-actions">'+(edit?'<button type="button" class="btn danger academic-delete-inline" id="semester-delete">Eliminar</button>':"")+'<button type="button" class="btn ghost" id="semester-cancel">Cancelar</button><button class="btn">Guardar</button></div></form></div>');const f=document.getElementById("semester-form"),get=bindAcademicColor(f,c);document.getElementById("semester-cancel").onclick=closeModal;const d=document.getElementById("semester-delete");if(d)d.onclick=()=>deleteAcademicSemester(m.id);f.onsubmit=async e=>{e.preventDefault();const payload={user_id:currentUser.id,year_group_id:yearId,name:f.elements.name.value.trim(),color:get(),updated_at:new Date().toISOString()};if(!payload.name)return;const r=edit?await db.from("academic_semester_groups").update(payload).eq("id",m.id):await db.from("academic_semester_groups").insert(payload);if(r.error)return toast(r.error.message);closeModal();await refresh()}}
async function deleteAcademicYear(id){if(!confirm("Se eliminará este año y sus semestres. Las materias quedarán sin asignar."))return;const {error}=await db.from("academic_year_groups").delete().eq("id",id);if(error)return toast(error.message);await refresh()}
async function deleteAcademicSemester(id){if(!confirm("Se eliminará este semestre. Las materias quedarán sin asignar."))return;const {error}=await db.from("academic_semester_groups").delete().eq("id",id);if(error)return toast(error.message);await refresh()}
function getSubjectDepth(id){let d=0,s=subjects.find(x=>x.id===id);while(s?.parent_id){d++;s=subjects.find(x=>x.id===s.parent_id)}return d}
function subjectPathName(id){const names=[];let s=subjects.find(x=>x.id===id),guard=0;while(s&&guard++<6){names.unshift(s.name);s=s.parent_id?subjects.find(x=>x.id===s.parent_id):null}return names.join(" / ")}
function toast(message){toastEl.textContent=message;toastEl.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>toastEl.classList.remove("show"),2800)}
function esc(value=""){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function dateLabel(value){return new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"short",year:"numeric"}).format(new Date(value))}
function initials(email=""){return email.slice(0,1).toUpperCase()||"U"}
function showModal(html){modalContent.innerHTML=html;modal.showModal()}
function closeModal(){modal.close();modalContent.innerHTML=""}
modal.addEventListener("click",e=>{if(e.target===modal)closeModal()});
document.addEventListener("pointerdown",e=>{if(e.target.closest("[data-academic-menu-toggle],.academic-actions-menu"))return;document.querySelectorAll(".academic-actions-menu").forEach(menu=>menu.hidden=true);const folderMenu=document.querySelector(".folder-sort-menu[open]");if(folderMenu&&!folderMenu.contains(e.target))folderMenu.removeAttribute("open")});

function medicalIllustration(){return `<svg class="medical-art" viewBox="0 0 420 270" fill="none" aria-hidden="true"><path d="M40 220C85 180 90 80 170 65C250 50 260 155 330 130C365 117 380 80 395 55" stroke="#c9b9e8" stroke-width="2" stroke-dasharray="5 8"/><rect x="125" y="28" width="168" height="210" rx="24" fill="#eee8f8"/><rect x="145" y="49" width="128" height="168" rx="16" fill="#fff" stroke="#ded4ef" stroke-width="2"/><path d="M184 49V37C184 30 190 24 197 24H221C228 24 234 30 234 37V49" stroke="#b5a3d8" stroke-width="5"/><path d="M209 88V174M166 131H252" stroke="#b6a5dc" stroke-width="13" stroke-linecap="round"/><circle cx="90" cy="90" r="27" fill="#e4eff8"/><path d="M90 77V103M77 90H103" stroke="#8aabc4" stroke-width="5" stroke-linecap="round"/><circle cx="335" cy="195" r="32" fill="#e3f1e9"/><path d="M335 178V212M318 195H352" stroke="#85b69b" stroke-width="5" stroke-linecap="round"/><path d="M60 194C72 181 87 181 99 194M318 53C330 40 345 40 357 53" stroke="#d9c9ee" stroke-width="5" stroke-linecap="round"/></svg>`}
function renderLogin(){app.innerHTML=`<main class="login-wrap"><section class="login-art"><span class="eyebrow">Un espacio para aprender</span><h1>Mi Biblioteca<span style="color:var(--accent)">.</span></h1><p>Todos tus resúmenes, materias y apuntes interactivos en un solo lugar. Un espacio tranquilo para organizar lo que estás aprendiendo.</p>${medicalIllustration()}</section><section class="login-card"><span class="eyebrow">Bienvenida</span><h2>Ingresá a tu espacio</h2><p class="muted">Usá tu correo y contraseña para continuar.</p><form id="login-form"><div class="field"><label for="email">Correo electrónico</label><input id="email" name="email" type="email" autocomplete="username" placeholder="tu@correo.com" required></div><div class="field"><label for="password">Contraseña</label><div class="password-field-wrap"><input id="password" name="password" type="password" autocomplete="current-password" placeholder="Tu contraseña" required><button class="password-toggle" id="toggle-password" type="button" aria-label="Mostrar contraseña" title="Mostrar contraseña"><svg class="visibility-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div></div><button class="btn full" type="submit">Ingresar a mi biblioteca</button><p id="login-error" class="muted" role="alert"></p></form></section></main>`;
const passwordInput=document.getElementById("password"),passwordToggle=document.getElementById("toggle-password");passwordToggle.onclick=()=>{const visible=passwordInput.type==="password";passwordInput.type=visible?"text":"password";passwordToggle.setAttribute("aria-label",visible?"Ocultar contraseña":"Mostrar contraseña");passwordToggle.title=visible?"Ocultar contraseña":"Mostrar contraseña";passwordToggle.innerHTML=visible?"<svg class=\"visibility-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8\"/><path d=\"M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.3 0 2.5-.3 3.6-.8\"/></svg>":"<svg class=\"visibility-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg>"};
document.getElementById("login-form").addEventListener("submit",async e=>{e.preventDefault();const form=e.currentTarget,button=form.querySelector("button"),error=document.getElementById("login-error");button.disabled=true;button.textContent="Ingresando…";error.textContent="";try{const {data,error:err}=await db.auth.signInWithPassword({email:form.elements.email.value.trim(),password:form.elements.password.value});if(err)throw err;currentUser=data.user;if(!currentUser)throw new Error("Supabase inició sesión, pero no devolvió los datos del usuario.");enterLibrary(currentUser)}catch(err){console.error("Error al ingresar:",err);error.textContent=err.message==="Invalid login credentials"?"El correo o la contraseña no son correctos.":err.message;button.disabled=false;button.textContent="Ingresar a mi biblioteca"}})}

const homeGreetings=[
  ["¡Qué bueno verte de nuevo!","Tu espacio de estudio está listo para seguir creciendo."],
  ["¡Vamos con un poquito más!","Tus materias y resúmenes te esperan."],
  ["Un paso más en tu camino","Todo tu material de estudio, ordenado y a mano."],
  ["¡Bienvenida a tu biblioteca!","Elegí una materia o seguí con lo último que estuviste estudiando."],
  ["¡A seguir aprendiendo!","Cada resumen cuenta. Todo está acá, listo para vos."]
];
let currentHomeGreeting=homeGreetings[Math.floor(Math.random()*homeGreetings.length)];
function chooseHomeGreeting(){currentHomeGreeting=homeGreetings[Math.floor(Math.random()*homeGreetings.length)]}
function renderShell(){
  const email=currentUser.email||"";
  const homeView=!activeSubject&&!showTrash&&currentSection==="library";
  const homeSection=(id,title,subtitle,content)=>`<details class="home-collapsible-section" data-home-section="${id}"><summary class="home-collapsible-heading"><span><strong>${title}</strong>${subtitle?`<small>${subtitle}</small>`:""}</span><span class="home-section-chevron" aria-hidden="true"></span></summary>${content}</details>`;
  const pageContent=currentSection==="notes" ? `<section class="notes-page"><div class="section-head"><div><span class="eyebrow">Seguimiento académico</span><h1>Calificaciones</h1><p class="muted">Materias, calificaciones y estados de cada año.</p></div><button class="btn" id="new-academic-record">Agregar materia</button></div><div id="academic-record-list"></div></section>` : homeView
    ? `<section class="welcome"><div><span class="eyebrow">Tu espacio de estudio</span><h1>${currentHomeGreeting[0]}</h1><p>${currentHomeGreeting[1]}</p></div></section>
      <section class="academic-years-section"><div class="section-head subjects-section-head"><div><h2><strong>Mis Materias</strong></h2><p class="muted">Organizadas por año y semestre</p></div><span class="subject-actions"><button class="btn" id="upload-file">Subir Archivo</button><details class="folder-sort-menu"><summary class="academic-more-button" aria-label="Opciones de Mis materias">⋮</summary><div class="folder-sort-popover"><button type="button" class="btn ghost" id="new-academic-year">Agregar año</button><label>Ordenar carpetas<select class="toolbar-select" id="folder-sort-mode"><option value="az-numeric">Nombre A-Z</option><option value="za">Nombre Z-A</option><option value="newest">Más recientes</option><option value="oldest">Más antiguos</option></select></label></div></details></span></div><div id="academic-year-list"></div></section>
      ${homeSection("favorites","⭐ Favoritos","Tus resúmenes importantes",`<div id="favorites-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div>`)}${homeSection("continue","Continuar estudiando",`<span class="muted" id="continue-time"></span>`,`<div id="continue-study-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div>`)}${homeSection("recent","🕘 Últimos abiertos","Para continuar donde quedaste",`<div id="recent-open-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div>`)}${homeSection("added","Agregados recientemente","Lo último que subiste",`<div id="summary-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div>`)}`
    : showTrash ? `<section class="folder-page"><div class="folder-back-row"><button class="btn ghost" id="back-home">← Volver al inicio</button></div><div class="folder-page-head"><div class="folder-heading"><span class="eyebrow">Elementos eliminados</span><h1>Papelera</h1><p>Los resúmenes permanecen acá hasta que los restaures o los elimines definitivamente.</p></div><button class="btn danger" id="empty-trash">Vaciar papelera</button></div><div id="trash-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section>`
    : `<section class="folder-page"><div class="folder-back-row"><button class="btn ghost" id="back-home">${activeSubject.parent_id?"← Volver a carpeta superior":"← Volver al inicio"}</button></div><div class="folder-page-head"><div class="folder-heading"><span class="eyebrow">${activeSubject.parent_id?"Subcarpeta":"Materia"}</span><h1>${esc(activeSubject.name)}</h1><p>${esc(activeSubject.description||"Tus resúmenes de esta materia.")}</p><span class="muted">${summaries.filter(s=>s.subject_id===activeSubject.id).length} resúmenes</span></div><button class="btn" id="upload-folder-file">Subir Archivo</button></div><div class="section-head"><h2>Subcarpetas</h2><button class="btn secondary" id="new-subfolder">Agregar</button></div><div id="subfolder-list" class="subject-grid"></div><div class="section-head folder-summaries-head"><h2>Archivos de esta carpeta</h2>${!activeSubject.parent_id?'<button class="btn secondary" id="toggle-folder-summaries" type="button" aria-expanded="true"><svg class="visibility-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8"/><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.3 0 2.5-.3 3.6-.8"/></svg> Ocultar</button>':""}</div><div id="summary-list" class="summary-grid ${viewMode==="list"?"list-view":""}"></div></section>`;
  app.innerHTML=`<div class="app-layout ${sidebarCollapsed?"sidebar-collapsed":""}"><aside class="side-nav"><div class="brand sidebar-brand"><span>Menú</span></div><button class="sidebar-toggle" id="sidebar-toggle" type="button" aria-label="${sidebarCollapsed?"Expandir menú":"Contraer menú"}" title="${sidebarCollapsed?"Expandir menú":"Contraer menú"}">${sidebarCollapsed?"»":"«"}</button><nav><button class="nav-item ${currentSection==="library"?"active":""}" id="nav-library">▤ <span>Inicio</span></button><button class="nav-item ${currentSection==="notes"?"active":""}" id="nav-notes">▦ <span>Calificaciones</span></button></nav><div class="side-nav-bottom"><span class="avatar">${initials(email)}</span><span class="user-email muted">${esc(email)}</span><button class="btn ghost" id="logout">Salir</button></div></aside><main class="app-shell"><header class="topbar"><div class="brand page-brand" id="home-brand" role="button" tabindex="0" aria-label="Volver al inicio" title="Volver al inicio"><span class="brand-mark">✳</span>Mi Biblioteca</div><div class="top-actions"><span class="user-email muted">${esc(email)}</span><span class="avatar">${initials(email)}</span><button class="btn ghost" id="logout-mobile">Salir</button></div></header>${currentSection==="library"?`<div class="toolbar library-tools"><div class="library-search-row"><div class="search-wrap"><span class="search-icon">⌕</span><input class="search-input" id="global-search" placeholder="Buscar materias, resúmenes o etiquetas…" value="${esc(searchTerm)}"></div><details class="library-filter-menu"><summary>Filtros</summary><div class="library-filter-popover"><label>Ordenar por<select class="toolbar-select" id="sort-mode"><option value="newest" ${sortMode==="newest"?"selected":""}>Más recientes</option><option value="oldest" ${sortMode==="oldest"?"selected":""}>Más antiguos</option><option value="az-numeric" ${sortMode==="az-numeric"?"selected":""}>Nombre A-Z</option><option value="za" ${sortMode==="za"?"selected":""}>Nombre Z-A</option></select></label><label>Estado<select class="toolbar-select" id="status-filter"><option value="" ${!statusFilter?"selected":""}>Todos los estados</option><option value="Pendiente" ${statusFilter==="Pendiente"?"selected":""}>Pendiente</option><option value="En estudio" ${statusFilter==="En estudio"?"selected":""}>En estudio</option><option value="Estudiado" ${statusFilter==="Estudiado"?"selected":""}>Estudiado</option></select></label><label>Tipo de archivo<select class="toolbar-select" id="file-type-filter"><option value="" ${!fileTypeFilter?"selected":""}>Todos los tipos</option><option value="html" ${fileTypeFilter==="html"?"selected":""}>HTML</option><option value="pdf" ${fileTypeFilter==="pdf"?"selected":""}>PDF</option><option value="docx" ${fileTypeFilter==="docx"?"selected":""}>Word</option></select></label><label>Etiqueta<select class="toolbar-select" id="tag-filter"><option value="">Todas las etiquetas</option>${[...new Set(summaries.flatMap(s=>s.tags||[]))].sort().map(t=>`<option value="${esc(t)}" ${tagFilter===t?"selected":""}>${esc(t)}</option>`).join("")}</select></label></div></details><button class="btn secondary library-trash-button" id="trash-toggle">♲ Papelera${summaries.some(s=>s.deleted_at)?" ("+summaries.filter(s=>s.deleted_at).length+")":""}</button></div></div>`:""}${pageContent}</main></div>`;
  const welcomeSection=app.querySelector(".welcome"),libraryToolbar=app.querySelector(".library-tools");
  if(welcomeSection&&libraryToolbar)welcomeSection.insertAdjacentElement("afterend",libraryToolbar);
  const sidebarToggle=document.getElementById("sidebar-toggle");if(sidebarToggle)sidebarToggle.onclick=()=>{sidebarCollapsed=!sidebarCollapsed;localStorage.setItem("miBibliotecaSidebarCollapsed_v2",String(sidebarCollapsed));renderShell()};
  const logout=async()=>{await db.auth.signOut()};document.getElementById("logout").onclick=logout;const logoutMobile=document.getElementById("logout-mobile");if(logoutMobile)logoutMobile.onclick=logout;
  document.getElementById("nav-library").onclick=()=>{currentSection="library";showTrash=false;activeSubject=null;renderShell()};const homeBrand=document.getElementById("home-brand");if(homeBrand){const goHome=()=>{currentSection="library";showTrash=false;activeSubject=null;chooseHomeGreeting();renderShell()};homeBrand.onclick=goHome;homeBrand.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();goHome()}}}document.getElementById("nav-notes").onclick=()=>{currentSection="notes";showTrash=false;activeSubject=null;renderShell()};
  const newRecord=document.getElementById("new-academic-record");if(newRecord)newRecord.onclick=()=>academicRecordDialog();
  const sortSelect=document.getElementById("sort-mode");if(sortSelect)sortSelect.onchange=e=>{sortMode=e.target.value;localStorage.setItem("miBibliotecaSortMode",sortMode);libraryPreferences.fileSortMode=sortMode;void persistLibraryPreferences();renderContent()};const statusSelect=document.getElementById("status-filter");if(statusSelect)statusSelect.onchange=e=>{statusFilter=e.target.value;renderContent()};
const tagSelect=document.getElementById("tag-filter");if(tagSelect)tagSelect.onchange=e=>{tagFilter=e.target.value;renderContent()};const fileTypeSelect=document.getElementById("file-type-filter");if(fileTypeSelect)fileTypeSelect.onchange=e=>{fileTypeFilter=e.target.value;renderContent()};
  const globalSearch=document.getElementById("global-search");if(globalSearch)globalSearch.addEventListener("input",e=>{searchTerm=e.target.value;renderContent()});
  const trashToggle=document.getElementById("trash-toggle");if(trashToggle)trashToggle.onclick=()=>{showTrash=!showTrash;activeSubject=null;renderShell()};
  const emptyTrash=document.getElementById("empty-trash");if(emptyTrash)emptyTrash.onclick=emptyTrashPermanently;
  if(currentSection==="notes"){}
  else if(showTrash){document.getElementById("back-home").onclick=()=>{showTrash=false;chooseHomeGreeting();renderShell()};}
  else if(homeView){
    const uploadHome=document.getElementById("upload-file");if(uploadHome)uploadHome.onclick=uploadButton;
    const addYear=document.getElementById("new-academic-year");if(addYear)addYear.onclick=()=>academicYearDialog();
    const folderSort=document.getElementById("folder-sort-mode");if(folderSort){folderSort.value=folderSortMode;folderSort.onchange=e=>{folderSortMode=e.target.value;libraryPreferences.folderSortMode=folderSortMode;localStorage.setItem("miBibliotecaFolderSortMode",folderSortMode);void persistLibraryPreferences();renderContent()}}
  }else{
    document.getElementById("back-home").onclick=()=>{activeSubject=activeSubject.parent_id?subjects.find(s=>s.id===activeSubject.parent_id):null;if(!activeSubject)chooseHomeGreeting();renderShell();renderContent()};
    document.getElementById("upload-folder-file").onclick=()=>uploadButton(true);const newSubfolder=document.getElementById("new-subfolder");if(newSubfolder)newSubfolder.onclick=()=>subjectDialog(null,activeSubject.id);const toggleFolderSummaries=document.getElementById("toggle-folder-summaries");if(toggleFolderSummaries)toggleFolderSummaries.onclick=()=>{const list=document.getElementById("summary-list");const collapsed=list.classList.toggle("folder-summaries-collapsed");toggleFolderSummaries.setAttribute("aria-expanded",String(!collapsed));toggleFolderSummaries.innerHTML=collapsed?"<svg class=\"visibility-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg> Mostrar":"<svg class=\"visibility-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8\"/><path d=\"M9.9 5.2A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a16 16 0 0 1-3.1 3.8M6.2 6.2C3.5 8 2 12 2 12s3.6 7 10 7c1.3 0 2.5-.3 3.6-.8\"/></svg> Ocultar"};
  }
  renderContent();
}
function equalizeSummaryCards(){
  const grids=[...app.querySelectorAll(".summary-grid:not(.list-view)")];
  const cards=grids.flatMap(grid=>[...grid.querySelectorAll(".summary-card")]);
  if(!cards.length)return;
  cards.forEach(card=>card.style.height="auto");
  const maxHeight=Math.ceil(Math.max(...cards.map(card=>card.getBoundingClientRect().height)));
  cards.forEach(card=>card.style.height=maxHeight+"px");
}
window.addEventListener("resize",()=>requestAnimationFrame(equalizeSummaryCards));
function renderContent(){
  if(currentSection==="notes"){renderAcademicRecords();return;}
  const yearBox=document.getElementById("academic-year-list"),subfolderBox=document.getElementById("subfolder-list"),q=searchTerm.toLocaleLowerCase("es");
  if(showTrash){const box=document.getElementById("trash-list");if(box){const trashedFolders=subjects.filter(x=>x.deleted_at&&(!x.parent_id||!subjects.find(p=>p.id===x.parent_id)?.deleted_at)&&x.name.toLocaleLowerCase("es").includes(q));const trashedFolderIds=new Set(subjects.filter(x=>x.deleted_at).map(x=>x.id));const trashed=summaries.filter(x=>x.deleted_at&&!trashedFolderIds.has(x.subject_id)).filter(x=>!q||x.title.toLocaleLowerCase("es").includes(q));const folderCards=trashedFolders.map(x=>`<article class="summary-card"><div class="summary-copy"><h3>📁 ${esc(x.name)}</h3><p>Carpeta completa · Eliminada ${dateLabel(x.deleted_at)}</p></div><div class="summary-actions"><button class="btn secondary" data-restore-folder="${x.id}">Restaurar carpeta</button><button class="btn danger" data-permanent-folder="${x.id}">Eliminar definitivamente</button></div></article>`);const summaryCards=trashed.map(x=>`<article class="summary-card" style="--summary-color:${esc(x.color||colors[0])}"><div class="summary-copy"><h3>${esc(x.title)}</h3><p>${esc(subjects.find(y=>y.id===x.subject_id)?.name||"Materia")} · Eliminado ${dateLabel(x.deleted_at)}</p></div><div class="summary-actions"><button class="btn secondary" data-restore="${x.id}">Restaurar</button><button class="btn danger" data-permanent-delete="${x.id}">Eliminar definitivamente</button></div></article>`);box.innerHTML=[...folderCards,...summaryCards].join("")||'<div class="empty-state">La papelera está vacía.</div>';box.querySelectorAll("[data-restore]").forEach(b=>b.onclick=()=>restoreSummary(b.dataset.restore));box.querySelectorAll("[data-permanent-delete]").forEach(b=>b.onclick=()=>permanentlyDeleteSummary(b.dataset.permanentDelete));box.querySelectorAll("[data-restore-folder]").forEach(b=>b.onclick=()=>restoreSubjectTree(b.dataset.restoreFolder));box.querySelectorAll("[data-permanent-folder]").forEach(b=>b.onclick=()=>permanentlyDeleteSubjectTree(b.dataset.permanentFolder))}return;}
  if(yearBox){
    const roots=sortFolders(subjects.filter(s=>!s.deleted_at&&!s.parent_id));
    const assignedId=id=>subjectSemesterAssignments.find(x=>x.subject_id===id)?.semester_group_id||null;
    const renderSubjects=semesterId=>{const list=roots.filter(s=>assignedId(s.id)===semesterId&&(!q||s.name.toLocaleLowerCase("es").includes(q)));return list.length?list.map(subjectCardMarkup).join(""):'<div class="empty-state">Todavía no hay materias en este semestre.</div>'};
    const years=academicYearGroups.filter(y=>!q||y.name.toLocaleLowerCase("es").includes(q)||academicSemesterGroups.some(m=>m.year_group_id===y.id&&m.name.toLocaleLowerCase("es").includes(q))||roots.some(s=>assignedId(s.id)&&academicSemesterGroups.some(m=>m.id===assignedId(s.id)&&m.year_group_id===y.id)&&s.name.toLocaleLowerCase("es").includes(q)));
    const yearMarkup=years.map(year=>{const semesters=academicSemesterGroups.filter(m=>m.year_group_id===year.id);return `<details class="academic-year-block" data-academic-group="year" data-academic-id="${esc(year.id)}" style="--academic-group-color:${esc(year.color||"#DCCFF5")}"><summary class="academic-year-summary"><span class="academic-year-title">${esc(year.name)}</span><span class="academic-year-count">${semesters.length} semestres</span><span class="academic-actions-wrap"><button type="button" class="academic-more-button" data-academic-menu-toggle aria-label="Acciones del año">⋮</button><span class="academic-actions-menu" hidden><button class="btn secondary" type="button" data-add-semester="${year.id}">Agregar semestre</button><button class="btn ghost" type="button" data-edit-year="${year.id}">Editar año</button></span></span></summary><div class="academic-year-content">${semesters.map(semester=>`<details class="academic-semester-block" data-academic-group="semester" data-academic-id="${esc(semester.id)}" style="--academic-group-color:${esc(semester.color||"#DCCFF5")}"><summary class="academic-semester-head"><span class="academic-semester-title">${esc(semester.name)}</span><span class="academic-actions-wrap"><button type="button" class="academic-more-button" data-academic-menu-toggle aria-label="Acciones del semestre">⋮</button><span class="academic-actions-menu" hidden><button class="btn accent-soft" type="button" data-add-subject="${semester.id}">Agregar materia</button><button class="btn ghost" type="button" data-edit-semester="${semester.id}">Editar semestre</button></span></span></summary><div class="subject-grid" data-semester-subjects="${semester.id}">${renderSubjects(semester.id)}</div></details>`).join("")||'<div class="empty-state">Este año todavía no tiene semestres.</div>'}</div></details>`}).join("");
    const unassigned=roots.filter(s=>!assignedId(s.id)&&(!q||s.name.toLocaleLowerCase("es").includes(q)));
    const unassignedMarkup=unassigned.length?`<details class="academic-unassigned-block" data-academic-group="unassigned" data-academic-id="all"><summary class="academic-semester-head"><span class="academic-semester-title">Materias sin asignar</span><span class="academic-year-count">${unassigned.length} ${unassigned.length===1?"materia":"materias"}</span></summary><div class="subject-grid">${unassigned.map(subjectCardMarkup).join("")}</div></details>`:"";
    yearBox.innerHTML=(yearMarkup||(!unassignedMarkup?'<div class="empty-state"><strong>Todavía no hay años creados</strong>Agregá un año y después sus semestres.</div>':""))+unassignedMarkup;
    bindSubjectCards(yearBox);

    yearBox.querySelectorAll("[data-academic-menu-toggle]").forEach(button=>button.onclick=e=>{e.preventDefault();e.stopPropagation();const menu=button.nextElementSibling,open=menu.hidden;yearBox.querySelectorAll(".academic-actions-menu").forEach(m=>m.hidden=true);menu.hidden=!open;if(open){const rect=button.getBoundingClientRect();menu.style.position="fixed";menu.style.top=Math.min(window.innerHeight-12,rect.bottom+6)+"px";menu.style.left=Math.max(8,Math.min(window.innerWidth-menu.offsetWidth-8,rect.right-menu.offsetWidth))+"px"}});
    yearBox.querySelectorAll("[data-add-semester]").forEach(b=>b.onclick=e=>{e.stopPropagation();academicSemesterDialog(b.dataset.addSemester)});
    yearBox.querySelectorAll("[data-edit-year]").forEach(b=>b.onclick=e=>{e.stopPropagation();academicYearDialog(academicYearGroups.find(x=>x.id===b.dataset.editYear))});
    yearBox.querySelectorAll("[data-add-subject]").forEach(b=>b.onclick=e=>{e.stopPropagation();subjectDialog(null,null,null,b.dataset.addSubject)});
    yearBox.querySelectorAll("[data-edit-semester]").forEach(b=>b.onclick=e=>{e.stopPropagation();const m=academicSemesterGroups.find(x=>x.id===b.dataset.editSemester);academicSemesterDialog(m.year_group_id,m)});
  }
  if(subfolderBox){const children=sortFolders(subjects.filter(s=>!s.deleted_at&&s.parent_id===activeSubject?.id&&s.name.toLocaleLowerCase("es").includes(q)));subfolderBox.innerHTML=children.length?children.map(s=>`<article class="subject-card" data-subject="${s.id}" style="--subject-color:${esc(s.color||colors[0])}"><div class="subject-cover">${s.image_path?'<img src="'+esc(s._imageUrl||"")+'" alt="">':'<span class="subject-symbol">'+esc(s.icon||"📁")+'</span>'}</div><div class="subject-info"><div class="subject-title-row"><h3>${esc(s.name)}</h3><button type="button" class="icon-btn subject-card-menu" data-subject-menu="${s.id}" aria-label="Acciones de ${esc(s.name)}" title="Acciones">···</button></div><p>${summaries.filter(x=>x.subject_id===s.id&&!x.deleted_at).length} resúmenes</p></div></article>`).join(""):'<div class="empty-state">Todavía no hay subcarpetas. Podés crear una para organizar esta materia.</div>';subfolderBox.querySelectorAll("[data-subject]").forEach(el=>el.addEventListener("click",e=>{if(e.target.closest("[data-subject-menu]"))return;activeSubject=subjects.find(s=>s.id===el.dataset.subject);renderShell()}));subfolderBox.querySelectorAll("[data-subject-menu]").forEach(el=>el.addEventListener("click",e=>{e.stopPropagation();subjectMenu(el.dataset.subjectMenu)}));}
  const filter=(items,applySort=true)=>{let list=items.filter(s=>!s.deleted_at&&(!activeSubject||s.subject_id===activeSubject.id));if(q)list=list.filter(s=>s.title.toLocaleLowerCase("es").includes(q)||(s.tags||[]).some(t=>t.toLocaleLowerCase("es").includes(q))||(!activeSubject&&subjects.find(x=>x.id===s.subject_id)?.name.toLocaleLowerCase("es").includes(q)));if(tagFilter)list=list.filter(s=>(s.tags||[]).includes(tagFilter));if(fileTypeFilter)list=list.filter(s=>summaryFileType(s)===fileTypeFilter);if(statusFilter)list=list.filter(s=>(s.study_status||"Pendiente")===statusFilter);if(!applySort)return list;return list.sort((a,b)=>sortMode==="oldest"?new Date(a.created_at)-new Date(b.created_at):sortMode==="az-numeric"?a.title.localeCompare(b.title,"es",{numeric:true,sensitivity:"base"}):sortMode==="za"?b.title.localeCompare(a.title,"es",{numeric:true,sensitivity:"base"}):new Date(b.created_at)-new Date(a.created_at))};
  const cards=items=>{items=items.filter(s=>!s.deleted_at);return items.length?items.map(s=>`<article class="summary-card" data-open-summary="${s.id}" style="--summary-color:${esc(s.color||colors[0])}"><div class="summary-copy"><h3>${esc(s.title)}</h3><p>${esc(subjects.find(x=>x.id===s.subject_id)?.name||"Materia")} · ${dateLabel(s.created_at)}</p><div class="summary-tags">${(s.tags||[]).map(t=>'<span class="summary-tag">'+esc(t)+'</span>').join("")}</div><span class="study-status status-${(s.study_status||"Pendiente").toLowerCase().replace(" ","-")}">${esc(s.study_status||"Pendiente")}</span></div><div class="summary-actions"><button class="btn secondary" data-favorite="${s.id}" title="Favorito">${s.is_favorite?"★":"☆"}</button><button class="btn secondary" data-download="${s.id}">Descargar</button><button class="btn ghost" data-summary-menu="${s.id}">···</button></div></article>`).join(""):'<div class="empty-state">No hay resúmenes para mostrar.</div>'};
  const bind=box=>{if(!box)return;box.querySelectorAll("[data-open-summary]").forEach(el=>el.onclick=e=>{if(!e.target.closest("button"))openSummary(el.dataset.openSummary)});box.querySelectorAll("[data-download]").forEach(el=>el.onclick=e=>{e.stopPropagation();downloadSummary(el.dataset.download)});box.querySelectorAll("[data-summary-menu]").forEach(el=>el.onclick=e=>{e.stopPropagation();summaryMenu(el.dataset.summaryMenu)});box.querySelectorAll("[data-favorite]").forEach(el=>el.onclick=async e=>{e.stopPropagation();const s=summaries.find(x=>x.id===el.dataset.favorite),v=!s.is_favorite;const {error}=await db.from("summaries").update({is_favorite:v}).eq("id",s.id);if(error)return toast(error.message);s.is_favorite=v;renderContent()})};
  const recent=document.getElementById("summary-list");if(recent){recent.className="summary-grid "+(viewMode==="list"?"list-view":"");const visibleSummaries=filter(summaries);recent.innerHTML=cards(activeSubject?visibleSummaries:visibleSummaries.slice(0,2));bind(recent)}
  const fav=document.getElementById("favorites-list");if(fav){fav.className="summary-grid "+(viewMode==="list"?"list-view":"");fav.innerHTML=cards(filter(summaries.filter(s=>s.is_favorite)));bind(fav)}
  const latestOpened=summaries.filter(s=>!s.deleted_at&&s.last_opened_at).sort((a,b)=>new Date(b.last_opened_at)-new Date(a.last_opened_at));
  const continueBox=document.getElementById("continue-study-list");if(continueBox){continueBox.className="summary-grid "+(viewMode==="list"?"list-view":"");continueBox.innerHTML=cards(latestOpened.slice(0,1));bind(continueBox);const timeLabel=document.getElementById("continue-time");if(timeLabel)timeLabel.textContent=latestOpened[0]?"Última vez: "+new Intl.DateTimeFormat("es-UY",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(latestOpened[0].last_opened_at)):"Todavía no abriste ningún resumen";}
  const opened=document.getElementById("recent-open-list");if(opened){opened.className="summary-grid "+(viewMode==="list"?"list-view":"");opened.innerHTML=cards(filter(latestOpened.slice(1,3),false));bind(opened)}
  requestAnimationFrame(equalizeSummaryCards);
}
async function loadData(){
  const [sr,rr,ar,yr,semr,mapr,prefR]=await Promise.all([
    db.from("subjects").select("*").order("created_at",{ascending:false}),
    db.from("summaries").select("*").order("created_at",{ascending:false}),
    db.from("academic_records").select("*").order("year",{ascending:true}).order("semester",{ascending:true}).order("subject",{ascending:true}),
    db.from("academic_year_groups").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:true}),
    db.from("academic_semester_groups").select("*").order("sort_order",{ascending:true}).order("created_at",{ascending:true}),
    db.from("academic_semester_subjects").select("*").eq("user_id",currentUser.id),
    db.from("user_library_preferences").select("preferences").eq("user_id",currentUser.id).maybeSingle()
  ]);
  for(const result of [sr,rr,ar,yr,semr,mapr,prefR])if(result.error)throw result.error;
  academicRecords=ar.data||[];
  academicYearGroups=yr.data||[];
  academicSemesterGroups=semr.data||[];
  subjectSemesterAssignments=mapr.data||[];
  libraryPreferences=prefR.data?.preferences||{};
  const hadSavedCollapseState=Object.prototype.hasOwnProperty.call(libraryPreferences,"homeSections")||Object.prototype.hasOwnProperty.call(libraryPreferences,"academicGroups");
  delete libraryPreferences.homeSections;
  delete libraryPreferences.academicGroups;
  if(!prefR.data){sortMode="az-numeric";folderSortMode="az-numeric";libraryPreferences={fileSortMode:sortMode,folderSortMode:folderSortMode};void persistLibraryPreferences()}
  else if(hadSavedCollapseState)void persistLibraryPreferences();
  if(validSortModes.includes(libraryPreferences.fileSortMode))sortMode=libraryPreferences.fileSortMode;
  if(validFolderSortModes.includes(libraryPreferences.folderSortMode))folderSortMode=libraryPreferences.folderSortMode;
  else folderSortMode="az-numeric";
  localStorage.setItem("miBibliotecaSortMode",sortMode);
  localStorage.setItem("miBibliotecaFolderSortMode",folderSortMode);
  const previous=subjects;
  subjects=sr.data||[];
  summaries=rr.data||[];
  await Promise.all(subjects.map(async s=>{
    if(!s.image_path){s._imageUrl="";return}
    const old=previous.find(x=>x.id===s.id)?._imageUrl;
    if(old&&old.startsWith("blob:"))URL.revokeObjectURL(old);
    const {data,error}=await db.storage.from("materias").download(s.image_path);
    if(error){console.error("No se pudo descargar la portada:",s.name,s.image_path,error);s._imageUrl="";return}
    s._imageUrl=URL.createObjectURL(data);
  }));
}
async function refresh(){try{const activeSubjectId=activeSubject?.id||null;await loadData();activeSubject=activeSubjectId?subjects.find(s=>s.id===activeSubjectId)||null:null;renderShell()}catch(e){console.error(e);app.innerHTML=`<main class="app-shell"><h2>No pudimos cargar tu biblioteca</h2><p class="muted">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Reintentar</button></main>`}}
function subjectDialog(subject=null,parentId=null,onSaved=null,semesterGroupId=null){const editing=!!subject;if(parentId&&getSubjectDepth(parentId)>=5){toast("Esta carpeta alcanzó el máximo de 5 niveles de subcarpetas.");return}let assignedSemester=subject&&!subject.parent_id?(subjectSemesterAssignments.find(x=>x.subject_id===subject.id)?.semester_group_id||""):(semesterGroupId||"");let chosen=subject?.color||colors[0];let chosenIcon=subject?.icon||"✳";const subjectIcons=["✳","🩺","🧠","🫀","🫁","🦴","🧬","🔬","🧪","📚","🌸","🌷","🦋","⭐","🌈","💗","🍀","☀️"];showModal(`<div class="modal-box"><span class="eyebrow">${editing?"Editar":"Organizar"}</span><h2>${editing?"Editar materia":parentId?"Nueva subcarpeta":"Nueva materia"}</h2><form id="subject-form"><div class="field"><label>Nombre</label><input name="name" maxlength="80" required value="${esc(subject?.name||"")}" placeholder="Ej. Anatomía"></div>${!parentId&&(!subject||!subject.parent_id)?`<div class="field"><label>Semestre</label><select name="semester_group_id"><option value="">Sin asignar</option>${academicYearGroups.map(y=>`<optgroup label="${esc(y.name)}">${academicSemesterGroups.filter(m=>m.year_group_id===y.id).map(m=>`<option value="${m.id}" ${assignedSemester===m.id?"selected":""}>${esc(m.name)}</option>`).join("")}</optgroup>`).join("")}</select></div>`:""}<div class="field"><label>Descripción (opcional)</label><textarea name="description" rows="2" maxlength="240" placeholder="Un pequeño detalle sobre la materia…">${esc(subject?.description||"")}</textarea></div><div class="field"><label>Color</label><div class="color-row">${colors.map(c=>`<button type="button" class="color-choice ${c===chosen?"selected":""}" data-color="${c}" style="background:${c}" aria-label="Elegir color"></button>`).join("")}<label class="color-picker-trigger" title="Elegir cualquier color">🎨<input id="subject-custom-color" type="color" value="${chosen}" aria-label="Elegir un color personalizado"></label></div><label class="pastel-toggle"><input id="subject-pastel" type="checkbox" checked> Suavizar a tono pastel</label></div><div class="field"><label>Ícono de la materia</label><div class="subject-icon-choices">${subjectIcons.map(ic=>`<button type="button" class="subject-icon-choice ${ic===chosenIcon?"selected":""}" data-subject-icon="${ic}">${ic}</button>`).join("")}</div></div><div class="field"><label>Imagen de portada (opcional)</label><input type="file" name="image" accept="image/png,image/jpeg,image/webp"></div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-modal">Cancelar</button><button class="btn" type="submit">Guardar</button></div></form></div>`);
document.querySelectorAll("[data-color]").forEach(b=>b.onclick=()=>{chosen=b.dataset.color;document.querySelectorAll("[data-color]").forEach(x=>x.classList.toggle("selected",x===b))});const subjectPicker=document.getElementById("subject-custom-color"),subjectPastel=document.getElementById("subject-pastel");const applySubjectCustom=()=>{chosen=subjectPastel.checked?pastelColor(subjectPicker.value):subjectPicker.value;document.querySelectorAll("[data-color]").forEach(x=>x.classList.remove("selected"))};subjectPicker.oninput=applySubjectCustom;subjectPastel.onchange=applySubjectCustom;document.querySelectorAll("[data-subject-icon]").forEach(b=>b.onclick=()=>{chosenIcon=b.dataset.subjectIcon;document.querySelectorAll("[data-subject-icon]").forEach(x=>x.classList.toggle("selected",x===b))});document.getElementById("cancel-modal").onclick=closeModal;
document.getElementById("subject-form").onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,button=f.querySelector("button[type=submit]");button.disabled=true;try{const name=f.elements.name.value.trim(),description=f.elements.description.value.trim(),file=f.elements.image.files[0];let subjectId=subject?.id;const payload={name,description,color:chosen,icon:chosenIcon};if(!editing&&parentId)payload.parent_id=parentId;if(editing){const {error}=await db.from("subjects").update(payload).eq("id",subjectId);if(error)throw error}else{const {data,error}=await db.from("subjects").insert({...payload,owner_id:currentUser.id}).select("id").single();if(error)throw error;subjectId=data.id}if(!parentId&&(!subject||!subject.parent_id)){const semesterId=f.elements.semester_group_id?.value||"";const mapResult=semesterId?await db.from("academic_semester_subjects").upsert({user_id:currentUser.id,subject_id:subjectId,semester_group_id:semesterId,updated_at:new Date().toISOString()},{onConflict:"user_id,subject_id"}):await db.from("academic_semester_subjects").delete().eq("user_id",currentUser.id).eq("subject_id",subjectId);if(mapResult.error)throw mapResult.error}if(file){const ext=file.name.split(".").pop().toLowerCase(),path=subjectId+"/"+crypto.randomUUID()+"."+ext;const {error:uploadError}=await db.storage.from("materias").upload(path,file,{upsert:false,contentType:file.type});if(uploadError)throw uploadError;const {error:updateError}=await db.from("subjects").update({image_path:path}).eq("id",subjectId);if(updateError)throw updateError}closeModal();toast(parentId?"Subcarpeta guardada":"Materia guardada");await refresh();if(onSaved)await onSaved(subjectId)}catch(err){toast(err.message);button.disabled=false}}}
function subjectMenu(id){const s=subjects.find(x=>x.id===id);showModal(`<div class="modal-box"><h2>${esc(s.name)}</h2><p class="muted">¿Qué querés hacer con esta materia?</p><div class="modal-actions" style="justify-content:space-between"><button class="btn danger" id="delete-subject">Eliminar</button><span><button class="btn ghost" id="close-menu">Cerrar</button> <button class="btn" id="edit-subject">Editar</button></span></div></div>`);document.getElementById("close-menu").onclick=closeModal;document.getElementById("edit-subject").onclick=()=>subjectDialog(s);document.getElementById("delete-subject").onclick=async()=>{if(!confirm("¿Eliminar esta carpeta y todo su contenido? Esta acción no se puede deshacer."))return;try{const ids=getSubjectTreeIds(id);const paths=summaries.filter(x=>ids.includes(x.subject_id)).map(x=>x.storage_path);if(paths.length){const {error}=await db.storage.from("resumenes").remove(paths);if(error)throw error}const imagePaths=[s,...childFolders].filter(x=>x.image_path).map(x=>x.image_path);if(imagePaths.length){const {error}=await db.storage.from("materias").remove(imagePaths);if(error)throw error}const {error:summaryError}=await db.from("summaries").delete().in("subject_id",ids);if(summaryError)throw summaryError;const {error:memberError}=await db.from("subject_members").delete().in("subject_id",ids);if(memberError)throw memberError;const {error}=await db.from("subjects").delete().in("id",ids);if(error)throw error;activeSubject=null;closeModal();toast("Carpeta eliminada");await refresh()}catch(e){toast(e.message)}}}
async function uploadSummaries(files,subjectId,summaryColor){
  const destination=subjects.find(s=>s.id===subjectId);
  if(!destination){toast("Elegí una materia válida para guardar el archivo.");return}
  const selected=[...files];
  let uploaded=0;
  const failures=[];
  for(const file of selected){
    const extension=file.name.split(".").pop().toLowerCase();
    if(!["html","htm","pdf","docx"].includes(extension)){
      failures.push(file.name+": solo se permiten archivos PDF, Word (.docx) o HTML.");
      continue;
    }
    if(file.size>20*1024*1024){
      failures.push(file.name+": supera el límite de 20 MB.");
      continue;
    }
    const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
    const path=destination.id+"/"+crypto.randomUUID()+"-"+safe;
    const contentType=extension==="pdf"?"application/pdf":extension==="docx"?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"text/html";
    const {error:upErr}=await db.storage.from("resumenes").upload(path,file,{upsert:false,contentType});
    if(upErr){
      console.error("Error subiendo archivo a Storage:",file.name,upErr);
      failures.push(file.name+": "+upErr.message);
      continue;
    }
    const {error:dbErr}=await db.from("summaries").insert({
      subject_id:destination.id,
      uploaded_by:currentUser.id,
      title:file.name.replace(/\.(html?|pdf|docx)$/i,""),
      storage_path:path,
      color:summaryColor||colors[0]
    });
    if(dbErr){
      console.error("Error registrando resumen:",file.name,dbErr);
      const {error:cleanupErr}=await db.storage.from("resumenes").remove([path]);
      if(cleanupErr)console.error("No se pudo limpiar el archivo sin registro:",cleanupErr);
      failures.push(file.name+": el archivo llegó a Storage, pero no se pudo registrar: "+dbErr.message);
      continue;
    }
    uploaded++;
  }
  if(uploaded>0){
    await refresh();
    toast(failures.length
      ? uploaded+" archivo(s) subido(s); "+failures.length+" con error. Revisá los detalles."
      : uploaded+" archivo(s) subido(s) correctamente.");
  }else{
    toast("No se pudo subir ningún archivo. Revisá los errores.");
  }
  if(failures.length){
    console.error("Errores durante la carga:",failures);
    showModal('<div class="modal-box"><h2>Problemas al subir archivos</h2><ul>'+failures.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><div class="modal-actions"><button class="btn" id="close-upload-errors">Cerrar</button></div></div>');
    document.getElementById("close-upload-errors").onclick=closeModal;
  }
}
function uploadButton(folderDirect=false){
  const input=document.createElement("input");
  input.type="file";input.accept=".html,.htm,.pdf,.docx,text/html,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";input.multiple=true;
  input.onchange=()=>{
    const files=[...input.files];if(!files.length)return;
    let chosenColor=colors[0];
    const colorOptions=colors.map((color,i)=>'<button type="button" class="color-choice '+(i===0?'selected':'')+'" data-summary-color="'+color+'" style="background:'+color+'" aria-label="Color '+(i+1)+'" title="Color '+(i+1)+'"></button>').join('');
    const customColorOption='<label class="color-picker-trigger" title="Elegir cualquier color">🎨<input id="upload-custom-color" type="color" value="'+chosenColor+'" aria-label="Elegir un color personalizado"></label>';
    const pastelOption='<label class="pastel-toggle"><input id="upload-pastel" type="checkbox" checked> Suavizar a tono pastel</label>';
    const activeFolder=folderDirect&&activeSubject?activeSubject:null;
    const activeRoot=(()=>{let s=activeFolder,guard=0;while(s?.parent_id&&guard++<8)s=subjects.find(x=>x.id===s.parent_id);return s||null})();
    const activeSemesterId=activeRoot?subjectSemesterAssignments.find(x=>x.subject_id===activeRoot.id)?.semester_group_id||"": "";
    const activeSemester=activeSemesterId?academicSemesterGroups.find(x=>x.id===activeSemesterId):null;
    const activeYearId=activeSemester?.year_group_id||"";
    const liveSubjects=subjects.filter(s=>!s.deleted_at);
    const roots=sortFolders(liveSubjects.filter(s=>!s.parent_id));
    const rootFor=id=>{let s=liveSubjects.find(x=>x.id===id),guard=0;while(s?.parent_id&&guard++<8)s=liveSubjects.find(x=>x.id===s.parent_id);return s?.id||""};
    const assignedId=id=>subjectSemesterAssignments.find(x=>x.subject_id===id)?.semester_group_id||"";
    const yearSelect='<div class="field"><label for="upload-destination-year">Año</label><select id="upload-destination-year" required><option value="">Elegí un año</option><option value="__unassigned__">Materias sin asignar</option>'+academicYearGroups.map(y=>'<option value="'+esc(y.id)+'" '+(y.id===activeYearId?'selected':'')+'>'+esc(y.name)+'</option>').join('')+'</select></div>';
    const semesterSelect='<div class="field"><label for="upload-destination-semester">Semestre</label><select id="upload-destination-semester" required '+(!activeYearId?'disabled':'')+'><option value="">Elegí un semestre</option></select></div>';
    const folderSelect='<div class="field"><label for="upload-destination-subject">Carpeta de destino</label><select id="upload-destination-subject" required disabled><option value="">Primero elegí año y semestre</option></select><p class="muted color-help">Podés elegir una materia, una subcarpeta o cualquier nivel dentro de ella.</p></div>';
    const noFolders=!liveSubjects.length;
    showModal('<div class="modal-box"><span class="eyebrow">Guardar resumen</span><h2>Personalizá tus archivos</h2><p class="muted">'+files.length+' archivo(s) seleccionado(s)</p><form id="destination-form">'+(noFolders?'<div class="notice">Todavía no hay materias. Creá una para guardar los archivos seleccionados.</div>':yearSelect+semesterSelect+folderSelect)+'<div class="field"><label>Color de los resúmenes</label><div class="color-row summary-color-row">'+colorOptions+customColorOption+'</div>'+pastelOption+'</div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-upload">Cancelar</button>'+(noFolders?'<button type="button" class="btn" id="create-folder-upload">Crear materia</button>':'<button type="submit" class="btn">Guardar archivos</button>')+'</div></form></div>');
    document.querySelectorAll("[data-summary-color]").forEach(button=>button.onclick=()=>{chosenColor=button.dataset.summaryColor;document.querySelectorAll("[data-summary-color]").forEach(item=>item.classList.toggle("selected",item===button))});
    const uploadPicker=document.getElementById("upload-custom-color"),uploadPastel=document.getElementById("upload-pastel");
    const applyUploadCustom=()=>{chosenColor=uploadPastel.checked?pastelColor(uploadPicker.value):uploadPicker.value;document.querySelectorAll("[data-summary-color]").forEach(x=>x.classList.remove("selected"))};
    uploadPicker.oninput=applyUploadCustom;uploadPastel.onchange=applyUploadCustom;
    document.getElementById("cancel-upload").onclick=closeModal;
    if(noFolders){document.getElementById("create-folder-upload").onclick=()=>{closeModal();subjectDialog(null,null,async subjectId=>uploadSummaries(files,subjectId,chosenColor))};return}
    const yearField=document.getElementById("upload-destination-year");
    const semesterField=document.getElementById("upload-destination-semester");
    const subjectField=document.getElementById("upload-destination-subject");
    const renderSubjectOptions=(semesterId,unassigned=false,selectedId="")=>{
      const allowedRoots=roots.filter(root=>unassigned?!assignedId(root.id):assignedId(root.id)&&assignedId(root.id)===semesterId);
      const allowedRootIds=new Set(allowedRoots.map(root=>root.id));
      const options=liveSubjects.filter(s=>allowedRootIds.has(rootFor(s.id))).sort((x,y)=>subjectPathName(x.id).localeCompare(subjectPathName(y.id),"es",{numeric:true,sensitivity:"base"}));
      subjectField.innerHTML='<option value="">Elegí una carpeta</option>'+options.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===selectedId?'selected':'')+'>'+esc(subjectPathName(s.id))+'</option>').join('');
      subjectField.disabled=!options.length;
      if(!options.length)subjectField.innerHTML='<option value="">No hay carpetas en esta ubicación</option>';
    };
    const renderSemesters=(yearId,selectedSemesterId="",selectedSubjectId="")=>{
      const semesters=academicSemesterGroups.filter(m=>m.year_group_id===yearId);
      semesterField.innerHTML='<option value="">Elegí un semestre</option>'+semesters.map(m=>'<option value="'+esc(m.id)+'" '+(m.id===selectedSemesterId?'selected':'')+'>'+esc(m.name)+'</option>').join('');
      semesterField.disabled=!semesters.length;
      if(!semesters.length)semesterField.innerHTML='<option value="">Este año no tiene semestres</option>';
      subjectField.innerHTML='<option value="">Primero elegí un semestre</option>';subjectField.disabled=true;
      if(selectedSemesterId)renderSubjectOptions(selectedSemesterId,false,selectedSubjectId);
    };
    if(activeYearId){yearField.value=activeYearId;renderSemesters(activeYearId,activeSemesterId,activeFolder?.id||"")}
    else if(activeFolder){yearField.value="__unassigned__";semesterField.innerHTML='<option value="">No aplica</option>';semesterField.disabled=true;renderSubjectOptions("",true,activeFolder.id)}
    yearField.onchange=()=>{
      if(yearField.value==="__unassigned__"){semesterField.innerHTML='<option value="">No aplica</option>';semesterField.disabled=true;renderSubjectOptions("",true);return}
      if(yearField.value){renderSemesters(yearField.value);return}
      semesterField.innerHTML='<option value="">Primero elegí un año</option>';semesterField.disabled=true;subjectField.innerHTML='<option value="">Primero elegí año y semestre</option>';subjectField.disabled=true;
    };
    semesterField.onchange=()=>{if(semesterField.value)renderSubjectOptions(semesterField.value);else{subjectField.innerHTML='<option value="">Primero elegí un semestre</option>';subjectField.disabled=true}};
    document.getElementById("destination-form").onsubmit=e=>{
      e.preventDefault();
      const subjectId=subjectField.value;
      if(!subjectId)return toast("Elegí una carpeta de destino para guardar los archivos.");
      closeModal();void uploadSummaries(files,subjectId,chosenColor);
    };
  };
  input.click();
}
function summaryFileType(s){const ext=String(s?.storage_path||s?.title||"").split(".").pop().toLowerCase();return ext==="pdf"?"pdf":ext==="docx"?"docx":"html"}
async function signedSummary(s){const {data,error}=await db.storage.from("resumenes").createSignedUrl(s.storage_path,300);if(error)throw error;return data.signedUrl}
async function openSummary(id){
  const s=summaries.find(x=>x.id===id);if(!s)return;
  try{
    const openedAt=new Date().toISOString();
    const {error:trackError}=await db.from("summaries").update({last_opened_at:openedAt}).eq("id",id);
    if(trackError)console.warn(trackError);else s.last_opened_at=openedAt;
    const url=await signedSummary(s),type=summaryFileType(s);
    const viewer=document.createElement("div");viewer.className="viewer";
    viewer.innerHTML='<header class="viewer-head"><strong>'+esc(s.title)+'</strong><button class="btn ghost" id="close-viewer">Cerrar ✕</button></header><iframe title="'+(type==="pdf"?"Documento PDF":type==="docx"?"Documento Word":"Resumen interactivo")+'" '+(type==="pdf"?'referrerpolicy="no-referrer"':'sandbox="allow-scripts allow-forms allow-modals allow-popups" referrerpolicy="no-referrer"')+'></iframe>';
    document.body.appendChild(viewer);
    const frame=viewer.querySelector("iframe");
    if(type==="pdf")frame.src=url;
    else{
      const response=await fetch(url);if(!response.ok)throw new Error("No se pudo abrir el resumen");
      if(type==="docx"){
        if(!window.mammoth)throw new Error("No se pudo cargar el visor de Word. Recargá la página e intentá nuevamente.");
        const result=await window.mammoth.convertToHtml({arrayBuffer:await response.arrayBuffer()});
        frame.srcdoc='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px/1.65 system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 24px;color:#24212a}img{max-width:100%;height:auto}table{border-collapse:collapse;max-width:100%}td,th{border:1px solid #bbb;padding:6px 9px}</style></head><body>'+result.value+'</body></html>';
      }else frame.srcdoc=await response.text();
    }
    viewer.querySelector("#close-viewer").onclick=()=>viewer.remove();
  }catch(e){toast(e.message)}
}
async function downloadSummary(id){
  const s=summaries.find(x=>x.id===id);if(!s)return;
  try{
    const {data,error}=await db.storage.from("resumenes").download(s.storage_path);if(error)throw error;
    const url=URL.createObjectURL(data),a=document.createElement("a");a.href=url;a.download=s.title+"."+summaryFileType(s);a.click();URL.revokeObjectURL(url);
  }catch(e){toast(e.message)}
}
function getSubjectTreeIds(rootId){const ids=[],seen=new Set([rootId]);let frontier=[rootId];while(frontier.length){const next=subjects.filter(x=>frontier.includes(x.parent_id)&&!seen.has(x.id));next.forEach(x=>{seen.add(x.id);ids.push(x.id)});frontier=next.map(x=>x.id)}return [rootId,...ids]}
async function restoreSubjectTree(id){const root=subjects.find(x=>x.id===id);if(!root?.deleted_at)return;const ids=getSubjectTreeIds(id);const stamp=root.deleted_at;const {error:subjectError}=await db.from("subjects").update({deleted_at:null}).in("id",ids).eq("deleted_at",stamp);if(subjectError)return toast(subjectError.message);const {error:summaryError}=await db.from("summaries").update({deleted_at:null}).in("subject_id",ids).eq("deleted_at",stamp);if(summaryError)return toast(summaryError.message);toast("Carpeta y contenido restaurados");await refresh()}
async function permanentlyDeleteSubjectTree(id){const root=subjects.find(x=>x.id===id);if(!root||!confirm("¿Eliminar definitivamente esta carpeta y todo su contenido? Esta acción no se puede deshacer."))return;const ids=getSubjectTreeIds(id);const files=summaries.filter(x=>ids.includes(x.subject_id));const paths=files.map(x=>x.storage_path);for(let i=0;i<paths.length;i+=100){const {error}=await db.storage.from("resumenes").remove(paths.slice(i,i+100));if(error)return toast(error.message)}const imagePaths=subjects.filter(x=>ids.includes(x.id)&&x.image_path).map(x=>x.image_path);for(let i=0;i<imagePaths.length;i+=100){const {error}=await db.storage.from("materias").remove(imagePaths.slice(i,i+100));if(error)return toast(error.message)}const {error:summaryError}=await db.from("summaries").delete().in("subject_id",ids);if(summaryError)return toast(summaryError.message);const {error}=await db.from("subjects").delete().in("id",ids);if(error)return toast(error.message);toast("Carpeta eliminada definitivamente");await refresh()}
async function restoreSummary(id){const {error}=await db.from("summaries").update({deleted_at:null}).eq("id",id);if(error)return toast(error.message);toast("Resumen restaurado");await refresh()}
async function permanentlyDeleteSummary(id){const s=summaries.find(x=>x.id===id);if(!s||!confirm("¿Eliminar definitivamente este resumen? Esta acción no se puede deshacer."))return;const {error:storageError}=await db.storage.from("resumenes").remove([s.storage_path]);if(storageError)return toast(storageError.message);const {error}=await db.from("summaries").delete().eq("id",id);if(error)return toast(error.message);toast("Resumen eliminado definitivamente");await refresh()}
async function emptyTrashPermanently(){const trashedFolders=subjects.filter(x=>x.deleted_at&&(!x.parent_id||!subjects.find(p=>p.id===x.parent_id)?.deleted_at));const folderIds=new Set(subjects.filter(x=>x.deleted_at).map(x=>x.id));const trashedSummaries=summaries.filter(x=>x.deleted_at&&!folderIds.has(x.subject_id));if(!trashedFolders.length&&!trashedSummaries.length)return toast("La papelera ya está vacía.");if(!confirm("¿Eliminar definitivamente todos los elementos de la papelera? Esta acción no se puede deshacer."))return;for(const folder of trashedFolders){const ids=getSubjectTreeIds(folder.id);const files=summaries.filter(x=>ids.includes(x.subject_id));const paths=files.map(x=>x.storage_path);for(let i=0;i<paths.length;i+=100){const {error}=await db.storage.from("resumenes").remove(paths.slice(i,i+100));if(error)return toast(error.message)}const imagePaths=subjects.filter(x=>ids.includes(x.id)&&x.image_path).map(x=>x.image_path);for(let i=0;i<imagePaths.length;i+=100){const {error}=await db.storage.from("materias").remove(imagePaths.slice(i,i+100));if(error)return toast(error.message)}const {error:summaryError}=await db.from("summaries").delete().in("subject_id",ids);if(summaryError)return toast(summaryError.message);const {error}=await db.from("subjects").delete().in("id",ids);if(error)return toast(error.message)}for(const item of trashedSummaries){const {error:storageError}=await db.storage.from("resumenes").remove([item.storage_path]);if(storageError)return toast(storageError.message);const {error}=await db.from("summaries").delete().eq("id",item.id);if(error)return toast(error.message)}toast("Papelera vaciada");await refresh()}
function summaryMenu(id){
  const s=summaries.find(x=>x.id===id);if(!s)return;let chosenColor=s.color||colors[0];
  showModal(`<div class="modal-box"><h2>${esc(s.title)}</h2><div class="field"><label>Nombre del resumen</label><input id="rename-title" value="${esc(s.title)}"></div><div class="field"><label>Mover a otra materia</label><select id="move-subject">${subjects.map(x=>`<option value="${x.id}" ${x.id===s.subject_id?"selected":""}>${esc(x.name)}</option>`).join("")}</select></div><div class="field"><label>Color del resumen</label><div class="color-row summary-color-row">${colors.map((color,i)=>`<button type="button" class="color-choice ${color===chosenColor?"selected":""}" data-edit-summary-color="${color}" style="background:${color}" title="Color ${i+1}"></button>`).join("")}<label class="color-picker-trigger" title="Elegir cualquier color">🎨<input id="edit-summary-custom-color" type="color" value="${chosenColor}" aria-label="Elegir un color personalizado"></label></div><label class="pastel-toggle"><input id="edit-summary-pastel" type="checkbox" checked> Suavizar a tono pastel</label></div><div class="field"><label>Etiquetas</label><input id="summary-tags" value="${esc((s.tags||[]).join(", "))}" placeholder="Parcial 1, Examen, Repaso"><p class="muted color-help">Separá las etiquetas con comas.</p></div><div class="field"><label>Estado de estudio</label><select id="study-status"><option value="Pendiente" ${(s.study_status||"Pendiente")==="Pendiente"?"selected":""}>Pendiente</option><option value="En estudio" ${s.study_status==="En estudio"?"selected":""}>En estudio</option><option value="Estudiado" ${s.study_status==="Estudiado"?"selected":""}>Estudiado</option></select></div><div class="modal-actions" style="justify-content:space-between"><button class="btn danger" id="delete-summary">Eliminar</button><span><button class="btn ghost" id="cancel-summary">Cancelar</button> <button class="btn" id="save-summary">Guardar</button></span></div></div>`);
  document.querySelectorAll("[data-edit-summary-color]").forEach(b=>b.onclick=()=>{chosenColor=b.dataset.editSummaryColor;document.querySelectorAll("[data-edit-summary-color]").forEach(x=>x.classList.toggle("selected",x===b))});const editPicker=document.getElementById("edit-summary-custom-color"),editPastel=document.getElementById("edit-summary-pastel");const applyEditCustom=()=>{chosenColor=editPastel.checked?pastelColor(editPicker.value):editPicker.value;document.querySelectorAll("[data-edit-summary-color]").forEach(x=>x.classList.remove("selected"))};editPicker.oninput=applyEditCustom;editPastel.onchange=applyEditCustom;
  document.getElementById("cancel-summary").onclick=closeModal;
  document.getElementById("save-summary").onclick=async()=>{const title=document.getElementById("rename-title").value.trim(),subject_id=document.getElementById("move-subject").value,tags=[...new Set(document.getElementById("summary-tags").value.split(",").map(x=>x.trim()).filter(Boolean))].slice(0,12),study_status=document.getElementById("study-status").value;if(!title)return toast("El nombre no puede quedar vacío.");const button=document.getElementById("save-summary");button.disabled=true;const {error}=await db.from("summaries").update({title,subject_id,color:chosenColor,tags,study_status}).eq("id",id);if(error){button.disabled=false;return toast(error.message)}closeModal();toast("Resumen actualizado");await refresh()};
  document.getElementById("delete-summary").onclick=async()=>{if(!confirm("¿Eliminar este resumen?"))return;const {error}=await db.from("summaries").update({deleted_at:new Date().toISOString()}).eq("id",id);if(error)return toast(error.message);closeModal();toast("Resumen movido a la papelera");await refresh()};
}
function academicRecordDialog(record=null){
  const editing=!!record;
  showModal(`<div class="modal-box"><span class="eyebrow">Seguimiento académico</span><h2>${editing?"Editar materia":"Agregar materia"}</h2><form id="academic-record-form"><div class="field"><label>Materia</label><input name="subject" maxlength="100" required value="${esc(record?.subject||"")}" placeholder="Ej. Anatomía"></div><div class="field"><label>Año</label><select name="year">${Array.from({length:10},(_,i)=>i+1).map(y=>`<option value="${y}" ${(record?.year||1)===y?"selected":""}>${y}º año</option>`).join("")}</select></div><div class="field"><label>Semestre</label><select name="semester"><option value="1" ${(record?.semester||1)===1?"selected":""}>1er semestre</option><option value="2" ${record?.semester===2?"selected":""}>2do semestre</option></select></div><div class="field"><label>Estado</label><select name="status"><option>Aprobado</option><option>A examen</option><option>Cursando</option><option>Pendiente</option></select></div><div class="field"><label>Nota (opcional)</label><input name="grade" type="number" min="0" max="100" step="0.1" value="${record?.grade??""}" placeholder="Ej. 93,3"></div><div class="modal-actions"><button type="button" class="btn ghost" id="cancel-record">Cancelar</button><button class="btn" type="submit">Guardar</button></div></form></div>`);
  const form=document.getElementById("academic-record-form");form.elements.status.value=record?.status||"Pendiente";
  document.getElementById("cancel-record").onclick=closeModal;
  form.onsubmit=async e=>{e.preventDefault();const data={user_id:currentUser.id,subject:form.elements.subject.value.trim(),year:Number(form.elements.year.value),semester:Number(form.elements.semester.value),status:form.elements.status.value,grade:form.elements.grade.value===""?null:Number(form.elements.grade.value),updated_at:new Date().toISOString()};if(!data.subject)return toast("Ingresá el nombre de la materia.");const button=form.querySelector("button[type=submit]");button.disabled=true;const result=editing?await db.from("academic_records").update(data).eq("id",record.id):await db.from("academic_records").insert(data);if(result.error){button.disabled=false;return toast(result.error.message)}closeModal();toast(editing?"Materia actualizada":"Materia agregada");await refresh()};
}
function academicGradeLabel(grade){
  if(grade===null||grade===undefined||grade==="")return "—";
  const value=Number(grade);
  if(!Number.isFinite(value))return "—";
  if(value>=88)return "Excelente";
  if(value>=80)return "Muy bueno";
  if(value>=68)return "Bueno";
  if(value>=60)return "Aceptable";
  if(value>=20)return "Insuficiente";
  return "Muy insuficiente";
}
function renderAcademicRecords(){
  const box=document.getElementById("academic-record-list");if(!box)return;
  if(!academicRecords.length){box.innerHTML='<div class="empty-state"><strong>Todavía no hay materias registradas</strong>Agregá la primera para empezar a llevar tus notas y estados.</div>';return}
  const groups=new Map();academicRecords.forEach(r=>{const key=r.year+"-"+r.semester;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(r)});
  box.innerHTML=[...groups.entries()].map(([key,items])=>{const [year,semester]=key.split("-");return `<section class="academic-group"><div class="section-head"><h2>${year}º año · ${semester==="1"?"1er":"2do"} semestre</h2><span class="muted">${items.length} materias</span></div><div class="academic-table-wrap"><table class="academic-table"><thead><tr><th>Materia</th><th>Estado</th><th>Nota</th><th>Calificación</th><th>Acciones</th></tr></thead><tbody>${items.map(r=>`<tr><td>${esc(r.subject)}</td><td><span class="academic-status status-${r.status==="Aprobado"?"approved":r.status==="A examen"?"exam":r.status==="Cursando"?"studying":"pending"}">${esc(r.status)}</span></td><td>${r.grade===null||r.grade===undefined?"—":String(r.grade).replace(".",",")}</td><td>${Number(r.grade)===100?'<span class="academic-grade-label perfect-grade-value">Excelente 🎉</span>':'<span class="academic-grade-label">'+esc(academicGradeLabel(r.grade))+'</span>'}</td><td class="academic-actions"><button class="btn ghost" data-edit-record="${r.id}">Editar</button><button class="btn ghost" data-delete-record="${r.id}">Eliminar</button></td></tr>`).join("")}</tbody></table></div></section>`}).join("");
  box.querySelectorAll("[data-edit-record]").forEach(b=>b.onclick=()=>academicRecordDialog(academicRecords.find(r=>r.id===b.dataset.editRecord)));
  box.querySelectorAll("[data-delete-record]").forEach(b=>b.onclick=async()=>{const r=academicRecords.find(x=>x.id===b.dataset.deleteRecord);if(!confirm("¿Eliminar "+r.subject+"?"))return;const {error}=await db.from("academic_records").delete().eq("id",r.id);if(error)return toast(error.message);toast("Materia eliminada");await refresh()});
}
let activeAuthUserId=null;
function enterLibrary(user){if(!user)return;currentUser=user;if(activeAuthUserId===user.id)return;activeAuthUserId=user.id;libraryPreferences={};academicYearGroups=[];academicSemesterGroups=[];subjectSemesterAssignments=[];folderSortMode="az-numeric";sortMode="az-numeric";renderShell();void refresh()}
async function start(){
  db.auth.onAuthStateChange((event,session)=>{
    if(event==="SIGNED_OUT"||!session){activeAuthUserId=null;currentUser=null;subjects=[];summaries=[];activeSubject=null;renderLogin();return}
    currentUser=session.user;
    if(event==="SIGNED_IN"||event==="INITIAL_SESSION")setTimeout(()=>enterLibrary(session.user),0);
  });
  const {data,error}=await db.auth.getSession();
  if(error)throw error;
  if(data.session)enterLibrary(data.session.user);
  else renderLogin();
}
start().catch(e=>{console.error(e);app.innerHTML='<main class="app-shell"><h2>Error al iniciar</h2><p class="muted">'+esc(e.message)+'</p></main>'});