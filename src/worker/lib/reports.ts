// Tổng hợp chuyên cần bằng SQL aggregation (thay việc fetch từng buổi ở client).
import { selectIn, type DB } from "./db";

export type StudentStat = {
  student_id: string;
  present: number;
  late: number;
  absent: number; // vắng không phép
  excused: number; // vắng có phép
  total: number;
  rate: number; // % có mặt (present+late) / total
};

/** Thống kê điểm danh theo học sinh cho các lớp trong khoảng ngày (server-side, chia lô theo D1). */
export async function statsForClasses(
  db: DB,
  classIds: string[],
  from?: string,
  to?: string,
): Promise<Map<string, StudentStat>> {
  const map = new Map<string, StudentStat>();
  if (classIds.length === 0) return map;
  const trailing: unknown[] = [];
  let dateCond = "";
  if (from) { dateCond += " AND s.session_date >= ?"; trailing.push(from); }
  if (to) { dateCond += " AND s.session_date <= ?"; trailing.push(to); }
  // Chia lô theo classIds: 1 HS ở nhiều lớp có thể trải qua nhiều lô → vòng cộng dồn (+=) bên dưới gộp đúng.
  const rows = await selectIn<{ student_id: string; status: string; n: number }>(
    db,
    classIds,
    (p) => `SELECT a.student_id, a.status, COUNT(*) AS n
       FROM dd_attendance a JOIN dd_sessions s ON s.id = a.session_id
      WHERE s.class_id IN (${p})${dateCond}
      GROUP BY a.student_id, a.status`,
    { trailing },
  );
  for (const r of rows) {
    const st = map.get(r.student_id) ?? { student_id: r.student_id, present: 0, late: 0, absent: 0, excused: 0, total: 0, rate: 0 };
    if (r.status === "present") st.present += r.n;
    else if (r.status === "late") st.late += r.n;
    else if (r.status === "absent") st.absent += r.n;
    else if (r.status === "excused") st.excused += r.n;
    st.total += r.n;
    map.set(r.student_id, st);
  }
  for (const st of map.values()) st.rate = st.total > 0 ? Math.round(((st.present + st.late) / st.total) * 1000) / 10 : 100;
  return map;
}

/** Số buổi vắng KHÔNG PHÉP theo học sinh trong 1 tháng (monthPrefix 'YYYY-MM'). */
export async function unexcusedInMonth(db: DB, classIds: string[], monthPrefix: string): Promise<Map<string, number>> {
  if (classIds.length === 0) return new Map();
  const rows = await selectIn<{ student_id: string; n: number }>(
    db,
    classIds,
    (p) => `SELECT a.student_id, COUNT(*) AS n
       FROM dd_attendance a JOIN dd_sessions s ON s.id = a.session_id
      WHERE s.class_id IN (${p}) AND a.status = 'absent' AND substr(s.session_date,1,7) = ?
      GROUP BY a.student_id`,
    { trailing: [monthPrefix] },
  );
  // Cộng dồn (không ghi đè): 1 HS ở nhiều lớp có thể xuất hiện tại nhiều lô.
  const map = new Map<string, number>();
  for (const r of rows) map.set(r.student_id, (map.get(r.student_id) ?? 0) + r.n);
  return map;
}

/** Đếm điểm danh theo buổi (cho cột "sĩ số/vắng" ở danh sách buổi). */
export async function countsBySession(db: DB, sessionIds: string[]): Promise<Map<string, { present: number; late: number; absent: number; excused: number; total: number }>> {
  const map = new Map<string, { present: number; late: number; absent: number; excused: number; total: number }>();
  if (sessionIds.length === 0) return map;
  const rows = await selectIn<{ session_id: string; status: string; n: number }>(
    db,
    sessionIds,
    (p) => `SELECT session_id, status, COUNT(*) AS n FROM dd_attendance WHERE session_id IN (${p}) GROUP BY session_id, status`,
  );
  for (const r of rows) {
    const c = map.get(r.session_id) ?? { present: 0, late: 0, absent: 0, excused: 0, total: 0 };
    if (r.status === "present") c.present += r.n;
    else if (r.status === "late") c.late += r.n;
    else if (r.status === "absent") c.absent += r.n;
    else if (r.status === "excused") c.excused += r.n;
    c.total += r.n;
    map.set(r.session_id, c);
  }
  return map;
}
