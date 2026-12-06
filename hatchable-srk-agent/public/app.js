const $ = s => document.querySelector(s);
const API = window.__HATCHABLE__?.api || "/api";
let activeSession = null;
let busy = false;
const esc = s => String(s ?? "");
function node(tag, cls, text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function showConversation(){ $("#welcome").classList.add("hidden"); $("#conversation").classList.remove("hidden"); }
function showWelcome(){ $("#welcome").classList.remove("hidden"); $("#conversation").classList.add("hidden"); $("#messages").replaceChildren(); }
function addMessage(role, content, trace){
  const row=node("div","message");
  row.append(node("div","avatar "+(role==="user"?"user":"agent"),role==="user"?"U":"S"));
  const body=node("div","message-body");
  body.append(node("div","message-head",role==="user"?"YOU":"SRK AGENT"));
  body.append(node("div","message-content",content));
  if(trace && trace.length){
    const details=node("details","trace");details.append(node("summary","","Execution trace · "+trace.length+" model step(s)"));
    const pre=node("pre");
    pre.textContent=trace.map((s,i)=>"STEP "+(i+1)+"\n"+(s.text||"")+(s.toolCalls?.length?"\nTOOLS: "+s.toolCalls.map(t=>t.name||t.toolName||"tool").join(", "):"")).join("\n\n").slice(0,12000);
    details.append(pre);body.append(details);
  }
  row.append(body);$("#messages").append(row);$("#conversation").scrollTop=$("#conversation").scrollHeight;
}
async function api(path,opts={}){const r=await fetch(API+path,{credentials:"include",...opts,headers:{"Content-Type":"application/json",...(opts.headers||{})}});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||"Request failed ("+r.status+")");return data;}
async function loadSessions(){
  try{const d=await api("/agent/sessions");const box=$("#sessions");box.replaceChildren();if(!d.sessions.length){box.append(node("div","muted small","No tasks yet."));return;}
    d.sessions.forEach(s=>{const b=node("button","session",s.title);b.title=s.title;b.onclick=()=>openSession(s.id);if(s.id===activeSession)b.classList.add("selected");box.append(b);});
  }catch(e){console.warn(e);}
}
async function openSession(id){
  try{const d=await api("/agent/history?sessionId="+encodeURIComponent(id));activeSession=id;showConversation();$("#messages").replaceChildren();d.messages.forEach(m=>addMessage(m.role,m.content));await loadSessions();}
  catch(e){alert(e.message);}
}
async function showWorkspace(id){
  try{
    const d=await api("/agent/workspace-files?workspaceId="+encodeURIComponent(id));
    const panel=node("section","workspace-panel");
    const head=node("div","workspace-panel-head");
    const title=node("strong","","◈  Project workspace");
    const meta=node("span","workspace-id","ID "+id);
    head.append(title,meta);panel.append(head);
    const list=node("div","workspace-file-list");
    if(!d.files.length)list.append(node("div","muted small","No files have been saved yet."));
    d.files.forEach(f=>{
      const b=node("button","workspace-file", "▤  "+f.path+"  ·  "+f.size+" chars");
      b.onclick=async()=>{
        try{
          const item=await api("/agent/workspace-files?workspaceId="+encodeURIComponent(id)+"&path="+encodeURIComponent(f.path));
          const blob=new Blob([item.file.content],{type:"text/plain;charset=utf-8"});
          const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=f.path.split("/").pop();a.click();URL.revokeObjectURL(url);
        }catch(e){alert(e.message);}
      };
      list.append(b);
    });
    const note=node("div","workspace-note","Files are saved in your SRK Agent account. Select a file to download. Code has not been executed in this hosted workspace.");
    panel.append(list,note);$("#messages").append(panel);
  }catch(e){console.warn("workspace list failed",e);}
}
async function sendTask(task){
  if(busy||!task.trim())return;busy=true;$("#sendBtn").disabled=true;$("#runStatus").classList.remove("hidden");$("#statusText").textContent="Planning and executing your task…";showConversation();addMessage("user",task);
  $("#taskInput").value="";
  try{
    const d=await api("/agent/run",{method:"POST",body:JSON.stringify({task,model:$("#modelSelect").value,sessionId:activeSession})});
    activeSession=d.sessionId;addMessage("assistant",d.answer,d.steps);if(d.workspaceId)await showWorkspace(d.workspaceId);await loadSessions();
  }catch(e){addMessage("assistant","I couldn't complete this run. "+e.message);}
  finally{busy=false;$("#sendBtn").disabled=false;$("#runStatus").classList.add("hidden");$("#taskInput").focus();}
}
$("#composer").addEventListener("submit",e=>{e.preventDefault();sendTask($("#taskInput").value);});
$("#newTask").onclick=()=>{activeSession=null;showWelcome();loadSessions();$("#taskInput").focus();};
document.querySelectorAll("[data-prompt]").forEach(b=>b.addEventListener("click",()=>{ $("#taskInput").value=b.dataset.prompt;$("#taskInput").focus();}));
$("#accountBtn").onclick=async()=>{try{const s=await window.hatchable.auth.getSession();if(s?.user){if(confirm("Sign out of SRK Agent?")){await window.hatchable.auth.signOut();location.reload();}}else location.href="/login";}catch(e){location.href="/login";}};
(async()=>{try{const s=await window.hatchable.auth.getSession();if(!s?.user){location.href="/login?next=/";return;}$("#accountBtn").textContent=(s.user.name||s.user.email||"Account").split("@")[0];await loadSessions();}catch(e){console.error(e);}})();