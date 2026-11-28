begin;
revoke truncate, references, trigger on all tables in schema public from public, anon, authenticated;
commit;
