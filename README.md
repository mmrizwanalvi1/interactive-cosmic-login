# Cosmos

An interactive React and Three.js universe viewer. Earth opens first. **Sign in** opens the private activity log on the Flask-backed deployment. Exploring the universe remains public.

## Run locally

```sh
npm ci
npm run dev
```

Open [the viewer](http://127.0.0.1:5173/interactive-cosmic-login/) in a WebGL-capable browser. For live facts, install Flask in your Python environment and run `python app.py` in a second terminal. Without Flask, the fact card uses the local catalog.

`npm test` checks catalog links, the cosmic address, picking, orbits and animated models. `npm run build` creates the production bundle. Run `npm run preview` to check it, or serve it with Flask at `/`, `/cosmic-login` or `/interactive-cosmic-login/`. Without the bundle, Flask falls back to the legacy template. The Vite base path supports GitHub Pages.

## Explore

- Drag to orbit, scroll or pinch to zoom, and use the reset arrow to restore framing. The layer menu controls the sky and available planet effects.
- Open **View settings → Near Earth** on the globe to switch Starlink, the International Space Station (ISS), Hubble and meteors independently. Tap a marker or name for its catalog entry. All four layers start off. The blue markers represent 128 sample satellites in eight illustrative orbital planes. Heights, counts, speeds and positions are simulated. The surface view hides these layers.
- On Earth, **View settings → Country Capital** adds gold markers. Select a marker or name to see the capital and country. Zoom in to separate close neighbors. Hiding object labels leaves the markers in place. **Country Boundary** draws national borders and coastlines. Both layers start off, work independently in orbit and **Explore surface**, and load their map data locally on first use.
- Open the Moon and switch on **View settings → Moon Landmarks**. Gold dots show 66 named features on the near and far sides. Blue dots mark the six Apollo landings. Tap a dot or name to see the feature type and approximate size, or the landing date. Rotate to explore the far side and zoom to separate nearby markers. The layer starts off.
- **View settings → Sun lighting** controls day and night shading across the Solar System map and planetary close-ups. Switch it off to light the entire visible disc, including moons. The map lights planets from the simulated Sun. Close-ups use a fixed light direction. Surface exploration stays illuminated regardless of this setting.
- Select **Explore surface** on Earth. The view holds the globe steady in daylight, removes cloud cover and shows the coordinates at the crosshair. Pick a point to center it, or jump to a region. **Back to orbit** restores your layers.
- Choose **All objects** or press `/` to browse 15 categories. Search by name, type or alias. Use the arrow keys and Enter in search, or the left and right arrows outside search to visit neighboring destinations. Try “event horizon”, “M42”, “Crab Pulsar” or “JWST”.
- Select **Milky Way** above Earth, then follow the **Solar System** pin on the Orion Spur. **Cosmic address** connects Earth → Solar System → Orion Spur → Milky Way → Local Group → Virgo Supercluster → Laniakea Supercluster → Cosmic Web → Observable Universe. On mobile, tap the current scale to open the list.
- Zoom out from a close-up or select the telescope to enter the shared space view. Drag to pan, Shift-drag or right-drag to orbit, and use WASD to fly and Q/E to descend or rise. Press Escape to return to the previous object.
- Hover over a catalog object to see its name. Click, tap, or zoom toward an object to follow it into a close-up. The background stars are decorative.
- Select **▶ Random flight** in the header to start near a random map destination. The camera makes close passes and changes regions after three stops. The information panel follows prominent objects along the route. Select a name to explore it, pause or resume with the flight controls, shuffle for another route, or press Escape to return. Drag, zoom or use WASD to take over.
- The flight camera runs independently of the simulation clock. During flight, orbital motion is capped at 1× for comfortable tracking. Space pauses or resumes the flight when the canvas has focus. Opening search pauses the flight temporarily.
- Press L or use the eye button to hide or restore labels and object details. Hover names remain available.
- Space toggles simulation playback. The speed menu offers 0.25×, 1×, 5×, 10×, 20× and 50× playback. Reduced motion starts paused. Synthesized ambient audio is opt-in.

## Solar System sky views

Open **Explore space → Solar System**. On iPhone use HTTPS and allow motion and location when prompted. If location is unavailable, enter your latitude and longitude. Both modes pause the travel map and preserve its playback settings.

- Tap **Find** and search by object or constellation name. Choose **Guide** to follow the large arrows. The number of degrees tells you how far to turn. When the target reaches the center, a ring closes around it and a confirmation appears. If you move away, the arrows return. Tap **Details** to inspect the object or **×** on the guide to stop.
- The **Constellation stars** section lists 53 stars, including Capella in Auriga, Polaris (North Star) in Ursa Minor, Orion’s Belt and the seven stars of the Big Dipper. Tap a star or its label to see its constellation, apparent magnitude, compass bearing and altitude. The markers use the same J2000 coordinates and sky rotation as the virtual constellation lines.
- **Virtual Mode** freezes the sky at the instant you enter. Turn the phone or drag the sky to follow the arrows. Use **Center** on the guide for an instant jump, including to objects below the horizon. The compass button restores phone tracking after a jump or drag. No camera is used.
- **Augmented Reality** places markers over the live rear camera feed. Only objects above the horizon with centers inside the camera frame appear. Positions refresh about every 15 seconds. **Find** offers details only for the Sun and objects below the horizon. The confirmation indicates alignment with the calculated position. It does not verify visibility in the camera image. If the phone supplies only relative orientation, point its back toward true north with the phone upright and tap **Set north**. Use the compass button to adjust north or the estimated field of view. Compass error and lens differences can shift markers. The view does not detect terrain, buildings, clouds or daylight visibility.
- Tap a marker or name for its compass bearing, altitude, description and statistics. The Sun icon toggles lighting. Objects with a 3D catalog entry also offer **Open close-up**. Exit with × to return to the map.

[Astronomy Engine](https://github.com/cosinekitty/astronomy) calculates apparent directions to the Sun, Moon, seven other planets and Pluto for a ground observer, including parallax and standard atmospheric refraction. Markers are enlarged for tapping. Their sizes and surface orientations are illustrative. Location, motion and camera data are processed locally. The app does not record or upload the feed. Exiting either mode releases orientation listeners, and closing or hiding AR stops the camera. See the browser requirements for [orientation](https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static) and [camera access](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

## Constellations and the sky from Earth

- Enable **View settings → Constellation lines** for a star-pattern backdrop in the 3D viewer. This backdrop uses the catalog directions as seen from Earth, even while traveling.
- Open **Constellations** or press **C** for the interactive Earth sky. Pick a point in **Explore surface** first to start at the crosshair. Otherwise the chart uses your chosen observer, the center of the globe when viewing Earth, or 0° latitude and longitude from another destination. The chart takes a snapshot of the time when opened unless you have set a time.
- **Free look** opens without camera permissions. Drag or use WASD to look around, scroll or pinch to zoom, and tap a line or label to focus on a constellation. The chart redraws at most once per display frame.
- **Camera** overlays the patterns above the horizon on the live rear camera. Use HTTPS and allow motion, location and camera access. Enter your actual coordinates if location is unavailable. The arrow shows where to turn for the selected pattern, using its highest visible star if the center is below the horizon. Use **Align** to set true north or adjust the estimated field of view. Alignment is approximate. Switching back to **Free look**, closing the chart or hiding the page releases the camera. The camera uses live time and leaves the Free look observer and time unchanged.
- In **Free look**, select the location and time to set latitude, longitude and UTC. **Full sky** shows the hemisphere above the horizon, with the zenith at center and east on the left. The focused view also shows dimmed stars below the horizon. **View at peak** advances to the next upper transit of the pattern center, which may occur in daylight.
- **Browse 88** searches by name, abbreviation or guide star. Select a line or label, or step through the catalog using the left and right arrows. Drag to pan and pinch or scroll to zoom. Toggle lines, names, borders and details individually, or press **L** to hide or restore the patterns. Escape returns to the previous scene.
- The chart uses J2000 directions and approximate mean sidereal time. It ignores proper motion, precession, refraction, terrain, weather and daylight. The angular span is the widest separation of stars in a line pattern. Above-horizon status refers to those stars. Borders show the catalog regions, which can extend beyond the connecting lines. Serpens has two regions and one catalog entry.

## Rendering and scale

The travel map shares one origin at the Sun and offsets the Milky Way’s center by 52% of its display radius. Sagittarius A* sits at that center. Each level compresses distances and sizes for navigation. Positions, orbits, spacecraft, and large-scale boundaries are illustrative. The travel map does not use the observer-based positions calculated for Virtual Mode and Augmented Reality.

The catalog includes destinations outside the map. Cosmic events are looping simulations. Exotic objects and the Oort Cloud are labeled hypothetical. Stellar close-ups use tinted solar imagery. Unresolved worlds use proxy textures. Galaxies, nebulae and the cosmic web use procedural particles. Rapid events and pulsar beams are slowed for viewing.

Earth uses day, night, cloud, water, normal and elevation maps. Surface mode loads an 8K day map on GPUs supporting it and uses a 4K fallback elsewhere. Elevation is exaggerated for visibility. Resolution is regional and does not extend to street level.

The black-hole shader integrates light paths in the Schwarzschild model and tests intersections with an animated thin disk. It samples a lensed sky and approximates orbital Doppler shifts and gravitational redshift. Both views assume a non-spinning black hole. The viewing angles, gas colors and brightness are illustrative. The dark shadow surrounds the event horizon. See [NASA’s guide to black holes](https://science.nasa.gov/universe/black-holes/anatomy/).

## Assets and data

- Lunar feature centers, names and rounded sizes come from the [USGS / IAU Gazetteer of Planetary Nomenclature](https://planetarynames.wr.usgs.gov/GIS_Downloads). Apollo markers use NASA’s [lunar module coordinates](https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_sites.html) and [landing dates](https://nssdc.gsfc.nasa.gov/planetary/lunar/apolloland.html). Positions are approximate at the resolution of the lunar texture.
- The country layers use [Natural Earth v5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson), [public domain](https://www.naturalearthdata.com/about/terms-of-use/). The 1:50m Admin 0 country outlines use Natural Earth’s de facto boundaries. Shared and coastal edges were merged separately, simplified and stored in hundredths of a degree. These generalized outlines can differ from terrain, especially at high zoom. The 203 markers use the 1:10m populated places dataset with name and location updates, including [Ciudad de la Paz](https://www.guineaecuatorialpress.com/index.php/noticias/decreto_ley_por_el_que_se_declara_la_ciudad_de_la_paz_djibloho_capital_de_la_republica_de_guinea_ecuatorial), Ngerulmud and Yaren. Some countries have multiple capitals or seats of government.
- The Starlink illustration is based on [SpaceX’s description of the constellation](https://starlink.com/technology).

- Sky coordinates, magnitudes, designations, line patterns and boundaries are adapted from [Olaf Frohn’s D3-Celestial datasets](https://github.com/ofrohn/d3-celestial/tree/master/data) under the [BSD 3-Clause license](public/celestial-license.txt). The local subset of the XHIP catalog includes stars through magnitude 6 and three fainter line endpoints. Boundaries derive from the Davenhall and Leggett catalog. See the [IAU constellation reference](https://www.iau.org/IAU/Astronomy-FAQs/Constellations.aspx) and the US Naval Observatory guides to [sidereal time](https://aa.usno.navy.mil/faq/GAST) and [altitude and azimuth](https://aa.usno.navy.mil/faq/alt_az).

- Planet, Sun, Moon, ring, cloud, night, normal, specular and Milky Way maps by [Solar System Scope](https://www.solarsystemscope.com/textures/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Maps are resized or recompressed for local use, including the thumbnails. Shaders adjust lighting, color and cloud motion.
- Land elevation from [NASA Earth Observatory’s Blue Marble topography maps](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps/), GEBCO elevation data, resized and encoded as WebP.
- [Pluto color map](https://science.nasa.gov/photojournal/pluto-color-map/) courtesy of NASA, Johns Hopkins University Applied Physics Laboratory and Southwest Research Institute. Base color textures for [Europa](https://science.nasa.gov/resource/europa-3d-model/), [Titan](https://science.nasa.gov/resource/titan-3d-model/), [Ceres](https://science.nasa.gov/resource/ceres-3d-model/) and [Vesta](https://science.nasa.gov/resource/vesta-3d-model/) come from NASA’s Visualization Technology Applications and Development team. Maps and thumbnails were resized and converted to WebP for local use.
- Background reading on [galaxy types](https://science.nasa.gov/universe/galaxies/types/) and [the Laniakea Supercluster](https://www.nature.com/articles/nature13674).
- Reference material includes [NASA Solar System](https://science.nasa.gov/solar-system/solar-system-facts/) and [Messier 87](https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-87/). Figures are rounded.
- [Manrope](https://fontsource.org/fonts/manrope) and [Lucide](https://lucide.dev/) are bundled locally.

## Private activity log

Use **Sign in** or open [Activity log](https://oneoshub.com/cosmos/#activity). Page opens, successful sign-ins, rejected sign-ins and sign-outs are separate events. The sign-in history starts when the authenticated viewer is deployed. The dashboard includes a country map with clickable visit totals, device and phone-type breakdowns, operating-system categories and visits by hour. Search by address, location, browser or device, filter events, switch between local and UTC times, or open a row for full details. Live mode refreshes every 30 seconds. CSV includes the filtered records loaded in the browser. The newest 1,000 events load first. Load older events before exporting longer periods. Refresh returns to the latest batch.

The static account is configured on the server. After provisioning visit logging, run `python deploy/setup-visits.py --viewer` from the project root with python-dotenv and Werkzeug installed. Enter the username and password interactively. The tool stores a salted scrypt hash and a separate Elasticsearch read key for the read-only `cosmos-activity-read` alias in `~/.config/cosmos/viewer.json` on the server. The alias is a filtered alias on the shared `newspulse-logs` data stream: it shows only events that carry `app_name` (Cosmos, Quran with AI and any other app logging there), never NewsPulse's own usage log. The API filters by the selected application and starts on Cosmos by default. Repeating the command rotates the account and invalidates existing sessions when the API restarts. No account is enabled without this file. Authentication requires the HTTPS Flask deployment. Session cookies are HttpOnly, Secure and SameSite Strict, scoped to `/cosmos/api/`, with an eight-hour lifetime. Sign-out revokes the session server-side. Failed attempts are limited to eight per IP per ten minutes.

For approximate city and country data, install the [DB-IP City Lite MMDB](https://db-ip.com/db/download/ip-to-city-lite) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) as `~/.config/cosmos/city.mmdb` on the server. Verify the decompressed file against the published checksum and restart the API after replacing the file. The viewer performs IP lookups locally. VPNs and network routing can affect accuracy. Account event records exclude submitted usernames, passwords and session tokens.

## Production visit logs on Hostinger

The `/cosmos/` build reports one page open per browser navigation, reload or back/forward cache restoration to `/cosmos/api/visit`. A no-script image request covers browsers that disable JavaScript and send image request metadata. Switching objects and using the sky chart stay within the same page. These are page views. One person can generate many records, and blocked requests, offline sessions or a failed page load can leave gaps.

Nginx serves the static site and overwrites `X-Real-IP` with the client address before proxying to the loopback API. Keep Gunicorn restricted to loopback. The API ignores client-supplied IP fields and `X-Forwarded-For`. It queues a new event in a private SQLite file under `~/.local/state/cosmos/`. The user service `cosmos-visits` delivers it over verified HTTPS with a create-only API key. A stable per-event ID makes retries idempotent. The worker removes delivered records. The queue holds up to 50,000 pending events before rejecting new opens.

Events go to the shared Elasticsearch data stream `newspulse-logs` (set `COSMOS_LOG_INDEX` to override). NewsPulse owns that stream: its mapping and default ingest pipeline are defined in NewsPulse's `scripts/schema.py` and created by its `create_schema.py`, not by this project. Until 2026-12-19 Cosmos used its own `app-logs-v1` index. That index was merged into the stream with every event kept, and `app-logs-v1` is now an alias that writes to the stream, so a build that still names it keeps delivering. Cosmos sets the top-level keyword field `app_name` to `cosmos` on every event, including queued retries. The stream accepts creates only, which the per-event `_create` already does. Each event holds the UTC event time, IP, site and page, navigation type, user agent, browser, OS, device type and available model, language, viewport, optional client hints and referring hostname. Device details are estimates from the browser headers. The collector uses no persistent visitor ID, cookies, form contents, page query strings or referrer paths. For Cosmos events the stream's pipeline also adds the parsed user agent, an approximate place (`geo.*`) from `client.ip`, and the fields NewsPulse's Analytics reads (`app`, `type`, `actor`, `page.*`, `client.browser`, `client.os`, `client.device`, `client.screen`). Superadmins can view Cosmos there under Admin Tools → Analytics → App. Treat raw IP and browser data as sensitive. Limit read access. The stream's lifecycle policy rolls over weekly and **deletes events after 180 days** (NewsPulse's `ELASTIC_LOGS_RETENTION`).

To provision on this host, first make sure the stream exists (NewsPulse's `create_schema.py`), then run `python deploy/setup-visits.py` from the project root on the Mac with python-dotenv installed. It checks the Elasticsearch host against the SSH alias, passes bootstrap credentials through SSH stdin and uses the VM's Elasticsearch CA with its loopback certificate. It verifies that `newspulse-logs` exists with an `app_name` field, but never creates or changes the stream. It creates or updates the append-only key with `create_doc` on `newspulse-logs` and on the `app-logs-v1` alias. The restricted key resides in `~/.config/cosmos/visits.env` outside the public site. The Mac's `.env` stays local. Subsequent deployments can reuse the key.

```sh
python -m unittest discover -s tests -p 'test_*.py'
npm test
SKIP_NGINX=1 ./deploy/deploy.sh
ssh hostinger 'systemctl --user is-active cosmos-api cosmos-visits'
ssh hostinger 'journalctl --user -u cosmos-visits -n 20 --no-pager'
```

In Kibana Discover, use `newspulse-logs` with `@timestamp` as the time field. Filter with `app_name: "cosmos"` to isolate this application. An aggregate check in Elasticsearch Dev Tools can show the device and browser breakdown without exposing visitor addresses.

```json
GET newspulse-logs/_search
{
  "size": 0,
  "query": {
    "bool": {
      "filter": [
        { "term": { "app_name": "cosmos" } },
        { "range": { "@timestamp": { "gte": "now-24h" } } }
      ]
    }
  },
  "aggs": {
    "devices": { "terms": { "field": "user_agent.device.type" } },
    "browsers": { "terms": { "field": "user_agent.name" } },
    "operating_systems": { "terms": { "field": "user_agent.os.name" } }
  }
}
```
