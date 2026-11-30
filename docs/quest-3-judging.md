# Quest 3 judging polish

A first-time judge can open the shared link, turn a page one-handed, and find Maya’s comment and the ten-second film while seated.

## Design and implementation

1. Label the launch button **Enter VR** when the page is set to open an immersive session. Put **Starting VR…** in the landing page’s status line as soon as the reader selects it. Clear the status when VR opens and show the existing **Retry** action if the launch fails. A saved visit still uses **Continue**.
2. Put **•••** in the open sky just left of centre when the painting opens. Show the **Painting tools** caption on the first opening of a VR visit until the reader opens the tools. **Hide controls** clears the dots and briefly teaches the pinch on unmarked paint that restores them. During the film, use the sky position for **Return to painting**.
3. Place a short, copy-ready [Quest 3 route](three-minute-demo.md#quick-try-on-quest-3) by the demo link. It takes the reader from Quest Browser to the page turn, ballroom, painting, Maya and film.

## Verification

- In the emulator, delay the first VR request and check that **Starting VR…** appears. Deny it, use **Retry**, and check that the status clears once VR opens. Check **Enter** in screen mode and **Continue** for a saved visit.
- Run the painting route with each hand alone. Check that **Painting tools** is visible before aiming at it. Hide the tools, let the hint clear, then pinch unmarked paint to bring the tools back. Find Maya, play the film, and return to the same comment.
- On a physical Quest 3, give someone the judging link and the short route in a fresh browser session. Watch them complete the route while seated with one hand and record their first hesitation. Use the [headset check](headset-check.md) for the wider acceptance run.
