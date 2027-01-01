-- Preview branch only. Provision nino_sync_api through Neon Management as read_write, no_login=true, schemas=[public] first.
DO $nino$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='nino_sync_api' AND rolcanlogin=false AND rolsuper=false AND rolbypassrls=false) THEN
    RAISE EXCEPTION 'nino_sync_api must exist as NOLOGIN, NOSUPERUSER, NOBYPASSRLS';
  END IF;
END
$nino$;
GRANT USAGE ON SCHEMA public TO nino_sync_api;
GRANT SELECT, INSERT, UPDATE ON public.nino_sync_items TO nino_sync_api;
REVOKE DELETE ON public.nino_sync_items FROM nino_sync_api;
GRANT nino_sync_api TO nino_owner;
