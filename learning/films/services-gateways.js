LabFilm.kit("services-gateways", `
# services-gateways | 🪧 | The street / with a new name
@title 🪧 ✉️
- Tonight your street gets a new name. Will your letters still find you? {hop 1}
@stall
r: SwiftBite gave one field in its menu data a better name. {sign price is now priceMinor}
r: But 12% of the customers had an old app. Their menu crashed. {sign 💥 12% see a crash}
j: But the new name was really better!
p: My street got a better name too. For weeks, no letter found me. {table 🪧✉️}
@map a 📱 Old app > g 🛎️ Gateway > v 📋 Version 1 ; n 📲 New app > g ; g > +w 📋 Version 2
- Now all apps go through one front door. It's called a gateway.
- The old app asks for version 1. There, the old name still works. {a>g menu} {g>v menu} {ok v}
- Version 2 starts next to it, with the new name. {show w}
- The new app gets version 2, and nobody crashes. {n>g menu} {g>w menu} {ok w}
- The way apps ask a service is called an API. {rule An API is a promise. | Don't change it overnight.}
@decide Version 2 works. Version 1 is still there | 📋
- Now you. You want to switch version 1 off. How do you do it?
A Tonight, without a word = Then the old apps crash again. C is better: tell them, and check first.
B Never, keep it forever = Then you look after old things forever. C is better: name a date.
C* Name a date, then check = Good choice! Everybody has time to change, and you see who still uses it.
@compare ✅ At the door | ⛔ Not at the door
- What else belongs at the front door?
- It checks who's asking, and how often. {left Who is asking?} {left How often?}
- Prices and order rules stay inside, in the services. {right Prices} {right Order rules}
- If the door does everything, everybody waits at the door. {shake right}
@place | 🛎️ One door | +🧾 It costs | +👀 Watch it
- One door has a price too. {hot 1}
- It's one more thing to pay for. {cool 1} {show 2}
- And if it's closed, nobody comes in. So watch it well. {show 3}
@lesson 🪧 | Give all apps one front door. | An API is a promise. | Keep the old sign for a while
r: Give all your apps one front door.
j: And an API is a promise. A big change gets a new version.
p: Now both names hang in my street. And my letters are back! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
