LabFilm.kit("react-server-components", `
# react-server-components | 🪑 | The chair that came / in a hundred parts
@title 📦 🪛 🪑
- You buy a chair. A box comes, with a hundred parts and no chair. You only wanted to sit down! {shake 1}
@stall
r: Anushka shared her PulseStream page with 30 million people. They saw a grey box. {sign ⬜ PulseStream}
r: The app sent an empty page and a big file. Every phone had to build the page itself. {sign 📱 Build it yourself}
j: New phones can do that quickly!
p: And my old phone? Must it build the chair, too? {table 📱🪛}
@map a 🗄️ Server > b 📦 Parts > c 📱 Phone
- Before, the server sent only the parts. {a>b code} {b>c big file} {hot c}
- A cheap phone worked and worked. And a link preview didn't wait at all. {no c} {sign 🐌 The phone does the work}
@place 1 | 🪑 Ready page | +🖼️ Photo, text | +❤️ Like button
- Now the server builds the page, and sends it ready. {ok 1}
- Parts that only show something stay on the server. They send no code at all. {show 2} {bubble 2 No code}
- Only the parts that you tap bring code to the phone. {show 3} {bubble 3 A little code}
@decide The creators' dashboard has many buttons | 📊
- Now you. It's behind a sign-in, and people click in it for hours. Should the server build this one, too?
A Yes, one way for all = Then almost every part needs code anyway, and you win little. C is better: leave it.
B Yes, because it's newer = New isn't a reason. Nobody shares a link to this page. C is better: leave it.
C* No, leave it in the browser = Good choice! PulseStream did the same. You choose for each part, not for fashion.
@compare 🗄️ Built on the server | 🧾 It costs
- People see something early, even on a cheap phone. {left Something to see early} {left Links show a photo}
- But the server has more work. And server and phone must draw the same thing. {right More server work} {right Both must agree}
- A clock is difficult, for example. The two show different times. {rule Send what people read ready. | Send code only for taps.}
@lesson 🪑 | Build on the server what people read. | Send code only for what they tap. | A chair, not a box
r: The server builds what people only read.
j: And code goes only to the parts that you tap.
p: I once built a chair myself. Please, don't sit on it! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
