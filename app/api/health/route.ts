import { one } from "../../../lib/db";
export async function GET() {
  try { await one("SELECT 1"); return Response.json({status:"ok"}); }
  catch { return Response.json({status:"unavailable"},{status:503}); }
}
