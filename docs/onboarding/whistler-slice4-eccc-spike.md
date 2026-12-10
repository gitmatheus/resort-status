# Whistler slice 4: ECCC weather spike (HRDPS via GeoMet)

Date: 2026-12-10 ~01:20-01:50 UTC (2026-12-09 evening PT). 52 requests, UA `resortstatus/1.0 (+https://resortstatus.com)`, sent one at a time (no parallel bursts). Labels: **[V]** verified by a real request or a file read in this spike, **[I]** inferred. Code paths are under `is-stevens-open/src/` (branch `fix/vail-page-feed`, read-only). No code was written and nothing was committed. Raw responses are in the session scratchpad, not in the repo.

Points used: village 50.115,-122.949 (675 m); mid/Roundhouse 50.06,-122.95 (1850 m); peak 50.059,-122.957 (Whistler Peak, about 2200 m; the coordinate is mine [I]).

## 1. Verdict

**Feasible with caveats.** Recommendation: build an ECCC mode for the 7-day elevation forecast on **GeoMet WCS GetCoverage**: one small fixed bbox returns all 3 points per request. Use HRDPS 2.5 km for 0-48 h, RDPS 10 km for 48-84 h and GDPS 15 km for 84-168 h. Refresh in the background only when a new model run appears, and have the request path read the cache only.

- **No point time-series API exists [V].** GeoMet gives one layer at one valid time per request. WMS GetFeatureInfo refuses several layers (`InvalidLayersParameter`) and a time range (date format error). WCS refuses a time subset ("Time values for subsets are not supported"). The only OGC API process (`raster-drill`) is GeoMet-Climate only: an HRDPS layer gives 400. `api.weather.gc.ca/collections` (104 collections) has no NWP grids.
- **Request cost:** about 400 requests for a cold build and about 1,000-1,250 a day in steady state (section 3). That is heavy but workable from a background job. It should not run on user requests.
- **Elevation:** all three model families put the mid and peak points in one cell about 1,420 m high (HRDPS 1414 m, RDPS 1431 m, GDPS 1426 m) [V]. Model temperature, snow phase and alpine precipitation therefore need our own elevation method (section 4).
- **Freezing level:** there is no direct freezing-level or 0 °C isotherm layer on GeoMet [V; 6,123 coverage ids searched]. Compute it from the temperature profile. The WEonG `SnowLevelHeight` layer exists but returned the sentinel `-2` during snowfall [V].
- **The other sources still work [V]:** SWOB (Nesters, Callaghan), weather-alerts by bbox, citypage bc-86, BC ASWS CSV and RDPA. Details and corrections are in section 2.
- **Licence:** the ECCC End-use Licence **v2.1.1 (August 2026)** explicitly allows commercial use [V]. Alerts must not be altered [V]. OGL-BC covers ASWS [V]. Attribution text is in section 2.7.

## 2. Per-source findings

### 2.1 GeoMet model layers (base URL `https://geo.weather.gc.ca/geomet`)

Discovery: WCS `?service=WCS&version=2.0.1&request=GetCapabilities` returned 200 in 7.3 s (1.19 MB, 29 KB gzipped) with 6,123 coverage ids, 1,289 of them HRDPS/RDPS/GDPS [V]. WMS layer names equal WCS coverage ids [V]. WMS GetCapabilities with `&layer=<one layer>` takes about 0.3-0.6 s and about 18 KB [V]. Asking for a group name such as `layer=HRDPS` gives "Layer not available" [V].

| Need | HRDPS 2.5 km | RDPS 10 km | GDPS 15 km | Units / sample (valid 2026-12-10T21Z, mid cell) |
|---|---|---|---|---|
| 3 h precipitation | `HRDPS.CONTINENTAL.DIAG_PR_PT3H` | `RDPS_10km_Precip-Accum3h` | `GDPS_15km_Precip-Accum3h` | mm; HRDPS 6.69, GDPS 7.57 [V] |
| 3 h snow (liquid equivalent) | `HRDPS.CONTINENTAL.DIAG_SN_PT3H` | `RDPS_10km_Snow-Accum3h` | `GDPS_15km_Snow-Accum3h` | mm SWE, not depth; HRDPS 6.68, RDPS 7.75 [V] |
| 2 m temperature | `HRDPS.CONTINENTAL_TT` | `RDPS_10km_AirTemp_2m` | `GDPS_15km_AirTemp_2m` | °C; HRDPS -0.40 [V] |
| Temperature at 800 / 750 hPa | `HRDPS.CONTINENTAL.PRES_TT.800` / `.750` | `RDPS_10km_AirTemp_800mb` / `_750mb` | `GDPS_15km_AirTemp_800mb` / `_750mb` | °C; HRDPS -3.73 / -7.35 [V] |
| Geopotential height at 800 hPa | `HRDPS.CONTINENTAL.PRES_GZ.800` | `RDPS_10km_GeopotentialHeight_800mb` | `GDPS_15km_GeopotentialHeight_800mb` | gpm; HRDPS 1814.6 [V] |
| 10 m wind speed (+ direction `_WD` / `WindDir`) | `HRDPS.CONTINENTAL_WSPD` | `RDPS_10km_WindSpeed_10m` | `GDPS_15km_WindSpeed_10m` | **m/s**; HRDPS 2.14 [V] |
| Wind at 750 hPa (alpine) | `HRDPS.CONTINENTAL.PRES_WSPD.750` | `RDPS_10km_WindSpeed_750mb` | `GDPS_15km_WindSpeed_750mb` | names [V], no value sampled |
| Cloud | `HRDPS.CONTINENTAL_NT` | `RDPS_10km_TotalCloudCover` | `GDPS_15km_TotalCloudCover` | names [V], units not checked [I] |
| Model terrain (static) | `HRDPS-WEonG_2.5km_Orography` | `RDPS-WEonG_10km_Orography` | `GDPS-WEonG_15km_Orography` | m: village cell 920, mid/peak cell 1414; RDPS 1431; GDPS 1426 [V] |
| Snow level (optional) | `HRDPS-WEonG_2.5km_SnowLevelHeight` | `RDPS-WEonG_10km_...` | `GDPS-WEonG_15km_...` | m; value `-2` (sentinel) during snow [V] |
| Ready-made wind chill (cell height) | (none at the surface) | `RDPS_10km_WindChill` | `GDPS_15km_WindChill` | °C; RDPS -0.76 [V] |

Also present [V]: precipitation type (`*_PrecipType-Significant3h`, `HRDPS.CONTINENTAL.DIAG_PTYPE`), freezing rain and ice pellets, `SnowDepth`, and full WEonG sets (`SkyState`, which read 9; `DominantPrecipType`; `SolidSnowCondAmt`; `WindGust`). Naming is mixed: HRDPS uses the old `HRDPS.CONTINENTAL_*` style and RDPS/GDPS the new `RDPS_10km_*` style [V]. Expect renames [I].

Time dimensions (WMS GetCapabilities, about 01:30Z) [V]:

| Model | Latest run (`reference_time` default) | Valid times | Runs kept |
|---|---|---|---|
| HRDPS | 2026-12-09T18Z | 18Z to 2026-12-11T18Z, PT1H (+48 h) | 06Z Dec 8 to 18Z Dec 9, every 6 h |
| RDPS | 18Z | to 2026-12-13T06Z (+84 h), 1 h; `Snow-Accum3h` 3 h | same |
| GDPS | 12Z | 15km raw: to 2026-12-16T12Z (**+168 h**, 3 h after +84). WEonG: only to +144 h | 00Z Dec 8 to 12Z Dec 9, every 12 h |

`DIM_REFERENCE_TIME=<run>` pins a run: 12Z and 18Z gave different grids for the same valid time [V]. So past hours of today can be filled from an older run, and one build stays consistent within a run.

Access methods compared [V]:

| Method | Result | Latency |
|---|---|---|
| WMS GetFeatureInfo (`info_format=application/json`, `time=`) | One value: the nearest native cell with coordinates, `title_en` (with units), `dim_reference_time`. One layer and one time only | 0.40-2.9 s |
| **WCS 2.0.1 GetCoverage** `subsettingCRS=EPSG:4326&subset=x(-123.0,-122.88)&subset=y(50.03,50.14)&TIME=...&format=image/tiff` | A 3×3 grid at 0.04° covering all 3 points. Cell values match the native GetFeatureInfo cells (orography 920/1414) [V]. TIFF is 442 B single-part; `image/x-aaigrid` is multipart MIME | 0.53-0.76 s |
| OGC API `processes/raster-drill` | 400 for HRDPS (climate layers only) | 2.5 s |
| OGC API `prognos-{hrdps,rdps,gdps}-realtime` | Station post-processed **AirTemp only**, 0-48 h, at VOC/CWAE Whistler 659 m, VOD Callaghan 884 m and BC forest stations. No alpine | 0.3-1.3 s |
| MSC Datamart GRIB2 | Not tried: whole-domain files per variable per hour, plus GRIB decoding [I] | — |

### 2.2 SWOB realtime: `https://api.weather.gc.ca/collections/swob-realtime/items?f=json&limit=1&sortby=-date_tm-value&msc_id-value={id}`

- **1100875 WHISTLER - NESTERS** [V] (0.61 s):
  - Fields: `date_tm-value` 2026-12-10T01:44Z, `air_temp` 2.5 °C, `rel_hum` 98, `pcpn_amt_pst1hr` 1.8 mm, `rnfl_amt_pst1hr` 1.6 mm, `snw_dpth` **0 cm** (the onboarding doc's `-1` sentinel is not present now; handle both), `avg_snw_dpth_pst5mts` 0. Geometry `[-122.9546, 50.1289, 661.8]`, `tc_id` VOC.
  - **No 10 m wind** [V]. Only `avg_wnd_spd_pcpn_gag_pst10mts` (gauge-height wind), which is not usable for the tile.
- **1101300 CALLAGHAN VALLEY** [V] (0.64 s):
  - Fields: hourly, 01:00Z, `air_temp` 0.2 °C, `avg_wnd_spd_10m_pst10mts` 0.6 **km/h**, `avg_wnd_dir_10m_pst10mts` 346, `max_wnd_spd_10m_pst1hr` 3.5, `pcpn_amt_pst24hrs` 20.4 mm.
  - `snw_dpth` null but `avg_snw_dpth_pst5mts` 7 cm. Geometry 887.4 m, 14 km west of the village.

### 2.3 Weather alerts: `https://api.weather.gc.ca/collections/weather-alerts/items?f=json&bbox=-123.3,49.6,-122.6,50.4`

- 200, 0.49 s, `numberMatched` 3 [V]: yellow `rainfall warning` (`alert_code` RFW, `status_en` continued) for `feature_name_en` Howe Sound, Sea to Sky - Squamish to Whistler, and Whistler.
- Feature `id` = `742145231160876009202612080502_fea1-2325`: an alert id plus a zone id, so **deduplicate on the prefix** [V].
- Fields [V]: `alert_name_en`, `alert_short_name_en` ("Rainfall"), `alert_type` (warning), `risk_colour_en`, `confidence_en` High, `impact_en` Moderate, `publication_datetime`, `validity_datetime`, `expiration_datetime`, `event_end_datetime` (2026-12-10T18Z), `alert_text_en` (What/When/Where/Additional Information), `province`, Polygon geometry.
- **No URL field** [V]. Take the link from citypage `warnings[].url` (2.4).

### 2.4 Citypage: `https://api.weather.gc.ca/collections/citypageweather-realtime/items/bc-86?f=json`

- 200, 0.44 s, 35 KB, `lastUpdated` 2026-12-10T01:07:56Z [V].
- `currentConditions`: temperature 2.4 °C at station `wae` Whistler (50.13N 122.95W), plus `iconCode`, dewpoint, pressure, RH. **No wind** in current conditions at this time [V].
- `forecastGroup.forecasts`: 12 periods. Example: "Tonight: Rain. Amount 20 to 30 mm. Wind becoming southeast 30 km/h gusting to 50 before morning. Temperature steady near plus 4." [V]
- `hourlyForecastGroup`: 24 hours (condition, iconCode, `lop` 80 %, temperature, wind) [V].
- `warnings[0]`: "YELLOW WARNING - RAINFALL", url `https://weather.gc.ca/warnings/report_e.html?bc39#742145231160876009202612080502` [V]. The anchor matches the alerts id prefix.

### 2.5 BC ASWS: `https://www.env.gov.bc.ca/wsd/data_searches/snow/asws/data/SD.csv`

- 200, 0.63 s, **927 KB** (all 142 stations), `Last-Modified` 00:14:47 GMT, header `DATE(UTC)`, hourly rows from 2026-10-01 [V].
- **3A20P Callaghan Creek:** latest non-empty value 27 cm at 2026-12-09 22:00 UTC (23:00 and 00:00 blank). Net depth change: 24 h **+10 cm**, 48 h +8 cm, 72 h +8 cm. Summing positive hourly steps gives 19 cm because of ±1 cm sensor noise, so use the net change [V].
- **3A25P Squamish River Upper:** jumps 3 → blank → 57 cm within 3 h [V]. Unusable without filtering.
- The SW, PC and TA files were not fetched this time (verified on 2026-12-09 per the onboarding doc §4).

### 2.6 RDPA 24 h (context, water not snow)

WMS GetFeatureInfo `RDPA.24F_PR` at the village returned **13.94 mm**, "(archive)", valid 2026-12-09T12Z, cell (-122.916, 50.084) [V].

### 2.7 Licences and the attribution we must show

- **ECCC Data Servers End-use Licence v2.1.1, August 2026** ([page](https://eccc-msc.github.io/open-data/licence/readme_en/)) [V]:
  - Use: "worldwide, royalty-free … including for commercial purposes".
  - Required: "Acknowledge the source … provide a link to this licence". The example statement is **"Data Source: Environment and Climate Change Canada"**. The fallback for several providers is "Contains information licenced under the Data Server End-use Licence of Environment and Climate Change Canada."
  - Alerts: "reproduced in such a way that there is no alteration of the content or intent of the alert".
  - Non-endorsement: we must not suggest official status.
- **OGL-BC** ([page](https://www2.gov.bc.ca/gov/content/data/policy-standards/data-policies/open-data/open-government-licence-bc); the old URL redirects) [V]: acknowledge the source with the provider's statement and link the licence. Fallback: **"Contains information licensed under the Open Government Licence – British Columbia."**
- Proposed footer and modal text [I]:
  - "Weather data: Environment and Climate Change Canada (HRDPS/RDPS/GDPS models, SWOB, alerts), [ECCC licence]. Snow pillow data: BC River Forecast Centre, Open Government Licence – British Columbia. Mid/peak values are model estimates adjusted for elevation by resortstatus.com."
  - The word "adjusted" covers the licence's note on modified data.

## 3. Access method chosen and request budget

**Method:**
- WCS 2.0.1 GetCoverage, `format=image/tiff`, fixed bbox `x(-123.00,-122.88) y(50.03,50.14)`, `TIME=<valid>` and `DIM_REFERENCE_TIME=<run>`.
- Parse with the existing `geotiff` dependency (`package.json:40`, already used at `fetchers/snowfall/nohrsc/nohrsc.ts:30`).
- Map each point to a fixed cell: village is row 0 col 1; mid and peak are row 2 col 1 [V for HRDPS]. Store the cell indexes per model in config and add a startup test that checks them against the orography values.

**Core layers per valid time: 8.** Precipitation 3 h, T 2 m, T 800, T 750, GZ 800, wind at 10 m, wind at 750 hPa, cloud. Optional: snow 3 h SWE as a phase cross-check (9). Orography is fetched once per model and is static.

| Segment | Model | Steps (3 h) | Requests (8 layers) | Refresh |
|---|---|---|---|---|
| now → +48 h | HRDPS (latest run) | ~14-16 | ~112-128 | every new run, 4×/day |
| +48 → +84 h | RDPS | 12 | 96 | 4×/day (2×/day is enough [I]) |
| +84 h → end of day 7 PT (about +150-168 h) | GDPS | ~25-28 | ~200-224 | 2×/day (00Z, 12Z) |
| **Cold build** | | ~51-56 | **~408-448** | |

- **Steady state:**
  - (HRDPS + RDPS ≈ 208) × 4 + GDPS 200 × 2 ≈ **1,230 requests/day**.
  - Lean option: GDPS at 6 h steps, and in GDPS no GZ and no 750 wind. That is ≈ **990/day**.
  - Run detection adds about 3 tiny GetCapabilities calls per check. Check only around the expected run times, about 12-20 a day.
- **Wall time:** at concurrency 4 and about 0.6 s per call, a cold build takes about 60-80 s [I]. Because of that it must be a background job. `core/status-service.ts:424-440` races the forecast against `TIMEOUT_NOAA_MS` = 5 s (`core/config.ts:934-935`).
- **Other sources per refresh:**
  - SWOB: 2 calls every 10 min (TTL 10 min; stale after `OBSERVATION_STALE_THRESHOLD_MS` = 2 h, `config.ts:1009`).
  - Alerts: 1 call every 5-10 min. NWS uses 20 min (`config.ts:632`), but ECCC alerts are short-lived.
  - Citypage: 1 call every 30 min.
  - ASWS SD.csv: 1 call per hour with `If-Modified-Since`.
  - RDPA: 1 call every 6 h.
  - Total about 450-500 a day [I].

**Cache:**
- Keep one completed build per resort, keyed by the run ids used (HRDPS/RDPS/GDPS).
- Swap a segment in only after all its layers succeeded. Otherwise keep the previous run's values for those valid times.
- `isFresh` = the HRDPS segment is from the latest or previous run. `isStaleFallback` = the newest data is more than about 18 h old.
- Fill hours of today that have passed from an older retained run with `DIM_REFERENCE_TIME` (runs are kept 2 days [V]).

## 4. Elevation method

**Recommendation:**
- **Mid/peak temperature:** interpolate linearly in height between 800 and 750 hPa, with each level's height from `GZ.800` plus the hypsometric thickness to 750. These are free-air temperatures; exposed alpine terrain tracks free air better than a 2 m value from a 1,414 m cell, and this captures valley inversions that a fixed lapse rate misses.
- **Base temperature:** 2 m temperature at the village cell (920 m), adjusted to 675 m with 6.5 °C/km. Optional: blend with PROGNOS at VOC (659 m).
- **Phase per elevation:** from the elevation's temperature. Snow fraction is 1 at ≤ 0 °C and 0 at ≥ 2 °C, linear between [I].
  - Snow depth = precipitation × snow fraction × SLR. Reuse the existing SLR defaults (`core/resorts/snowfall/types.ts:104-109`): 15 at ≤ 28 °F, 12 typical, 8 at ≥ 33 °F.
  - Precipitation comes from the 1,414 m cell for both mid and peak. There is no orographic uplift above it, so alpine totals are a **lower estimate** [I].
- **Freezing level:** the 0 °C crossing of the profile (2 m at model terrain → 800 → 750 hPa).
- **Wind chill:** the Environment Canada / NWS formula 13.12 + 0.6215T − 11.37V^0.16 + 0.3965TV^0.16 (V in km/h, applied when T ≤ 10 °C and V ≥ 4.8). Base uses 10 m wind; mid and peak use 750 hPa wind, damped (factor for the owner to confirm) [I].

Sample: HRDPS 18Z run, valid 2026-12-10T21Z (13:00 PT Thursday, during the atmospheric river):

| | Village 675 m | Mid 1850 m | Peak 2200 m |
|---|---|---|---|
| HRDPS cell (lon, lat) / terrain | (-122.933, 50.122) / 920 m [V] | (-122.956, 50.052) / 1414 m [V] | same cell as mid [V] |
| Raw 2 m T | 2.73 °C [V] | -0.40 °C [V] | -0.40 °C [V] |
| Lapse rate 6.5 °C/km from the cell | 4.3 °C [I] | -3.2 °C [I] | -5.5 °C [I] |
| Pressure levels (800: -3.73 °C at 1815 gpm [V]; 750: -7.35 °C [V] at ≈2320 m [I]) | n/a (below 800 hPa) | **-4.0 °C** [I] | **-6.5 °C** [I] |
| 3 h precipitation / snow SWE at the cell | — | 6.69 / 6.68 mm [V] | same |
| Phase and snow (SLR 15) | rain [I] | ≈10 cm in 3 h [I] | ≈10 cm [I] |
| Freezing level | ≈1,350 m (from the two 2 m cells) [I] | | |
| Chill (10 m wind 7.7 km/h [V]) | — | -7.3 °C [I] | — |

The two temperature methods differ by 0.8-1.0 °C here. They will differ more under winter inversions [I]. Validate both against the Roundhouse manual station (MSC 1108906, 1-3 days late) during the shadow week.

## 5. Type mapping (so the UI renders unchanged)

### 5.1 7-day elevation forecast: the new ECCC mode

- **Today:**
  - `services/elevation-forecast/service.ts:80-99` returns null when NWS fails (`:91`).
  - `ElevationIntervals` and `ElevationForecastProvider` already exist but are unused (`services/elevation-forecast/types.ts:72-92`).
- **New code:**
  - `fetchers/forecast/eccc/geomet-coverage.ts`: one WCS call → 3×3 grid, with a timeout, `User-Agent` and kill switch.
  - `fetchers/forecast/eccc/eccc-elevation-forecast.ts`: segments, run detection, elevation method. Returns `ElevationIntervals` per `ElevationKey` (`core/types.ts:226`) in metric units: temperature and chill °C; snow depth mm and precipitation mm, as 3 h intervals.
- **Builder:** move the generic part of `buildNoaaElevationDetailsByDate` / `buildDetailsRows` (`fetchers/forecast/noaa/noaa-elevation-forecast.ts:489-607`) into a shared builder that takes intervals and gives `ElevationDetails` (`core/types.ts:255-271`). Its buckets match the AM/PM/Night and 3 h columns (`:336-349`, duplicated at `service.ts:47-60`).
  - `days[]` (`ElevationDay`, imperial, `core/types.ts:218-224`) = sums and extremes of the summary buckets, the way `recomputeDailyTotals` does it (`service.ts:333-365`).
- **Service:** add a mode: `fetchElevationForecast7Day(resortKey, points, { provider: "eccc", eccc: {...} })`. It skips NWS and Open-Meteo and reads the background cache.
  - Wire it at `resorts/whistler-blackcomb/providers/index.ts:42`.
  - Bucket times use `getPTTimeOffsetMinutes` (`helpers/timezone.ts:232`). Vancouver equals Los Angeles, so this is fine.
- **Type changes:**
  - Widen `source: "NOAA_NWS_GRIDPOINTS"` (`core/types.ts:278`) to add `"ECCC_GEOMET"`.
  - Widen `meta.sourceName` (`core/types.ts:269`) to add `"ECCC"`.
  - `meta.updatedAtIso` = the HRDPS run time.
- **Rows** (`helpers/ui-tiles/elevation-forecast.ts:255-299`):
  - `snow` = snow depth mm.
  - `liquid` = total precipitation mm, for NWS parity (see open questions).
  - `max`/`min` = interval extremes.
  - `chill` = computed.
  - There is **no wind row** in the grid; wind only feeds chill.
- **Columns:** `weatherCode` must be a short-forecast string, the same vocabulary as `wmoCodeToShortForecast` (`fetchers/forecast/meteo/open-meteo-elevation.ts:189`). Derive it from precipitation, snow fraction and cloud ("Snow", "Rain And Snow", "Rain", "Cloudy", "Mostly Cloudy", "Partly Cloudy", "Sunny"/"Clear" by `isDaytime`).
- **UI text:** `helpers/ui-tiles/elevation-forecast.ts:554` hard-codes "NOAA elevation forecast data unavailable"; make it provider-neutral. The disclaimer link already reads the WB config (`resorts/whistler-blackcomb/config/resort-config.ts:28-30`, Environment Canada).

### 5.2 Current weather (station + tile)

- **`WeatherStationData.current`** (`core/types.ts:181-195`):
  - From Nesters: `stationId` "1100875", name, lat/lon, elevation 661.8 m, `tempC`/`tempF`, `timestamp` = `date_tm-value`, and `isStale`.
  - `windSpeed`/`windDirection` from Callaghan 1101300. It must be a string like `"N mph"`, because `parseWindSpeedKph` only matches `mph` (`services/weather/service.ts:40-52`). Convert km/h to mph and degrees to compass points.
  - `humidity` = `rel_hum`.
- **`.forecast.periods`:** citypage `forecastGroup.forecasts` (name, `textSummary` → detailed, `abbreviatedForecast.textSummary` → short, temperatures, wind text). This also feeds the station-forecast fallback modal (`elevation-forecast.ts:640-700`).
- **`.freezingLevel`** (`core/types.ts:213`): the profile 0 °C height from section 4, for the current or next hour. It feeds the advisor (`services/weather/service.ts:309`).
- **Base/mid/peak tile:** this is `SnowForecast` (`fetchers/forecast/opensnow/snow-forecast.ts:92-121`) through `ForecastProvider.fetchForecast` (`core/resorts/providers/types.ts:22-24`), which is "unavailable" today (`providers/index.ts:25-27`).
  - Base: `currentTempF` = Nesters observation.
  - Mid/peak: the ECCC model value at the nearest hour (no live alpine station exists).
  - `highTempF`/`lowTempF` from the ECCC `days[0]`.
  - `weatherShortDescription` from the citypage hourly condition (base) or the bucket `weatherCode` (mid/peak).
  - Wind: Callaghan (base), 750 hPa model (mid/peak).
  - `snowDepth` comes from the Vail snow report through the existing merge (`core/status-service.ts:483-487`).
  - `source` "Environment Canada (ECCC)".

### 5.3 Alerts → `WeatherAlertsResult` (`core/types.ts:299-325`)

- **Selection:** keep `feature_name_en` ∈ {"Whistler", "Sea to Sky - Squamish to Whistler"}, deduplicate on the id prefix, and drop ended statuses [I: value names].
- **Field mapping:**
  - `id` = prefix; `event` = `alert_name_en` in title case; `headline` = "Yellow Warning - Rainfall".
  - `description` = `alert_text_en` **verbatim** (licence); `instruction` omitted.
  - `severity` from the colour: yellow → Moderate, orange → Severe, red → Extreme [I]. `certainty` = `confidence_en`; `areaDesc` = the zone names.
  - `sent`/`effective`/`expires`/`ends` = publication/validity/expiration/event_end; `webUrl` = citypage warnings URL (fallback `https://weather.gc.ca/warnings/report_e.html?bc39`).
- **Type change:** widen `source: "NWS"` (`:318`) to `"NWS" | "ECCC"`. `sourceUrl` = the bbox URL; `point` = the village.
- **Wiring:** `AlertsProvider` (`core/resorts/providers/types.ts:30-32`) at `providers/index.ts:31`.

### 5.4 `weather-ca` snowfall

- **72 h analysis:** fill the stub at `fetchers/snowfall/recent-snowfall.ts:26` (slot type `core/resorts/snowfall/types.ts:61-81`). Return `NohrscSnowfall72h` (`core/types.ts:390-413`):
  - `analysisEndTimeUtc` = the latest non-empty ASWS hour; `fileUrl` = the SD.csv URL; `cycleHourUtc` = its hour.
  - `midSnowfallIn` = the Callaghan 72 h net depth change, clamped at 0 and with a 2 cm noise floor.
  - `base`/`upperSnowfallIn` = null: there is no pillow at those elevations, so leave them empty rather than invent values.
  - RDPA 24 h is shown as context only (it is water).
  - Settings: add `stationId: "3A20P"` (the field already exists in `RegionalSnowfallAnalysisSettings`). Set it in `resorts/whistler-blackcomb/snowfall/snowfall-provider.ts:6-13`.
- **24/48 h:** stays on the Vail resort report (onboarding §4 row 2).
- **Intervals (optional):** a new key `"bc-asws"` in `SnowfallIntervalsProviderKey` (`types.ts:112`) that returns `RecentSnowIntervals` (`types.ts:32-49`) with `seriesHourly.snowDepthInches` from the CSV.

### 5.5 Failure modes and no-data states

- **Model run late or missing:** use the previous run for that segment.
- **HRDPS down:** RDPS covers 0-84 h. Label it "RDPS" in `meta`.
- **GDPS down:** days 5-7 are null cells, which render as empty.
- **Everything down:** the service returns null. The modal falls back to the citypage periods (`renderStationForecastForModal`), then to `renderForecastUnavailableForModal` (`elevation-forecast.ts:620`).
- **Sentinels:**
  - Treat SnowLevelHeight `-2`, SWOB `snw_dpth` -1 or null, ASWS blank cells and GeoTIFF nodata as null, never 0.
  - SWOB wind missing: show "No data" for wind; do not use Nesters gauge wind.
  - Alerts call fails: same-day stale fallback, as with NWS (`fetchers/forecast/nws/nws-alerts.ts`).

## 6. Risks

1. **Volume:** about 1,000-1,250 GeoMet calls a day. I found no published rate limit [I]. A throttle or block would break the forecast. Mitigate: run-change detection, concurrency ≤ 4, backoff on 429/5xx, per-source kill switch, and ask MSC first.
2. **Mid and peak share one 1,414 m model cell [V].** Alpine precipitation is likely underestimated and the split between the two depends on our method. Label mid/peak "model estimate". Validate in the shadow week.
3. **Seams at +48 h and +84 h:** the resolution jumps (2.5 → 10 → 15 km) can produce visible steps between day 2 and day 4 [I].
4. **Horizon:** GDPS on GeoMet ends at +168 h [V]. With a late 12Z run, the day-7 night could be partial [I].
5. **Layer renames:** the mixed naming suggests HRDPS will move to `HRDPS_2.5km_*` [I]. Keep names in config and check them at startup with a single-layer GetCapabilities.
6. **WCS resampling:** the 0.04° output grid depends on the bbox [V]. A changed bbox can move a point to another cell. Fix the bbox and test the cell orography.
7. **Units:** wind is m/s in GeoMet and km/h in SWOB; snow is SWE mm; geopotential is gpm [V]. Unit mistakes are easy; test them.
8. **Alert text must stay verbatim** (licence) [V]. Any summarising or AI rewrite of alerts needs care.
9. **ASWS:** a 927 KB download for one column, plus noisy pillows. Use the net change and a noise floor; Squamish River Upper is unusable [V].
10. **Cost of the background job:** about 400 calls per cold start. Restarts or deploys (Heroku dyno cycling) trigger a full rebuild unless the cache is persisted [I].

## 7. Open questions for the owner

Is about 1,000-1,250 GeoMet requests a day acceptable, or should we email MSC open-data support first?
**Answered (ruling B2, owner):** hard cap 1,800 requests/day on `geo.weather.gc.ca` (GeoMet plus RDPA), counted per process per resort-local day. The code refuses at the cap and serves cache. Emailing MSC is an optional courtesy after the shadow week. A restart wipes the counter (ruling B5).
Peak point: Whistler Peak (about 2,182 m), Blackcomb (about 2,284 m), or a nominal 2,200 m?
**Answered (plan):** elevations come from runtime config, 675 / 1850 / 2284 m.
Should the "Rain" row show total precipitation (NWS parity) or rain only (precipitation × (1 − snow fraction))?
**Answered (rulings):** same semantics as the WA/NWS rows; the `liquid` row equals total precipitation.
Freezing level for the tile and advisor: model profile (this spike) or the Vail RWDI forecast (onboarding §2b)?
**Answered (plan):** model profile, computed for all 7 days; the advisor gets the current-hour value (NWS parity). Gate cross-check vs RWDI: 400 m vs 978 m, explained by the Nesters +4 C observation at 662 m.
Mid/peak "current" temperatures on the tile: show model values labelled "model", or hide them?
**Answered (rulings):** shown as model values. The owner later removed the "Model estimate" caption from the Weather tile at the gate (commit `04f0f5b`); the modal labels stay. With Nesters down or stale the base shows "Unavailable" (ruling B8).
Days 5-7: are 6-hour steps acceptable (lean budget), or keep 3-hour steps?
**Answered (plan, per rulings):** 3-hour steps throughout (a 6-hour step would need an unverified `Accum6h` layer).
72 h snowfall from one off-mountain pillow (Callaghan): show it as "mid", or hide it until a better source exists?
**Answered (rulings):** neither; the 3A20P pillow is a labelled station value, never `midSnowfallIn`. The resort report is the primary recent snow; RDPA water is context only.
Damping factor for the 750 hPa wind in the alpine chill (for example 0.7), or use 10 m wind everywhere?
**Answered (plan ruling 1):** undamped (`alpineWindChillFactor` 1.0), labelled model.
Where should the ECCC and OGL-BC attribution go: site footer, forecast modal, or both?
**Answered (owner, commit `3cf8124`):** modal source lines only; the footer licence lines were removed.

Slice rulings that settled other spike points: B1 (builder takes the resort IANA zone), B3 (weather day keys use the resort zone), B6 (RDPS WCS blocked: "out of memory" on GetCoverage; GDPS fills from the HRDPS end), B7 (`TIMEOUT_ECCC_MS` 30 s, `ECCC_GEOMET_CONCURRENCY` default 2), B9 (merged alert shows the first alert zone's text), B10 (resilience: the job keeps trying; `TIMEOUT_ECCC_GEOMET_MS` 60 s, back-off only after 3 consecutive network failures).
