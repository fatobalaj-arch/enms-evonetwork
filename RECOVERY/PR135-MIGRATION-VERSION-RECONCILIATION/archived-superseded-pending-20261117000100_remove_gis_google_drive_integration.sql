-- Retire the unused map/GIS Google Drive integration.
-- Both tables were verified empty in production before removal.
drop table if exists public.evo_google_drive_sync_state;
drop table if exists public.evo_google_drive_connections;
