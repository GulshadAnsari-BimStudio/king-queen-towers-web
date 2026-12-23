# King & Queen Towers · Residence Explorer

An interactive sales website for a twin-tower residential concept: the **King Tower** and the **Queen Tower**.
A buyer picks a floor on the towers, opens the residence from above, steps into each room and looks around in 360°,
and can see everything by day, at golden hour and at night.

This is a **demonstration with one residence** (K48 · The Royal Residence, King Tower, level 48). More floors can be added the same way.

## What a visitor can do

| Screen | What happens |
| --- | --- |
| **Towers** | Photo-real view of both towers. Move the mouse over a tower to highlight each floor. The gold level (K48) opens the residence. |
| **Residence K48** | The floor seen from above with the roof lifted. Numbered pins mark the rooms. A panel shows the areas. |
| **Inside** | Six rooms as 360° pictures: grand salon, kitchen & dining, master bedroom, spa bath, guest suite, sky terrace. Drag to look around, scroll to zoom, use the tabs, arrows or the labels in the picture to move between rooms. |
| **Arrival** | Ground-level view looking up at the towers from the gardens. |
| **Time of day** | The slider at the bottom changes every view from morning to night. |
| **Book a viewing** | A demonstration form. Nothing is sent or stored. |

Keyboard: `←` `→` change room, `Esc` goes back.

## Run it

It is a plain static website. Serve the folder with any web server, for example:

```
python -m http.server 8830
```

then open <http://localhost:8830>. It also works on GitHub Pages, Netlify, Cloudflare Pages or any normal web host: upload the folder as it is.

An internet connection is needed for two small things loaded from public CDNs: the fonts (Google Fonts) and the 3D library used for the 360° rooms (three.js from jsDelivr).

## Files

```
index.html          the page
css/style.css       the look
js/app.js           the behaviour
assets/apartment.json   residence data: rooms, areas, camera points
assets/views.json       where each floor and each room pin sits on the pictures
assets/r/*.jpg          the rendered pictures (stills and 360° panoramas; day, dusk, night)
```

## How the pictures were made

All pictures are original path-traced renders of the project's own 3D model. Free assets used inside the renders:

- Sky lighting, trees and several furniture pieces and materials from [Poly Haven](https://polyhaven.com) (CC0, free for any use).
- [three.js](https://threejs.org) (MIT licence) shows the 360° rooms.
- Fonts: Cormorant Garamond and Inter (SIL Open Font License).

## Notes

- Names, areas and availability are placeholders for the demonstration.
- The booking form is a mock-up. To make it real, connect the form in `js/app.js` to your CRM or email service.
