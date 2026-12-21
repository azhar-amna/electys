-- =============================================================================
-- Electys — Complete Realistic Sample Data Seed (Append-Only & Idempotent)
-- =============================================================================
-- Safe to run in the Supabase Dashboard SQL Editor (before OR after
-- enforce_ballot_region.sql):
--   • Preserves ALL existing rows (zero TRUNCATE / DELETE statements).
--   • Safe to re-run multiple times without creating duplicate rows.
--   • Ensures EVERY region (both your existing regions: Pakistan, Na 120,
--     NA-130, NA-129 AND the 6 seeded constituencies) has:
--       - 2 polling stations
--       - Polling staff assigned
--       - 3 competing candidates in National General Election 2026 (ACTIVE)
--       - Realistic station-level tallies in public.result
--   • References bundled ballot symbol images in public/symbols/*.jpg.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Electoral Regions (6 realistic Pakistani constituencies; keeps existing 4)
-- -----------------------------------------------------------------------------
INSERT INTO public.region (region_name, location, type)
SELECT v.region_name, v.location, v.type
FROM (
  VALUES
    ('NA-47 Islamabad-II',       'Islamabad Capital Territory',        'National Assembly'),
    ('NA-128 Lahore-XII',        'Lahore, Punjab',                     'National Assembly'),
    ('NA-242 Karachi Keamari-I', 'Karachi, Sindh',                     'National Assembly'),
    ('NA-31 Peshawar-IV',        'Peshawar, Khyber Pakhtunkhwa',       'National Assembly'),
    ('NA-263 Quetta-II',         'Quetta, Balochistan',                'National Assembly'),
    ('PP-161 Lahore-XVII',       'Lahore, Punjab',                     'Provincial Assembly'),
    ('GBLA-1 Gilgit-I',          'Gilgit, Gilgit-Baltistan',           'Provincial Assembly'),
    ('LA-28 Muzaffarabad-II',    'Muzaffarabad, Azad Jammu & Kashmir', 'Provincial Assembly')
) AS v(region_name, location, type)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.region r
  WHERE r.region_name = v.region_name
);

-- -----------------------------------------------------------------------------
-- 2. Polling Stations (ensures ALL 10 regions have at least 2 stations each)
--    (Existing region 'Pakistan' already has 'Model School' & 'Govt school'.)
-- -----------------------------------------------------------------------------
INSERT INTO public.polling_station (name, location, region_id)
SELECT v.name, v.location, r.region_id
FROM (
  VALUES
    -- Existing regions that previously had 0 polling stations
    ('Govt High School Mozang, Lahore',               'Mozang Chungi, Lahore',           'Na 120'),
    ('Islampura Civic Hall, Lahore',                  'Main Bazar Islampura, Lahore',    'Na 120'),
    ('Govt College Boys Booth, Mall Road',            'Mall Road, Lahore',               'NA-130'),
    ('Anarkali Girls High School, Lahore',            'Lower Mall, Anarkali, Lahore',    'NA-130'),
    ('Govt Boys High School, Ichhra',                 'Ferozepur Road, Ichhra, Lahore',  'NA-129'),
    ('Shadman Community Center Booth',                'Shadman Colony, Lahore',          'NA-129'),

    -- Seeded realistic constituencies (2 per constituency)
    ('Islamabad Model College for Boys, F-8/4',       'Sector F-8/4, Islamabad',         'NA-47 Islamabad-II'),
    ('Federal Govt Girls High School, G-9/2',         'Sector G-9/2, Islamabad',         'NA-47 Islamabad-II'),
    ('Govt Central Model School, Gulberg',            'Main Boulevard Gulberg, Lahore',  'NA-128 Lahore-XII'),
    ('Kinnaird Civic Community Hall, Jail Road',      'Jail Road, Lahore',               'NA-128 Lahore-XII'),
    ('Govt Boys Secondary School, Baldia Town',       'Sector 4, Baldia Town, Karachi',  'NA-242 Karachi Keamari-I'),
    ('Mauripur Civic Center Polling Booth',           'Hawksbay Road, Keamari, Karachi', 'NA-242 Karachi Keamari-I'),
    ('Govt Higher Secondary School No. 1, Saddar',    'Saddar Road, Peshawar',           'NA-31 Peshawar-IV'),
    ('Hayatabad Phase-III Community Complex',         'Phase 3, Hayatabad, Peshawar',    'NA-31 Peshawar-IV'),
    ('Govt Tameer-e-Nau Public College, Jinnah Road', 'Jinnah Road, Quetta',             'NA-263 Quetta-II'),
    ('Satellite Town Girls High School',              'Block 4, Satellite Town, Quetta', 'NA-263 Quetta-II'),
    ('Govt Islamia High School, Model Town',          'C-Block, Model Town, Lahore',     'PP-161 Lahore-XVII'),
    ('Township Sector B-1 Civic Center',              'Sector B-1, Township, Lahore',    'PP-161 Lahore-XVII'),
    ('Govt Boys High School No. 1, Gilgit',           'Jutial Road, Gilgit',             'GBLA-1 Gilgit-I'),
    ('Karakoram Civic Hall, Konodass',                'Konodass, Gilgit',                'GBLA-1 Gilgit-I'),
    ('Govt Pilot High School, Muzaffarabad',          'Chattar Domel, Muzaffarabad',     'LA-28 Muzaffarabad-II'),
    ('Neelum View Community Center Booth',            'Plate Area, Muzaffarabad',        'LA-28 Muzaffarabad-II')
) AS v(name, location, region_name)
JOIN public.region r ON r.region_name = v.region_name
WHERE NOT EXISTS (
  SELECT 1
  FROM public.polling_station ps
  WHERE ps.name = v.name
    AND ps.region_id = r.region_id
);

-- -----------------------------------------------------------------------------
-- 3. Political Parties (6 civic parties)
-- -----------------------------------------------------------------------------
INSERT INTO public.political_party (party_name, leader)
SELECT v.party_name, v.leader
FROM (
  VALUES
    ('Pakistan Civic Alliance',      'Dr. Tariq Mahmood'),
    ('National Progressive Front',   'Saira Bano Qureshi'),
    ('United Democratic Movement',   'Salman Haider Gillani'),
    ('Awami Reform Party',           'Engr. Kamran Afridi'),
    ('Green Heritage Coalition',     'Dr. Nighat Perveen'),
    ('Constitutional Justice Party', 'Justice (R) Farooq Ahmed Khan')
) AS v(party_name, leader)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.political_party p
  WHERE p.party_name = v.party_name
);

-- -----------------------------------------------------------------------------
-- 4. Election Symbols (8 civic ballot emblems pointing to /symbols/*.jpg)
-- -----------------------------------------------------------------------------
INSERT INTO public.election_symbol (symbol_name, image_url)
SELECT v.symbol_name, v.image_url
FROM (
  VALUES
    ('Scales of Justice', '/symbols/scales.jpg'),
    ('Crescent & Star',   '/symbols/crescent-star.jpg'),
    ('Torch of Progress', '/symbols/torch.jpg'),
    ('Open Book',         '/symbols/open-book.jpg'),
    ('Peace Dove',        '/symbols/peace-dove.jpg'),
    ('Cedar Tree',        '/symbols/cedar-tree.jpg'),
    ('Wheat Sheaf',       '/symbols/wheat-sheaf.jpg'),
    ('Lantern',           '/symbols/lantern.jpg')
) AS v(symbol_name, image_url)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.election_symbol s
  WHERE s.symbol_name = v.symbol_name
);

-- -----------------------------------------------------------------------------
-- 5. Elections (1 ACTIVE, 1 CLOSED, 1 DRAFT)
-- -----------------------------------------------------------------------------
INSERT INTO public.election (title, start_date, end_date, status)
SELECT 'National General Election 2026', '2026-12-10', '2026-12-25', 'ACTIVE'
WHERE NOT EXISTS (
  SELECT 1 FROM public.election WHERE title = 'National General Election 2026'
);

INSERT INTO public.election (title, start_date, end_date, status)
SELECT 'Provincial Assembly By-Elections 2026', '2026-10-01', '2026-10-15', 'CLOSED'
WHERE NOT EXISTS (
  SELECT 1 FROM public.election WHERE title = 'Provincial Assembly By-Elections 2026'
);

INSERT INTO public.election (title, start_date, end_date, status)
SELECT 'Municipal Local Bodies Election 2027', '2027-02-01', '2027-02-10', 'DRAFT'
WHERE NOT EXISTS (
  SELECT 1 FROM public.election WHERE title = 'Municipal Local Bodies Election 2027'
);

-- -----------------------------------------------------------------------------
-- 6. Candidates
--    • National General Election 2026 (ACTIVE): 3 candidates in EVERY region
--      (30 candidates across all 10 regions!).
--    • Provincial Assembly By-Elections 2026 (CLOSED): 4 candidates in PP-161.
--    • Municipal Local Bodies Election 2027 (DRAFT): 12 candidates across all
--      6 seeded constituencies (2 each).
-- -----------------------------------------------------------------------------
INSERT INTO public.candidate (
  name,
  gender,
  religion,
  party_id,
  symbol_id,
  region_id,
  election_id
)
SELECT
  v.name,
  v.gender,
  v.religion,
  p.party_id,
  s.symbol_id,
  r.region_id,
  e.election_id
FROM (
  VALUES
    -- === National General Election 2026 (ACTIVE) — 3 candidates per region ===

    -- Region: Pakistan (existing region_id=1)
    ('Dr. Salman Qureshi',       'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'Pakistan',                 'National General Election 2026'),
    ('Mehwish Hayat Gillani',    'Female', 'Islam',        'National Progressive Front',   'Open Book',         'Pakistan',                 'National General Election 2026'),
    ('Brig. (R) Nadeem Anjum',   'Male',   'Islam',        'United Democratic Movement',   'Crescent & Star',   'Pakistan',                 'National General Election 2026'),

    -- Region: Na 120 (existing region_id=2)
    ('Mian Fawad Mahmood',       'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'Na 120',                   'National General Election 2026'),
    ('Saima Riaz Butt',          'Female', 'Islam',        'Awami Reform Party',           'Torch of Progress', 'Na 120',                   'National General Election 2026'),
    ('Khwaja Kamran Rasheed',    'Male',   'Islam',        'Green Heritage Coalition',     'Cedar Tree',        'Na 120',                   'National General Election 2026'),

    -- Region: NA-130 (existing region_id=3)
    ('Sheikh Tariq Mehmood',     'Male',   'Islam',        'United Democratic Movement',   'Crescent & Star',   'NA-130',                   'National General Election 2026'),
    ('Dr. Rabia Iqbal Virk',     'Female', 'Islam',        'National Progressive Front',   'Open Book',         'NA-130',                   'National General Election 2026'),
    ('Javed Masih Gill',         'Male',   'Christianity', NULL,                           'Peace Dove',        'NA-130',                   'National General Election 2026'),

    -- Region: NA-129 (existing region_id=4)
    ('Chaudhry Asif Majeed',     'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'NA-129',                   'National General Election 2026'),
    ('Noreen Fatima Khokhar',    'Female', 'Islam',        'Constitutional Justice Party', 'Wheat Sheaf',       'NA-129',                   'National General Election 2026'),
    ('Syed Ahsan Raza Naqvi',    'Male',   'Islam',        NULL,                           'Lantern',           'NA-129',                   'National General Election 2026'),

    -- Region: NA-47 Islamabad-II
    ('Hamza Farooq Malik',       'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'NA-47 Islamabad-II',       'National General Election 2026'),
    ('Dr. Ayesha Siddiqui',      'Female', 'Islam',        'National Progressive Front',   'Open Book',         'NA-47 Islamabad-II',       'National General Election 2026'),
    ('Raza Ali Shah',            'Male',   'Islam',        'United Democratic Movement',   'Crescent & Star',   'NA-47 Islamabad-II',       'National General Election 2026'),

    -- Region: NA-128 Lahore-XII
    ('Zainab Tariq Cheema',      'Female', 'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'NA-128 Lahore-XII',        'National General Election 2026'),
    ('Mian Bilal Akram',         'Male',   'Islam',        'Awami Reform Party',           'Torch of Progress', 'NA-128 Lahore-XII',        'National General Election 2026'),
    ('Samuel Masih Bhatti',      'Male',   'Christianity', NULL,                           'Peace Dove',        'NA-128 Lahore-XII',        'National General Election 2026'),

    -- Region: NA-242 Karachi Keamari-I
    ('Farhan Ahmed Memon',       'Male',   'Islam',        'United Democratic Movement',   'Crescent & Star',   'NA-242 Karachi Keamari-I', 'National General Election 2026'),
    ('Dr. Meera Devi Lohana',    'Female', 'Hinduism',     'Green Heritage Coalition',     'Cedar Tree',        'NA-242 Karachi Keamari-I', 'National General Election 2026'),
    ('Nadia Hussain Zaidi',      'Female', 'Islam',        'National Progressive Front',   'Open Book',         'NA-242 Karachi Keamari-I', 'National General Election 2026'),

    -- Region: NA-31 Peshawar-IV (now 3 competing candidates)
    ('Arsalan Khan Khattak',     'Male',   'Islam',        'Awami Reform Party',           'Torch of Progress', 'NA-31 Peshawar-IV',        'National General Election 2026'),
    ('Sajida Bibi Afridi',       'Female', 'Islam',        'National Progressive Front',   'Open Book',         'NA-31 Peshawar-IV',        'National General Election 2026'),
    ('Dr. Waqas Bangash',        'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'NA-31 Peshawar-IV',        'National General Election 2026'),

    -- Region: NA-263 Quetta-II (now 3 competing candidates)
    ('Sardar Haroon Mengal',     'Male',   'Islam',        'Constitutional Justice Party', 'Wheat Sheaf',       'NA-263 Quetta-II',         'National General Election 2026'),
    ('Mahira Baloch',            'Female', 'Islam',        NULL,                           'Lantern',           'NA-263 Quetta-II',         'National General Election 2026'),
    ('Mirza Zafarullah Kasi',    'Male',   'Islam',        'Green Heritage Coalition',     'Cedar Tree',        'NA-263 Quetta-II',         'National General Election 2026'),

    -- Region: PP-161 Lahore-XVII (now 3 competing candidates in ACTIVE election)
    ('Chaudhry Usman Warraich',  'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'PP-161 Lahore-XVII',       'National General Election 2026'),
    ('Hina Javed Bajwa',         'Female', 'Islam',        'National Progressive Front',   'Open Book',         'PP-161 Lahore-XVII',       'National General Election 2026'),
    ('Imran Qasim Butt',         'Male',   'Islam',        'Awami Reform Party',           'Torch of Progress', 'PP-161 Lahore-XVII',       'National General Election 2026'),

    -- Region: GBLA-1 Gilgit-I (Gilgit-Baltistan)
    ('Karimullah Baig',          'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'GBLA-1 Gilgit-I',          'National General Election 2026'),
    ('Dr. Gulshan Ara Shigri',   'Female', 'Islam',        'Green Heritage Coalition',     'Cedar Tree',        'GBLA-1 Gilgit-I',          'National General Election 2026'),
    ('Wazir Haider Ali',         'Male',   'Islam',        'National Progressive Front',   'Open Book',         'GBLA-1 Gilgit-I',          'National General Election 2026'),

    -- Region: LA-28 Muzaffarabad-II (Azad Jammu & Kashmir)
    ('Sardar Tariq Masood',      'Male',   'Islam',        'United Democratic Movement',   'Crescent & Star',   'LA-28 Muzaffarabad-II',    'National General Election 2026'),
    ('Farzana Yaqoob Kazmi',     'Female', 'Islam',        'National Progressive Front',   'Open Book',         'LA-28 Muzaffarabad-II',    'National General Election 2026'),
    ('Chaudhry Rashid Mir',      'Male',   'Islam',        'Awami Reform Party',           'Torch of Progress', 'LA-28 Muzaffarabad-II',    'National General Election 2026'),

    -- === Provincial Assembly By-Elections 2026 (CLOSED — 4 candidates) ===
    ('Chaudhry Usman Warraich',  'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'PP-161 Lahore-XVII',       'Provincial Assembly By-Elections 2026'),
    ('Hina Javed Bajwa',         'Female', 'Islam',        'National Progressive Front',   'Open Book',         'PP-161 Lahore-XVII',       'Provincial Assembly By-Elections 2026'),
    ('Imran Qasim Butt',         'Male',   'Islam',        'Awami Reform Party',           'Torch of Progress', 'PP-161 Lahore-XVII',       'Provincial Assembly By-Elections 2026'),
    ('Sanaullah Gondal',         'Male',   'Islam',        NULL,                           'Lantern',           'PP-161 Lahore-XVII',       'Provincial Assembly By-Elections 2026'),

    -- === Municipal Local Bodies Election 2027 (DRAFT — 12 candidates) ===
    ('Waqar Ahmed Abbasi',       'Male',   'Islam',        'Green Heritage Coalition',     'Cedar Tree',        'NA-47 Islamabad-II',       'Municipal Local Bodies Election 2027'),
    ('Rubina Kausar Mir',        'Female', 'Islam',        'National Progressive Front',   'Open Book',         'NA-47 Islamabad-II',       'Municipal Local Bodies Election 2027'),
    ('Taimoor Hassan Dar',       'Male',   'Islam',        'United Democratic Movement',   'Crescent & Star',   'NA-128 Lahore-XII',        'Municipal Local Bodies Election 2027'),
    ('Amna Iftikhar Sheikh',     'Female', 'Islam',        'Constitutional Justice Party', 'Wheat Sheaf',       'NA-128 Lahore-XII',        'Municipal Local Bodies Election 2027'),
    ('Kashif Ali Soomro',        'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'NA-242 Karachi Keamari-I', 'Municipal Local Bodies Election 2027'),
    ('Shabnam Noorani',          'Female', 'Islam',        'Green Heritage Coalition',     'Cedar Tree',        'NA-242 Karachi Keamari-I', 'Municipal Local Bodies Election 2027'),
    ('Faisal Khan Orakzai',      'Male',   'Islam',        'Awami Reform Party',           'Torch of Progress', 'NA-31 Peshawar-IV',        'Municipal Local Bodies Election 2027'),
    ('Zoya Gul Afridi',          'Female', 'Islam',        'National Progressive Front',   'Open Book',         'NA-31 Peshawar-IV',        'Municipal Local Bodies Election 2027'),
    ('Naseer Ahmed Jamali',      'Male',   'Islam',        'Constitutional Justice Party', 'Wheat Sheaf',       'NA-263 Quetta-II',         'Municipal Local Bodies Election 2027'),
    ('Sanaullah Zehri',          'Male',   'Islam',        NULL,                           'Lantern',           'NA-263 Quetta-II',         'Municipal Local Bodies Election 2027'),
    ('Rizwan Haider Sandhu',     'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'PP-161 Lahore-XVII',       'Municipal Local Bodies Election 2027'),
    ('Fariha Saleem Mirza',      'Female', 'Islam',        'United Democratic Movement',   'Crescent & Star',   'PP-161 Lahore-XVII',       'Municipal Local Bodies Election 2027'),
    ('Nisar Hussain Hunzai',     'Male',   'Islam',        'Green Heritage Coalition',     'Cedar Tree',        'GBLA-1 Gilgit-I',          'Municipal Local Bodies Election 2027'),
    ('Samina Karim',             'Female', 'Islam',        'National Progressive Front',   'Open Book',         'GBLA-1 Gilgit-I',          'Municipal Local Bodies Election 2027'),
    ('Khawaja Farooq Ahmed',     'Male',   'Islam',        'Pakistan Civic Alliance',      'Scales of Justice', 'LA-28 Muzaffarabad-II',    'Municipal Local Bodies Election 2027'),
    ('Sadia Noreen Gillani',     'Female', 'Islam',        'Constitutional Justice Party', 'Wheat Sheaf',       'LA-28 Muzaffarabad-II',    'Municipal Local Bodies Election 2027')
) AS v(name, gender, religion, party_name, symbol_name, region_name, election_title)
JOIN public.region r ON r.region_name = v.region_name
JOIN public.election e ON e.title = v.election_title
LEFT JOIN public.political_party p ON p.party_name = v.party_name
LEFT JOIN public.election_symbol s ON s.symbol_name = v.symbol_name
WHERE NOT EXISTS (
  SELECT 1
  FROM public.candidate c
  WHERE c.name = v.name
    AND c.election_id = e.election_id
    AND c.region_id = r.region_id
);

-- -----------------------------------------------------------------------------
-- 7. Live & Final Election Tallies (public.result)
--    Every candidate in National General Election 2026 has tallies at BOTH
--    polling stations in their own constituency (60 rows + 8 closed rows).
-- -----------------------------------------------------------------------------
INSERT INTO public.result (election_id, candidate_id, station_id, total_votes)
SELECT e.election_id, c.candidate_id, ps.station_id, v.total_votes
FROM (
  VALUES
    -- === National General Election 2026 (ACTIVE) ===

    -- Pakistan (existing stations: Model School & Govt school)
    ('National General Election 2026', 'Dr. Salman Qureshi',       'Model School',                                 2410),
    ('National General Election 2026', 'Dr. Salman Qureshi',       'Govt school',                                  2180),
    ('National General Election 2026', 'Mehwish Hayat Gillani',    'Model School',                                 1980),
    ('National General Election 2026', 'Mehwish Hayat Gillani',    'Govt school',                                  2050),
    ('National General Election 2026', 'Brig. (R) Nadeem Anjum',   'Model School',                                 1420),
    ('National General Election 2026', 'Brig. (R) Nadeem Anjum',   'Govt school',                                  1310),

    -- Na 120
    ('National General Election 2026', 'Mian Fawad Mahmood',       'Govt High School Mozang, Lahore',              2860),
    ('National General Election 2026', 'Mian Fawad Mahmood',       'Islampura Civic Hall, Lahore',                 2540),
    ('National General Election 2026', 'Saima Riaz Butt',          'Govt High School Mozang, Lahore',              2190),
    ('National General Election 2026', 'Saima Riaz Butt',          'Islampura Civic Hall, Lahore',                 2310),
    ('National General Election 2026', 'Khwaja Kamran Rasheed',    'Govt High School Mozang, Lahore',              1280),
    ('National General Election 2026', 'Khwaja Kamran Rasheed',    'Islampura Civic Hall, Lahore',                 1195),

    -- NA-130
    ('National General Election 2026', 'Sheikh Tariq Mehmood',     'Govt College Boys Booth, Mall Road',           3040),
    ('National General Election 2026', 'Sheikh Tariq Mehmood',     'Anarkali Girls High School, Lahore',           2790),
    ('National General Election 2026', 'Dr. Rabia Iqbal Virk',     'Govt College Boys Booth, Mall Road',           2680),
    ('National General Election 2026', 'Dr. Rabia Iqbal Virk',     'Anarkali Girls High School, Lahore',           2890),
    ('National General Election 2026', 'Javed Masih Gill',         'Govt College Boys Booth, Mall Road',           1150),
    ('National General Election 2026', 'Javed Masih Gill',         'Anarkali Girls High School, Lahore',           1085),

    -- NA-129
    ('National General Election 2026', 'Chaudhry Asif Majeed',     'Govt Boys High School, Ichhra',                2740),
    ('National General Election 2026', 'Chaudhry Asif Majeed',     'Shadman Community Center Booth',               2610),
    ('National General Election 2026', 'Noreen Fatima Khokhar',    'Govt Boys High School, Ichhra',                2230),
    ('National General Election 2026', 'Noreen Fatima Khokhar',    'Shadman Community Center Booth',               2380),
    ('National General Election 2026', 'Syed Ahsan Raza Naqvi',    'Govt Boys High School, Ichhra',                1410),
    ('National General Election 2026', 'Syed Ahsan Raza Naqvi',    'Shadman Community Center Booth',               1290),

    -- NA-47 Islamabad-II
    ('National General Election 2026', 'Hamza Farooq Malik',       'Islamabad Model College for Boys, F-8/4',      4820),
    ('National General Election 2026', 'Hamza Farooq Malik',       'Federal Govt Girls High School, G-9/2',        3915),
    ('National General Election 2026', 'Dr. Ayesha Siddiqui',      'Islamabad Model College for Boys, F-8/4',      3640),
    ('National General Election 2026', 'Dr. Ayesha Siddiqui',      'Federal Govt Girls High School, G-9/2',        3480),
    ('National General Election 2026', 'Raza Ali Shah',            'Islamabad Model College for Boys, F-8/4',      1950),
    ('National General Election 2026', 'Raza Ali Shah',            'Federal Govt Girls High School, G-9/2',        1725),

    -- NA-128 Lahore-XII
    ('National General Election 2026', 'Zainab Tariq Cheema',      'Govt Central Model School, Gulberg',           4120),
    ('National General Election 2026', 'Zainab Tariq Cheema',      'Kinnaird Civic Community Hall, Jail Road',     3690),
    ('National General Election 2026', 'Mian Bilal Akram',         'Govt Central Model School, Gulberg',           2890),
    ('National General Election 2026', 'Mian Bilal Akram',         'Kinnaird Civic Community Hall, Jail Road',     2640),
    ('National General Election 2026', 'Samuel Masih Bhatti',      'Govt Central Model School, Gulberg',           1140),
    ('National General Election 2026', 'Samuel Masih Bhatti',      'Kinnaird Civic Community Hall, Jail Road',     1325),

    -- NA-242 Karachi Keamari-I
    ('National General Election 2026', 'Farhan Ahmed Memon',       'Govt Boys Secondary School, Baldia Town',      3180),
    ('National General Election 2026', 'Farhan Ahmed Memon',       'Mauripur Civic Center Polling Booth',          2795),
    ('National General Election 2026', 'Dr. Meera Devi Lohana',    'Govt Boys Secondary School, Baldia Town',      2310),
    ('National General Election 2026', 'Dr. Meera Devi Lohana',    'Mauripur Civic Center Polling Booth',          2560),
    ('National General Election 2026', 'Nadia Hussain Zaidi',      'Govt Boys Secondary School, Baldia Town',      1845),
    ('National General Election 2026', 'Nadia Hussain Zaidi',      'Mauripur Civic Center Polling Booth',          1690),

    -- NA-31 Peshawar-IV
    ('National General Election 2026', 'Arsalan Khan Khattak',     'Govt Higher Secondary School No. 1, Saddar',   2940),
    ('National General Election 2026', 'Arsalan Khan Khattak',     'Hayatabad Phase-III Community Complex',        2485),
    ('National General Election 2026', 'Sajida Bibi Afridi',       'Govt Higher Secondary School No. 1, Saddar',   2310),
    ('National General Election 2026', 'Sajida Bibi Afridi',       'Hayatabad Phase-III Community Complex',        2190),
    ('National General Election 2026', 'Dr. Waqas Bangash',        'Govt Higher Secondary School No. 1, Saddar',   1760),
    ('National General Election 2026', 'Dr. Waqas Bangash',        'Hayatabad Phase-III Community Complex',        1620),

    -- NA-263 Quetta-II
    ('National General Election 2026', 'Sardar Haroon Mengal',     'Govt Tameer-e-Nau Public College, Jinnah Road',2190),
    ('National General Election 2026', 'Sardar Haroon Mengal',     'Satellite Town Girls High School',             1870),
    ('National General Election 2026', 'Mahira Baloch',            'Govt Tameer-e-Nau Public College, Jinnah Road',1640),
    ('National General Election 2026', 'Mahira Baloch',            'Satellite Town Girls High School',             1520),
    ('National General Election 2026', 'Mirza Zafarullah Kasi',    'Govt Tameer-e-Nau Public College, Jinnah Road',1290),
    ('National General Election 2026', 'Mirza Zafarullah Kasi',    'Satellite Town Girls High School',             1180),

    -- PP-161 Lahore-XVII (in ACTIVE election)
    ('National General Election 2026', 'Chaudhry Usman Warraich',  'Govt Islamia High School, Model Town',         3250),
    ('National General Election 2026', 'Chaudhry Usman Warraich',  'Township Sector B-1 Civic Center',             2910),
    ('National General Election 2026', 'Hina Javed Bajwa',         'Govt Islamia High School, Model Town',         3120),
    ('National General Election 2026', 'Hina Javed Bajwa',         'Township Sector B-1 Civic Center',             2840),
    ('National General Election 2026', 'Imran Qasim Butt',         'Govt Islamia High School, Model Town',         1690),
    ('National General Election 2026', 'Imran Qasim Butt',         'Township Sector B-1 Civic Center',             1510),

    -- GBLA-1 Gilgit-I (Gilgit-Baltistan)
    ('National General Election 2026', 'Karimullah Baig',          'Govt Boys High School No. 1, Gilgit',          1840),
    ('National General Election 2026', 'Karimullah Baig',          'Karakoram Civic Hall, Konodass',               1625),
    ('National General Election 2026', 'Dr. Gulshan Ara Shigri',   'Govt Boys High School No. 1, Gilgit',          1590),
    ('National General Election 2026', 'Dr. Gulshan Ara Shigri',   'Karakoram Civic Hall, Konodass',               1480),
    ('National General Election 2026', 'Wazir Haider Ali',         'Govt Boys High School No. 1, Gilgit',          1120),
    ('National General Election 2026', 'Wazir Haider Ali',         'Karakoram Civic Hall, Konodass',               1035),

    -- LA-28 Muzaffarabad-II (Azad Jammu & Kashmir)
    ('National General Election 2026', 'Sardar Tariq Masood',      'Govt Pilot High School, Muzaffarabad',         2260),
    ('National General Election 2026', 'Sardar Tariq Masood',      'Neelum View Community Center Booth',           2040),
    ('National General Election 2026', 'Farzana Yaqoob Kazmi',     'Govt Pilot High School, Muzaffarabad',         1950),
    ('National General Election 2026', 'Farzana Yaqoob Kazmi',     'Neelum View Community Center Booth',           1875),
    ('National General Election 2026', 'Chaudhry Rashid Mir',      'Govt Pilot High School, Muzaffarabad',         1310),
    ('National General Election 2026', 'Chaudhry Rashid Mir',      'Neelum View Community Center Booth',           1190),

    -- === Provincial Assembly By-Elections 2026 (CLOSED — finalized tallies) ===
    ('Provincial Assembly By-Elections 2026', 'Hina Javed Bajwa',        'Govt Islamia High School, Model Town',   3410),
    ('Provincial Assembly By-Elections 2026', 'Hina Javed Bajwa',        'Township Sector B-1 Civic Center',       2985),
    ('Provincial Assembly By-Elections 2026', 'Chaudhry Usman Warraich', 'Govt Islamia High School, Model Town',   2875),
    ('Provincial Assembly By-Elections 2026', 'Chaudhry Usman Warraich', 'Township Sector B-1 Civic Center',       2640),
    ('Provincial Assembly By-Elections 2026', 'Imran Qasim Butt',        'Govt Islamia High School, Model Town',   1520),
    ('Provincial Assembly By-Elections 2026', 'Imran Qasim Butt',        'Township Sector B-1 Civic Center',       1390),
    ('Provincial Assembly By-Elections 2026', 'Sanaullah Gondal',        'Govt Islamia High School, Model Town',    680),
    ('Provincial Assembly By-Elections 2026', 'Sanaullah Gondal',        'Township Sector B-1 Civic Center',        545)
) AS v(election_title, candidate_name, station_name, total_votes)
JOIN public.election e ON e.title = v.election_title
JOIN public.candidate c ON c.name = v.candidate_name AND c.election_id = e.election_id
JOIN public.polling_station ps ON ps.name = v.station_name
WHERE NOT EXISTS (
  SELECT 1
  FROM public.result r
  WHERE r.election_id = e.election_id
    AND r.candidate_id = c.candidate_id
    AND r.station_id = ps.station_id
);

-- -----------------------------------------------------------------------------
-- 8. Election Staff & Polling Officers (public.employee — 22 records)
--    Covers every polling station across all 10 regions + 2 reserve staff.
-- -----------------------------------------------------------------------------
INSERT INTO public.employee (name, designation, station_id)
SELECT v.name, v.designation, ps.station_id
FROM (
  VALUES
    -- Staff for existing regions' polling stations
    ('Hafiz Muhammad Irfan',   'Presiding Officer',           'Model School'),
    ('Sumaira Pervez',         'Polling Officer',             'Govt school'),
    ('Muhammad Arif Bhatti',   'Presiding Officer',           'Govt High School Mozang, Lahore'),
    ('Rukhsana Kausar',        'Polling Officer',             'Islampura Civic Hall, Lahore'),
    ('Imtiaz Ahmed Gondal',    'Presiding Officer',           'Govt College Boys Booth, Mall Road'),
    ('Shazia Tabassum',        'Assistant Presiding Officer', 'Anarkali Girls High School, Lahore'),
    ('Khalid Mehmood Sandhu',  'Presiding Officer',           'Govt Boys High School, Ichhra'),
    ('Fozia Parveen',          'Polling Officer',             'Shadman Community Center Booth'),

    -- Staff for the 6 seeded constituencies' polling stations
    ('Tariq Mehmood Qazi',     'Presiding Officer',           'Islamabad Model College for Boys, F-8/4'),
    ('Shabana Yasmeen',        'Assistant Presiding Officer', 'Federal Govt Girls High School, G-9/2'),
    ('Muhammad Nasir Cheema',  'Presiding Officer',           'Govt Central Model School, Gulberg'),
    ('Amina Bibi Khokhar',     'Polling Officer',             'Kinnaird Civic Community Hall, Jail Road'),
    ('Syed Kamran Bukhari',    'Returning Officer',           'Govt Boys Secondary School, Baldia Town'),
    ('Farzana Shaikh',         'Polling Officer',             'Mauripur Civic Center Polling Booth'),
    ('Gulzar Ahmed Afridi',    'Presiding Officer',           'Govt Higher Secondary School No. 1, Saddar'),
    ('Saima Noor Shinwari',    'Assistant Presiding Officer', 'Hayatabad Phase-III Community Complex'),
    ('Mirza Khalid Achakzai',  'Presiding Officer',           'Govt Tameer-e-Nau Public College, Jinnah Road'),
    ('Nusrat Jahan Kakar',     'Polling Officer',             'Satellite Town Girls High School'),
    ('Zahid Iqbal Ranjha',     'Security & Support',          'Govt Islamia High School, Model Town'),
    ('Sadia Parveen Gill',     'Polling Officer',             'Township Sector B-1 Civic Center'),
    ('Ghulam Nabi Hunzai',     'Presiding Officer',           'Govt Boys High School No. 1, Gilgit'),
    ('Rubina Batool Balti',    'Polling Officer',             'Karakoram Civic Hall, Konodass'),
    ('Raja Sajjad Hussain',    'Presiding Officer',           'Govt Pilot High School, Muzaffarabad'),
    ('Tahira Shaheen Kazmi',   'Assistant Presiding Officer', 'Neelum View Community Center Booth'),

    -- Unassigned reserve pool
    ('Asadullah Khan Niazi',   'Security & Support',          NULL),
    ('Lubna Rasheed Chaudhry', 'Assistant Presiding Officer', NULL)
) AS v(name, designation, station_name)
LEFT JOIN public.polling_station ps ON ps.name = v.station_name
WHERE NOT EXISTS (
  SELECT 1
  FROM public.employee emp
  WHERE emp.name = v.name
    AND emp.designation = v.designation
);

-- -----------------------------------------------------------------------------
-- 9. Registered Voters (public.voter — 19 realistic Pakistani voters across
--    existing + seeded regions: 11 APPROVED, 5 PENDING, 3 REJECTED)
-- -----------------------------------------------------------------------------

-- Approved voters (11)
INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'saad.rehman@electys.pk', '61101-4829315-7', 'Saad Ur Rehman', 'Male', '1993-04-18',
  '+92 300 5128491', 'Islamabad Capital Territory', 'Islamabad',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '6 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  true
FROM public.region r
WHERE r.region_name = 'NA-47 Islamabad-II'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '61101-4829315-7' OR v.email = 'saad.rehman@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'hira.mansoor@electys.pk', '61101-7392041-2', 'Hira Mansoor', 'Female', '1996-09-22',
  '+92 333 5841920', 'Islamabad Capital Territory', 'Islamabad',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '5 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  false
FROM public.region r
WHERE r.region_name = 'NA-47 Islamabad-II'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '61101-7392041-2' OR v.email = 'hira.mansoor@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'usman.khalid@electys.pk', '35202-6184920-3', 'Usman Khalid Sheikh', 'Male', '1988-11-05',
  '+92 321 4982013', 'Punjab', 'Lahore',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '5 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  true
FROM public.region r
WHERE r.region_name = 'NA-128 Lahore-XII'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '35202-6184920-3' OR v.email = 'usman.khalid@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'fatima.zahra@electys.pk', '35202-8471206-8', 'Fatima Zahra Rizvi', 'Female', '1999-02-14',
  '+92 301 7742915', 'Punjab', 'Lahore',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '4 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  true
FROM public.region r
WHERE r.region_name = 'PP-161 Lahore-XVII'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '35202-8471206-8' OR v.email = 'fatima.zahra@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'danish.siddiqui@electys.pk', '42401-3918472-5', 'Danish Iqbal Siddiqui', 'Male', '1991-07-30',
  '+92 345 2198344', 'Sindh', 'Karachi',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '4 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  true
FROM public.region r
WHERE r.region_name = 'NA-242 Karachi Keamari-I'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '42401-3918472-5' OR v.email = 'danish.siddiqui@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'jawad.afridi@electys.pk', '17301-5529104-9', 'Jawad Alam Afridi', 'Male', '1985-01-19',
  '+92 312 9084521', 'Khyber Pakhtunkhwa', 'Peshawar',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '3 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  false
FROM public.region r
WHERE r.region_name = 'NA-31 Peshawar-IV'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '17301-5529104-9' OR v.email = 'jawad.afridi@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'shazia.jamali@electys.pk', '54400-2918364-6', 'Shazia Bano Jamali', 'Female', '1994-06-11',
  '+92 331 8149203', 'Balochistan', 'Quetta',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '3 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  true
FROM public.region r
WHERE r.region_name = 'NA-263 Quetta-II'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '54400-2918364-6' OR v.email = 'shazia.jamali@electys.pk'
  );

-- Approved voters covering the 4 existing regions too
INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'salman.mirza@electys.pk', '35202-3310482-1', 'Salman Tariq Mirza', 'Male', '1992-08-12',
  '+92 300 4192837', 'Punjab', 'Lahore',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '2 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  false
FROM public.region r
WHERE r.region_name = 'Na 120'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '35202-3310482-1' OR v.email = 'salman.mirza@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'ayesha.butt@electys.pk', '35202-4491820-6', 'Ayesha Nadeem Butt', 'Female', '1995-05-03',
  '+92 322 7182940', 'Punjab', 'Lahore',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '2 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  false
FROM public.region r
WHERE r.region_name = 'NA-130'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '35202-4491820-6' OR v.email = 'ayesha.butt@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'farooq.gondal@electys.pk', '35202-5582914-9', 'Farooq Ahmed Gondal', 'Male', '1987-10-25',
  '+92 301 9928371', 'Punjab', 'Lahore',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '2 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  false
FROM public.region r
WHERE r.region_name = 'NA-129'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '35202-5582914-9' OR v.email = 'farooq.gondal@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'zainab.abbasi@electys.pk', '61101-6629183-4', 'Zainab Tariq Abbasi', 'Female', '1997-01-17',
  '+92 333 6612098', 'Islamabad Capital Territory', 'Islamabad',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '2 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  false
FROM public.region r
WHERE r.region_name = 'Pakistan'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '61101-6629183-4' OR v.email = 'zainab.abbasi@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'bilal.hunzai@electys.pk', '71501-4829103-5', 'Bilal Karim Hunzai', 'Male', '1994-09-14',
  '+92 345 5512904', 'Gilgit-Baltistan', 'Gilgit',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '2 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  false
FROM public.region r
WHERE r.region_name = 'GBLA-1 Gilgit-I'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '71501-4829103-5' OR v.email = 'bilal.hunzai@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'amna.kazmi@electys.pk', '82203-6192847-2', 'Amna Tariq Kazmi', 'Female', '1996-11-08',
  '+92 331 7741902', 'Azad Jammu & Kashmir', 'Muzaffarabad',
  r.region_id, true, 'APPROVED', NULL,
  now() - interval '2 days',
  (SELECT id FROM auth.users WHERE raw_app_meta_data->>'role' = 'admin' LIMIT 1),
  false
FROM public.region r
WHERE r.region_name = 'LA-28 Muzaffarabad-II'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '82203-6192847-2' OR v.email = 'amna.kazmi@electys.pk'
  );

-- Pending voters awaiting admin review (4 completed + 1 incomplete profile)
INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'maryam.nawazish@electys.pk', '35202-9148203-4', 'Maryam Nawazish', 'Female', '2001-03-27',
  '+92 306 4412890', 'Punjab', 'Lahore',
  r.region_id, true, 'PENDING', NULL, NULL, NULL, false
FROM public.region r
WHERE r.region_name = 'NA-128 Lahore-XII'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '35202-9148203-4' OR v.email = 'maryam.nawazish@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'omar.farooq@electys.pk', '61101-2094817-1', 'Omar Farooq Kayani', 'Male', '1997-12-08',
  '+92 334 5510924', 'Islamabad Capital Territory', 'Islamabad',
  r.region_id, true, 'PENDING', NULL, NULL, NULL, false
FROM public.region r
WHERE r.region_name = 'NA-47 Islamabad-II'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '61101-2094817-1' OR v.email = 'omar.farooq@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'kiran.soomro@electys.pk', '42401-8837120-2', 'Kiran Fatima Soomro', 'Female', '2000-08-15',
  '+92 315 2894711', 'Sindh', 'Karachi',
  r.region_id, true, 'PENDING', NULL, NULL, NULL, false
FROM public.region r
WHERE r.region_name = 'NA-242 Karachi Keamari-I'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '42401-8837120-2' OR v.email = 'kiran.soomro@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'zeshan.yousafzai@electys.pk', '17301-6741928-3', 'Zeshan Yousafzai', 'Male', '1995-10-03',
  '+92 346 9123408', 'Khyber Pakhtunkhwa', 'Peshawar',
  r.region_id, true, 'PENDING', NULL, NULL, NULL, false
FROM public.region r
WHERE r.region_name = 'NA-31 Peshawar-IV'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '17301-6741928-3' OR v.email = 'zeshan.yousafzai@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'hassan.javed@electys.pk', '35202-1198432-5', NULL, NULL, NULL,
  NULL, NULL, NULL,
  NULL, false, 'PENDING', NULL, NULL, NULL, false
WHERE NOT EXISTS (
  SELECT 1 FROM public.voter v
  WHERE v.cnic = '35202-1198432-5' OR v.email = 'hassan.javed@electys.pk'
);

-- Rejected voters (3 with realistic rejection reasons)
INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'naveed.akhtar@electys.pk', '35202-7741290-1', 'Naveed Akhtar', 'Male', '1990-05-21',
  '+92 302 6618923', 'Punjab', 'Lahore',
  r.region_id, true, 'REJECTED',
  'Electoral region does not match district / residence details.',
  NULL, NULL, false
FROM public.region r
WHERE r.region_name = 'NA-47 Islamabad-II'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '35202-7741290-1' OR v.email = 'naveed.akhtar@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'sadia.malik@electys.pk', '42401-5192837-6', 'Sadia Malik', 'Female', '1998-07-09',
  '+92 322 8891204', 'Sindh', 'Karachi',
  r.region_id, true, 'REJECTED',
  'CNIC does not match the provided full name.',
  NULL, NULL, false
FROM public.region r
WHERE r.region_name = 'NA-242 Karachi Keamari-I'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '42401-5192837-6' OR v.email = 'sadia.malik@electys.pk'
  );

INSERT INTO public.voter (
  email, cnic, name, gender, dob, phone_no, province, district,
  region_id, profile_completed, approval_status, rejection_reason,
  approved_at, approved_by, has_voted
)
SELECT
  'imran.bugti@electys.pk', '54400-9823415-9', 'Imran Khan Bugti', 'Male', '1989-11-30',
  '+92 332 7104829', 'Balochistan', 'Quetta',
  r.region_id, true, 'REJECTED',
  'Date of birth or phone number could not be verified.',
  NULL, NULL, false
FROM public.region r
WHERE r.region_name = 'NA-263 Quetta-II'
  AND NOT EXISTS (
    SELECT 1 FROM public.voter v
    WHERE v.cnic = '54400-9823415-9' OR v.email = 'imran.bugti@electys.pk'
  );

-- -----------------------------------------------------------------------------
-- 10. Auto-populate region.province & voter.station_id when those columns exist
--     (works cleanly whether run before OR after add_region_province.sql and
--      enforce_ballot_region.sql)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'region'
      AND column_name  = 'province'
  ) THEN
    EXECUTE '
      UPDATE public.region
      SET province = CASE
        WHEN region_name IN (''Pakistan'', ''NA-47 Islamabad-II'')
          OR location ILIKE ''%islamabad%''
          THEN ''Islamabad Capital Territory''
        WHEN region_name IN (''Na 120'', ''NA-130'', ''NA-129'', ''NA-128 Lahore-XII'', ''PP-161 Lahore-XVII'')
          OR location ILIKE ''%punjab%''
          OR location ILIKE ''%lahore%''
          THEN ''Punjab''
        WHEN region_name IN (''NA-242 Karachi Keamari-I'')
          OR location ILIKE ''%sindh%''
          OR location ILIKE ''%karachi%''
          THEN ''Sindh''
        WHEN region_name IN (''NA-31 Peshawar-IV'')
          OR location ILIKE ''%khyber%''
          OR location ILIKE ''%peshawar%''
          THEN ''Khyber Pakhtunkhwa''
        WHEN region_name IN (''NA-263 Quetta-II'')
          OR location ILIKE ''%balochistan%''
          OR location ILIKE ''%quetta%''
          THEN ''Balochistan''
        WHEN region_name IN (''GBLA-1 Gilgit-I'')
          OR location ILIKE ''%gilgit%''
          THEN ''Gilgit-Baltistan''
        WHEN region_name IN (''LA-28 Muzaffarabad-II'')
          OR location ILIKE ''%kashmir%''
          OR location ILIKE ''%muzaffarabad%''
          THEN ''Azad Jammu & Kashmir''
        ELSE province
      END
      WHERE province IS NULL
    ';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name   = 'voter'
      AND column_name  = 'station_id'
  ) THEN
    EXECUTE '
      UPDATE public.voter v
      SET station_id = (
        SELECT ps.station_id
        FROM public.polling_station ps
        WHERE ps.region_id = v.region_id
        ORDER BY ps.station_id ASC
        LIMIT 1
      )
      WHERE v.region_id IS NOT NULL
        AND v.station_id IS NULL
        AND v.profile_completed = TRUE
    ';
  END IF;
END;
$$;

COMMIT;

-- -----------------------------------------------------------------------------
-- Coverage Check: verify every region has >= 2 stations & >= 3 active candidates
-- -----------------------------------------------------------------------------
SELECT
  r.province,
  r.region_name,
  COUNT(DISTINCT ps.station_id) AS stations,
  COUNT(DISTINCT c.candidate_id) AS active_election_candidates
FROM public.region r
LEFT JOIN public.polling_station ps ON ps.region_id = r.region_id
LEFT JOIN public.candidate c
  ON c.region_id = r.region_id
 AND c.election_id = (
   SELECT election_id
   FROM public.election
   WHERE title = 'National General Election 2026'
   LIMIT 1
 )
GROUP BY r.region_id, r.province, r.region_name
ORDER BY r.province NULLS LAST, r.region_id;
