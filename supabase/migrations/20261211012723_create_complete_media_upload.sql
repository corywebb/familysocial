-- M3: an uploader marks their image upload finished. Status and size come from
-- the stored object, never from the client.
create function public.complete_media_upload(p_media_id uuid)
returns table (status text, bytes bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_media public.media%rowtype;
  v_size bigint;
begin
  select * into v_media from public.media m where m.id = p_media_id for update;
  if not found
     or v_media.uploader_id is distinct from auth.uid()
     or not public.is_group_member(v_media.group_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select (o.metadata ->> 'size')::bigint into v_size
  from storage.objects o
  where o.bucket_id = 'media' and o.name = v_media.storage_path;
  if v_size is null then
    raise exception 'not_uploaded' using errcode = 'P0001';
  end if;

  update public.media m
  set status = 'ready', bytes = v_size
  where m.id = p_media_id and m.kind = 'image';

  return query select m.status, m.bytes from public.media m where m.id = p_media_id;
end;
$$;

revoke execute on function public.complete_media_upload(uuid) from public, anon;
grant execute on function public.complete_media_upload(uuid) to authenticated;
