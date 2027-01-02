# 0083. Today asks for one thing first: the app's icon

- Date: 2027-01-02
- Status: Accepted (changes the banner of decision 0079)
- Decided by: Vadim ("We should drop both and instead add one prominent banner that asks them to add the icon to their homescreen … and keep that banner up until they put the icon on the phone homescreen and login from there"), after going through the sign-up himself. The sign-up steps and the optional questions stay.

## Decision

- **One prominent banner on top of Today** in a browser: "Put the app on your phone's screen", with one button, **Show me how**.
- **It stays until the person has opened the app, signed in, from the icon** (or from the store app). The server knows this from the recorded visits (decision 0074) and sends `iconOpened`; the browser asks again when someone comes back to it. "I've already done it" is gone, so those who tapped it without ever using the icon see the banner again.
- **The "Invite a friend" and Food Assistant cards on Today wait until then.** The invite stays in Profile, and Food keeps its tab.
- **On a computer too** (not for coaches): the steps page there says to open its address on the phone.
- Children's visits aren't recorded, so they don't get the banner; the steps are in Profile.

## Why

Three cards at once hid the one that matters. What we gave up: an icon that opens an ordinary browser tab (on an iPhone with "Open as Web App" off, or a plain Android shortcut) looks the same as no icon, so the banner stays for those people.
