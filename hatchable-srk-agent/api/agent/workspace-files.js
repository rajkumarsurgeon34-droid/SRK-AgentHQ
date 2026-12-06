import { db } from "hatchable";
export const access = "user";
export const methods = ["GET","POST"];
function validPath(path) {
  if (typeof path !== "string" || !path.trim() || path.length > 180) return false;
  if (path.startsWith("/") || path.includes("\\") || path.includes("\0")) return false;
  const parts = path.split("/");
  return parts.every(p => p && p !== "." && p !== ".." && /^[a-zA-Z0-9_.@+-]+$/.test(p));
}
function language(path) {
  const ext = path.split(".").pop().toLowerCase();
  return ({js:"javascript",jsx:"javascript",ts:"typescript",tsx:"typescript",py:"python",html:"html",css:"css",json:"json",md:"markdown",sql:"sql",yml:"yaml",yaml:"yaml",java:"java",dart:"dart",sh:"shell",toml:"toml"})[ext] || "text";
}
export default async function(req,res) {
  const body = req.body || {};
  const workspaceId = req.method === "GET" ? req.query.workspaceId : body.workspaceId;
  if (!workspaceId) return res.status(400).json({error:"workspaceId is required."});
  const own = await db.query("SELECT id FROM agent_workspaces WHERE id=$1 AND user_id=$2",[workspaceId,req.user.id]);
  if (!own.rows.length) return res.status(404).json({error:"Workspace not found."});
  if (req.method === "POST") {
    const path = body.path;
    const content = body.content;
    if (!validPath(path)) return res.status(400).json({error:"Invalid file path."});
    if (typeof content !== "string" || content.length > 200000) return res.status(400).json({error:"File content must be text under 200KB."});
    const lang = String(body.language || language(path)).slice(0,40);
    const r = await db.query("INSERT INTO agent_workspace_files (workspace_id,user_id,path,language,content) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (workspace_id,path) DO UPDATE SET content=EXCLUDED.content,language=EXCLUDED.language,version=agent_workspace_files.version+1,updated_at=NOW() RETURNING id,path,language,version,updated_at",
      [workspaceId,req.user.id,path,lang,content]);
    await db.query("UPDATE agent_workspaces SET updated_at=NOW() WHERE id=$1 AND user_id=$2",[workspaceId,req.user.id]);
    await db.query("INSERT INTO agent_workspace_events (workspace_id,user_id,event_type,details) VALUES ($1,$2,'file_saved',$3::jsonb)",[workspaceId,req.user.id,JSON.stringify({path,version:r.rows[0].version})]);
    return res.json({file:r.rows[0]});
  }
  const files = await db.query("SELECT id,path,language,version,LENGTH(content) AS size,updated_at FROM agent_workspace_files WHERE workspace_id=$1 AND user_id=$2 ORDER BY path LIMIT 300",[workspaceId,req.user.id]);
  const requestedPath = req.query.path;
  if (requestedPath) {
    if (!validPath(requestedPath)) return res.status(400).json({error:"Invalid file path."});
    const file = await db.query("SELECT id,path,language,version,content,updated_at FROM agent_workspace_files WHERE workspace_id=$1 AND user_id=$2 AND path=$3",[workspaceId,req.user.id,requestedPath]);
    if (!file.rows.length) return res.status(404).json({error:"File not found."});
    return res.json({file:file.rows[0]});
  }
  res.json({files:files.rows});
}