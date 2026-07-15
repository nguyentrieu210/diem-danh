-- 0003_completion.sql — PHA 5 hoàn thiện: ảnh đại diện (R2). CHẠY 1 LẦN.
ALTER TABLE dd_students ADD COLUMN avatar_key TEXT;
ALTER TABLE dd_users ADD COLUMN avatar_key TEXT;
