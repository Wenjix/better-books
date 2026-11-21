# Quest 3 judging polish

A first-time judge can open the shared link, turn a page one-handed, and find Maya’s comment and the ten-second film while seated.

## Design and implementation

1. Label the launch button **Enter VR** when the page is set to open an immersive session. Put **Starting VR…** in the landing page’s status line as soon as the reader selects it. Clear the status when VR opens and show the existing **Retry** action if the launch fails. A saved visit still uses **Continue**.
2. Use the existing **Painting tools** caption above **•••** when the painting first opens in a VR visit. Opening the tools by pinching either the icon or the artwork dismisses the cue for that visit. When the tools are collapsed again, pointing at **•••** reveals its caption. The caption passes input through to the scene.
3. Place a short, copy-ready [Quest 3 route](three-minute-demo.md#quick-try-on-quest-3) by the demo link. It takes the reader from Quest Browser to the page turn, ballroom, painting, Maya and film.

## Verification

- In the emulator, delay the first VR request and check that **Starting VR…** appears. Deny it, use **Retry**, and check that the status clears once VR opens. Check **Enter** in screen mode and **Continue** for a saved visit.
- Run the painting route with each hand alone. Check that **Painting tools** is visible before aiming at it, that a pinch on bare paint opens the tools, and that collapsing them restores the aim-to-reveal caption. Find Maya, play the film, and return to the same comment.
- On a physical Quest 3, give someone the judging link and the short route in a fresh browser session. Watch them complete the route while seated with one hand and record their first hesitation. Use the [headset check](headset-check.md) for the wider acceptance run.
