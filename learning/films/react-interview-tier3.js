LabFilm.kit("react-interview-tier3", `
# react-interview-tier3 | 🥾 | One pair of shoes / for everything?
@title 🥾 👠 🩴
- You go to the mountains, to a wedding and to the beach. And you take only one pair of shoes? {hop 1}
@stall
r: This is a question for architects. Where should a page be built, on the server or in the browser? {sign 🏗️ Server or browser?}
j: On the server! That's modern, so we do it everywhere.
r: That's half right. PulseStream has two apps, and they are very different. {sign 📱 📊 Two different apps}
p: I wear sandals here all day. Would you climb a mountain in them? {table 🩴⛰️}
@compare 📱 The shop | 📊 The dashboard
- The shop is public. People come from a link, often with a cheap phone. {left Open to everybody} {left Cheap phones}
- The dashboard is behind a sign-in. Creators work in it for hours. {right Only after sign-in} {right Open for hours}
@map a 📱 Shop > c 🗄️ Server ; b 📊 Dashboard > d 💻 Browser ; e 📰 Ad pages > f 📁 Ready files
- So the shop is built on the server. The phone gets a page that's nearly ready. {a>c fast start} {ok a}
- The dashboard is built in the browser. It loads once, and then it reacts quickly. {b>d many clicks} {ok b}
- Pages that hardly ever change are built before, only once. {e>f built once} {ok e}
@decide "Which way of building is the best?" | 🎤
- Now you. The interviewer wants one answer for the whole company. What do you say?
A The newest one, everywhere = Then the dashboard gets work that it doesn't need. B is better: choose for each part.
B* It depends, and here's why = Good choice! You ask who uses each part, then you recommend one way and say why.
C Both are good = That's polite, but nobody can decide with it. B is better: choose for each part, and say why.
@place 👥 Who uses it? | 📱 Which phone? | 🧾 What price?
- So ask first. Who uses this part, and with which phone? {hot 1 2}
- And what does it cost? Two ways of building mean two things to look after. {cool 1 2} {hot 3}
- A strong answer ends with a clear choice. {rule Choose for each part, | and say why.}
@lesson 🥾 | Look at the part and its users. | Recommend one way, and explain it. | The right shoe for each road
r: Look at each part and the people who use it.
j: Then recommend one way, and explain why.
p: I have only one pair of shoes. But I also have only one road! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
