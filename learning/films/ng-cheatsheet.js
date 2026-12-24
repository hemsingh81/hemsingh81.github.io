LabFilm.kit("ng-cheatsheet", `
# ng-cheatsheet | 🌡️ | The thermometer / and the thunder
@title 🌡️ ⛈️
- One you can look at all day. The other comes, and is gone again. {hop 1} {hop 2}
@compare 🌡️ Signal | ⛈️ Stream
- A signal holds a value. Look now, or look later: it's there. {left A value, now}
- A stream brings events, one after the other. Each one comes, and is gone. {right Events, over time}
@scene warehouse | Pankaj, operations manager ; Rohan, Angular developer
- A warehouse in the morning. Pankaj scans a parcel. {sign 📦 Beep!}
Pankaj: One parcel. Why does the screen say two? {sign 🔢 Parcels: 2}
Rohan: The scanner was too quick. It said beep twice. {hop rohan}
Pankaj: Then tell it that I've only got two hands! {shake pankaj}
@stall
j: So the number is a signal, and the beep is a signal, too?
p: I look at my thermometer when I like. But thunder? If I sleep, I miss it! {table 🌡️⛈️}
@map a 📦 Scanner > b ⛈️ Stream > c 🌡️ Signal > d 📱 Screen
- A beep is like thunder. It happens, so it goes into a stream. {a>b beep, beep}
- The stream can say: that's the same beep again. It passes on only one. {hot b} {b>c one}
- The number stays. So a signal keeps it, and the screen shows it. {c>d 1 parcel} {ok d}
@decide The number on the cart | 🛒
- Now you. In the shop, the screen always shows how many things are in the cart. What do you take?
A A stream = It works, but somebody must listen, and later stop. B is better: one value, always there.
B* A signal = Good choice! There's always a value, and the screen can read it at any time.
C Both, to be safe = Then the number lives in two places, and one gets old. B is better: one signal.
@scene warehouse | Pankaj, operations manager ; Rohan, Angular developer
Pankaj: One parcel, and the screen says one. {sign 🔢 Parcels: 1}
Rohan: I ask only one question now. Does it stay, or does it happen? {look rohan}
- And that's the line to keep. {rule It stays: a signal. | It happens: a stream.}
@lesson 🌡️ | It stays? A signal. | It happens? A stream. | Look, or listen?
r: What stays is a signal. What happens is a stream.
j: So first I ask: do I look at it, or do I listen for it?
p: I looked at my thermometer all day. Then the thunder came, and my sugar got wet! {hop thing}
- On the page, seven questions like this one lead you to an answer.
`);
