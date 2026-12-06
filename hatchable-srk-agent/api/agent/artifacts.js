import { db } from "hatchable";
export const access = "user";
export const methods = ["GET","POST"];
export default async function(req,res) {
  if (req.method === "POST") {
    const {sessionId,filename,body,contentType} = req.body || {};
    if (!sessionId || typeof filename !== "string" || typeof body !== "string" || body.length > 200000) return res.status(400).json({error:"sessionId, filename and body (max 200KB) are required."});
    const own = await db.query("SELECT id FROM agent_sessions WHERE id=$1 AND user_id=$2",[sessionId,req.user.id]);
    if (!own.rows.length) return res.status(404).json({error:"Session not found."});
    const r = await db.query("INSERT INTO agent_artifacts (session_id,user_id,filename,content_type,body) VALUES ($1,$2,$3,$4,$5) RETURNING id,filename,content_type,created_at",[sessionId,req.user.id,filename.slice(0,180),String(contentType || "text/plain").slice(0,100),body]);
    return res.json({artifact:r.rows[0]});
  }
  const r = await db.query("SELECT id,session_id,filename,content_type,created_at FROM agent_artifacts WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50",[req.user.id]);
  res.json({artifacts:r.rows});
}