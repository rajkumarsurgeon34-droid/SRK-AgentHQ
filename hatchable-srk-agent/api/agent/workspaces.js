import { db } from "hatchable";
export const access = "user";
export const methods = ["GET","POST"];
export default async function(req,res) {
  if (req.method === "POST") {
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim().slice(0,100) : "";
    if (!name) return res.status(400).json({error:"Workspace name is required."});
    const sessionId = body.sessionId || null;
    if (sessionId) {
      const ownSession = await db.query("SELECT id FROM agent_sessions WHERE id=$1 AND user_id=$2",[sessionId,req.user.id]);
      if (!ownSession.rows.length) return res.status(404).json({error:"Session not found."});
    }
    const r = await db.query("INSERT INTO agent_workspaces (user_id,session_id,name,description) VALUES ($1,$2,$3,$4) RETURNING id,name,description,session_id,created_at,updated_at",
      [req.user.id,sessionId,name,String(body.description || "").slice(0,1000)]);
    return res.json({workspace:r.rows[0]});
  }
  const r = await db.query("SELECT w.id,w.name,w.description,w.session_id,w.created_at,w.updated_at,(SELECT COUNT(*) FROM agent_workspace_files f WHERE f.workspace_id=w.id) AS file_count FROM agent_workspaces w WHERE w.user_id=$1 ORDER BY w.updated_at DESC LIMIT 50",[req.user.id]);
  res.json({workspaces:r.rows});
}