import { db } from "hatchable";
export const access = "user";
export const methods = ["GET"];
export default async function(req,res) {
  const r = await db.query(
    "SELECT s.id,s.title,s.created_at,s.updated_at,(SELECT COUNT(*) FROM agent_messages m WHERE m.session_id=s.id) AS message_count FROM agent_sessions s WHERE s.user_id=$1 ORDER BY s.updated_at DESC LIMIT 50",
    [req.user.id]
  );
  res.json({sessions:r.rows});
}