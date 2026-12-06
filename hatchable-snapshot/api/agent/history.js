import { db } from "hatchable";
export const access = "user";
export const methods = ["GET"];
export default async function(req,res) {
  const id = req.query.sessionId;
  if (!id) return res.status(400).json({error:"sessionId is required."});
  const own = await db.query("SELECT id,title FROM agent_sessions WHERE id=$1 AND user_id=$2",[id,req.user.id]);
  if (!own.rows.length) return res.status(404).json({error:"Session not found."});
  const r = await db.query(
    "SELECT id,role,content,model,metadata,created_at FROM agent_messages WHERE session_id=$1 AND user_id=$2 ORDER BY created_at ASC LIMIT 100",
    [id,req.user.id]
  );
  res.json({session:own.rows[0],messages:r.rows});
}