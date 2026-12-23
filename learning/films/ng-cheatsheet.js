LabFilm.kit("ng-cheatsheet", `
# ng-cheatsheet | 🌡️ | The thermometer / and the thunder
@title 🌡️ ⛈️
- One you can look at all day. The other comes, and is gone again. {hop 1} {hop 2}
@stall
j: I'm building a product search. The cheat sheet shows signals and streams. I just copied one. {sign Signal or stream?}
r: And why that one?
j: It was shorter! Can't I use signals for everything?
r: Half right. For everything on the screen, yes. {sign On the screen: a signal}
p: I look at my thermometer when I like. But thunder? If I sleep, I miss it! {table 🌡️⛈️}
@compare 🌡️ Signal | ⛈️ Stream
- A signal holds a value. You can read it at any moment. {left A value, now} {left Like the cart count}
- A stream brings events, one after the other. {right Events, over time} {right Like each key press}
@map a ⌨️ Keys > b ⛈️ Stream > c 🌡️ Signal > d 📱 Screen
- In a search, you need both. Each key press is an event. {a>b h… he… hea…}
- The stream waits for a quiet moment. Then it passes the word on. {b>c headphones}
- The signal keeps the word, and the screen shows it. {c>d headphones} {ok d}
@decide The number on the cart | 🛒
- Now you. The screen always shows how many things are in the cart. What do you take?
A* A signal = Good choice! There's always a value, and the screen can read it at any time.
B A stream = It works, but somebody must listen and later stop. A is better: one value, always there.
C Both, to be safe = Then the number lives in two places, and one gets old. A is better: one signal.
@place 📄 Cheat sheet | 📖 Chapter
- The cheat sheet tells you what to write. It's short. {bubble 1 What to write}
- The chapter tells you why. And check the names for your version. {bubble 2 Why}
- This one line is worth keeping. {rule Values on the screen: signals. | Events over time: streams.}
@lesson 🌡️ | Signals hold a value. | Streams bring events. | Look, or listen?
r: Signals hold a value. Streams bring events.
j: So first I ask: do I look at it, or do I listen for it?
p: I looked at my thermometer all day. Then the thunder came, and my sugar got wet! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
