-- Add Ariel, American Bantam and Airstream to index_make_country so it matches
-- REGION_BY_MAKE in src/lib/marketIndexes.ts (the parity test in
-- src/lib/marketIndexes.test.ts reads this file). Purely additive: the 97 rows
-- from 20261209150000_index_segments.sql are unchanged and three are added.
-- Ariel's index sales join the British segment and American Bantam's the
-- American; Airstream has no index sales today. The hourly refresh picks it up.
-- security_invoker (set in 20261210051628_harden_api_grants.sql) is restated so
-- the replace cannot drop it; grants carry over and the comment is restated.
create or replace view public.index_make_country
  with (security_invoker = true) as
  select *
  from (values
    ('Audi','German'),('BMW','German'),('Mercedes-Benz','German'),('Porsche','German'),
    ('Volkswagen','German'),('Opel','German'),('NSU','German'),('Borgward','German'),
    ('Alpina','German'),('Maybach','German'),('Smart','German'),('Trabant','German'),
    ('Alfa Romeo','Italian'),('Ferrari','Italian'),('Fiat','Italian'),('Lamborghini','Italian'),
    ('Lancia','Italian'),('Maserati','Italian'),('Abarth','Italian'),('De Tomaso','Italian'),
    ('Iso','Italian'),('Bizzarrini','Italian'),('Pagani','Italian'),('Innocenti','Italian'),
    ('Autobianchi','Italian'),
    ('Aston Martin','British'),('Jaguar','British'),('Land Rover','British'),
    ('Lotus','British'),('McLaren','British'),('MG','British'),('Triumph','British'),
    ('Austin','British'),('Austin-Healey','British'),('Bentley','British'),
    ('Rolls-Royce','British'),('Mini','British'),('Morgan','British'),('TVR','British'),
    ('Sunbeam','British'),('AC','British'),('Jensen','British'),('Allard','British'),
    ('Caterham','British'),('Noble','British'),('Bristol','British'),('Lagonda','British'),
    ('Daimler','British'),('Healey','British'),('Hillman','British'),('Riley','British'),
    ('Rover','British'),('Reliant','British'),('Vauxhall','British'),('Ariel','British'),
    ('Acura','Japanese'),('Datsun','Japanese'),('Honda','Japanese'),('Lexus','Japanese'),
    ('Mazda','Japanese'),('Mitsubishi','Japanese'),('Nissan','Japanese'),('Subaru','Japanese'),
    ('Toyota','Japanese'),('Infiniti','Japanese'),('Suzuki','Japanese'),('Isuzu','Japanese'),
    ('AMC','American'),('Buick','American'),('Cadillac','American'),('Chevrolet','American'),
    ('Chrysler','American'),('Dodge','American'),('Ford','American'),('GMC','American'),
    ('Jeep','American'),('Lincoln','American'),('Mercury','American'),('Oldsmobile','American'),
    ('Plymouth','American'),('Pontiac','American'),('Shelby','American'),
    ('Studebaker','American'),('Packard','American'),('International','American'),
    ('International Harvester','American'),('AM General','American'),('Auburn','American'),
    ('Cord','American'),('Duesenberg','American'),('Hudson','American'),('Nash','American'),
    ('DeLorean','American'),('Hummer','American'),('Tesla','American'),('Willys','American'),
    ('Ram','American'),('Saleen','American'),('American Bantam','American'),
    ('Airstream','American')
  ) as t(make, country);

comment on view public.index_make_country is
  'Make to country of origin, for the regional indexes. Mirrors REGION_BY_MAKE in src/lib/marketIndexes.ts.';
