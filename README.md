# EcoTrack India

Private waste-management demonstration for residents, local bodies and a national administrator. The project includes the application, dashboard artwork, district and local-body lookup data, SQLite schema and automated tests. No external API key or npm dependency is needed to run it locally.

## Start on Windows

1. Install [Node.js 24](https://nodejs.org/) with npm.
2. Extract the downloaded ZIP or clone the repository.
3. Double-click **Start.bat** and leave the terminal open. Open [EcoTrack](http://127.0.0.1:3000) if the browser does not open automatically.
4. Use Ctrl+C in the terminal to stop it.

On macOS, Linux or Windows you can also open a terminal in the directory containing package.json and run:

```sh
npm start
```

## Try the full workflow

1. Open **National Admin** and set a new password of at least 12 characters for user ID `admin`. Save it securely. There is no password recovery service.
2. In **Local Body Logins**, choose Karnataka, Bengaluru Urban, then Anekal (LGD 253189). Copy the fixed login for that authority. Sign out.
3. From **Report Issue**, select the same location. Enter a landmark and description. Add a sample photo and optionally your GPS coordinates. Submit the complaint. **Schedule Pickup** also lets you request a date.
4. Open **Local Body** and enter the credentials you copied. Assign the complaint and upload a cleanup photo. The collection schedule also supports changing pickup dates.
5. Sign out and open **Track Request** in the original browser profile at the same URL. Verify or reopen the case. Verification awards ten points.
6. Open **National Admin** to review complaints, route unmatched cases, filter the reports and export CSV. The chart uses actual submitted requests. For a new database the counters start at zero.

## Data and hosting

- Local records are independent of the hosted demo. Each clone starts with a fresh database. The first person to set the admin password controls that instance. The server listens only on the local computer.
- Keep the hidden `.ecotrack` folder private. It contains the database, local key and photos. Back up the entire folder together while the server is stopped. Deleting the key invalidates the fixed passwords. Do not commit this folder.
- Resident tracking uses a browser identifier. Clearing browser storage or switching profiles breaks the association. Allow location access for GPS. Google Maps links require internet access. The area illustration does not show legal boundaries.
- This is a local demonstration. It does not contact government offices or arrange real pickups. Only use sample data. Treat photo links as private. Before public deployment, implement verified resident accounts, protected media, account recovery and administrator provisioning.
- GitHub stores source code. Static hosting alone cannot run the server, authentication, photo storage or SQLite. Pushing a change does not update the separate private ChatGPT Site.

## Testing and development

Run `npm test` to build, validate, test permissions and complaint routing, and check photo persistence and account access across a server restart. These tests use isolated sample records. The GitHub Actions workflow runs the checks on Windows and Linux when Actions is enabled.

- `src/` contains the HTML, CSS, interface scripts, images, login logic and request handlers.
- `scripts/` contains the build, local server, storage adapter and tests.
- `drizzle/` contains the ordered SQL migrations.
- `data/` contains the bundled directory and source checksums. It covers 36 states and union territories and 790 districts in the December 2026 snapshot. Unmatched areas can be referred for admin review.

The [Local Government Directory](https://lgdirectory.gov.in/) snapshot comes from [RamSeraph's open data archive](https://ramseraph.github.io/opendata/lgd/). See data/sources.json for the precise source files. The optional directory rebuild script requires Python with PyArrow and the matching source downloads. Lucide icon licence details are in src/LUCIDE-LICENSE.
