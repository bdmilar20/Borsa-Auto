-- Decode HTML entities left in stored titles.
--
-- BaT's feeds are HTML-escaped. The ingest decoded only a hand-picked list,
-- and older rows predate even that, so 9,207 sale titles and 8 live-auction
-- titles still read "4&#215;4", "&#8220;King of the Road&#8221;", "5&#8242; bed".
-- The ingest now decodes every numeric entity and the common named ones
-- (`decodeEntities` in scripts/ingest/bat.ts); this applies the same rule to
-- the rows already stored.
--
-- Updating `title` fires trg_auctions_resolve_model, so each changed sale's
-- model and is_priced are recomputed. The three rules that look for "×" already
-- accept both the entity and the character, so no sale changes model.
--
-- The decoder is only needed for this backfill, so it is dropped at the end.

create function public.decode_html_entities(p text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_re   constant text := '&(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]{2,8});';
  v_rest text := p;
  v_out  text := '';
  v_pos  integer;
  v_ent  text;
  v_body text;
  v_cp   integer;
  v_rep  text;
begin
  if p is null then
    return null;
  end if;
  loop
    v_pos := regexp_instr(v_rest, v_re);
    exit when v_pos = 0;
    v_ent  := regexp_substr(v_rest, v_re);
    v_body := substr(v_ent, 2, length(v_ent) - 2);
    v_rep  := v_ent;  -- unknown or invalid: leave as written
    if left(v_body, 1) = '#' then
      if lower(substr(v_body, 2, 1)) = 'x' then
        v_cp := ('x' || lpad(substr(v_body, 3), 8, '0'))::bit(32)::integer;
      else
        v_cp := substr(v_body, 2)::integer;
      end if;
      if v_cp = 160 then
        v_rep := ' ';
      elsif v_cp > 0 and v_cp <= 1114111 and v_cp not between 55296 and 57343 then
        v_rep := chr(v_cp);
      end if;
    else
      v_rep := case v_body
        when 'amp' then '&'    when 'quot' then '"'   when 'apos' then ''''
        when 'lt' then '<'     when 'gt' then '>'     when 'nbsp' then ' '
        when 'ndash' then '–'  when 'mdash' then '—'  when 'lsquo' then '‘'
        when 'rsquo' then '’'  when 'ldquo' then '“'  when 'rdquo' then '”'
        when 'hellip' then '…' when 'prime' then '′'  when 'Prime' then '″'
        when 'times' then '×'  when 'deg' then '°'    when 'eacute' then 'é'
        when 'aacute' then 'á' when 'uuml' then 'ü'   when 'ouml' then 'ö'
        else v_ent
      end;
    end if;
    v_out  := v_out || substr(v_rest, 1, v_pos - 1) || v_rep;
    v_rest := substr(v_rest, v_pos + length(v_ent));
  end loop;
  return v_out || v_rest;
end
$$;

update public.auctions
set title = public.decode_html_entities(title)
where title ~ '&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);'
  and public.decode_html_entities(title) is distinct from title;

update public.live_auctions
set title   = public.decode_html_entities(title),
    excerpt = public.decode_html_entities(excerpt)
where title ~ '&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);'
   or excerpt ~ '&(#[xX]?[0-9a-fA-F]+|[a-zA-Z]+);';

drop function public.decode_html_entities(text);
