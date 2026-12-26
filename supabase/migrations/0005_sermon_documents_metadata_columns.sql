-- Ensure sermon_documents has public metadata columns required by /api/admin/metadata-import
alter table public.sermon_documents
  add column if not exists duration_seconds integer
    check (duration_seconds is null or duration_seconds >= 0),
  add column if not exists public_source_url text;
