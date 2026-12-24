LabFilm.kit("react-security", `
# react-security | 🔑 | The key under / the doormat
@title 🏠 🔑
- You lock your door with a very good lock. Then you put the key under the doormat. Sleep well! {hop 2}
@scene home night | Karan, React lead
- Nine days without one alert. Karan sits on the sofa, with a plate of dal-chawal. {table 🍛}
Karan: What a quiet evening.
- Then the phone rings. {alarm} {sign ☎️ Karan, come online!}
- He puts the plate down. {look karan}
@scene home | Raju, viewer in Pune
Raju: I only looked at somebody's profile. {table 📱}
Raju: And now there's a comment with my name. I never wrote that! {shake raju} {sign 💬 "Raju wrote:"}
@time 21:04 👀 He looks | +21:19 💬 It writes | +22:40 🔒 Signed out
- A few characters in that profile weren't text. They were a small program. {hot 1}
- It took Raju's login key. Fifteen minutes later, that key writes in his name. {show 2} {1>2 15 min}
- In the end, 2,914 logins are switched off. {show 3} {hot 3}
@stall
r: The key lay in the browser's storage. Every script in the page can read it there. {sign 🔑 Every script can read it}
j: But it's our page. We wrote every line!
p: And the painter? The plumber? Don't they walk over your doormat, too? {table 🎨🔧}
@decide A new place for the login key | 🔑
- Now you. Other people's code will always be in your page. Where does the key go?
A* On our own server = Good choice! What isn't in the page, nobody can take out of it.
B Deeper in the browser's storage = Every script in the page can look there, too. A is better: keep it on your server.
C Only our own code reads it = Inside one page, all code has the same power. A is better: keep it on your server.
@map a 📱 Browser > b 🏢 Our server > c 🗄️ Data
- Now the browser only shows a ticket. Scripts can't read it. {a>b ticket}
- And our server opens the door, with the real key. {b>c key} {ok b}
@scene office | Meera, CTO ; Karan, React lead
Meera: So now we have one more server to look after? {sign 🏢 One more server}
Karan: Yes. That's the price. But look under the doormat. {hop karan}
- It's empty. {rule Keep the key out of the page, | and watch who comes in.}
@lesson 🔑 | Other people's code is in there. | So the key lives on your server. | Nothing under the doormat
r: Other people's code always lives in your page.
j: So the login key lives somewhere else.
p: I've moved my key, too. Now I only have to remember where! {hop thing}
- On the page, the next thief comes in with the shopping.
`);
