# Location Map App

Small browser app that asks the user for geolocation permission and shows the
current position on an interactive map.

## Structure

```text
public/
  index.html
src/
  css/
    main.css
  js/
    app.js
```

## Features

- Uses the browser geolocation API
- Places a marker on an OpenStreetMap-based map
- Shows latitude, longitude, and accuracy
- Displays a radius circle for the reported accuracy
- Lets you turn on a track builder and click multiple map points to draw a path
- Snaps the track to roads using an online routing service
- Shows the number of waypoints and the total track length
- ![1780331188033](image/README/1780331188033.png)
- ![1780331261187](image/README/1780331261187.png)

## Run locally

Because geolocation usually requires `localhost` or HTTPS, open the app through a
simple local server from the project root:

```powershell
python -m http.server 8000
```

Then open:

```text
http://localhost:8000/public/
```

## Track builder

1. Click `Enable track builder`.
2. Click anywhere on the map to add waypoints.
3. Use `Share my location` if you want the map to recenter and start the route from your live position.
4. Use `Undo point` or `Clear track` to edit the path.
5. The app requests road geometry from the OSRM public routing service, so it needs internet access.

## Notes

- The user must grant location permission in the browser.
- This app can only access the location of the person using the page and only
  with consent.
