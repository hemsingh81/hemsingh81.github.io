LabFilm.kit("sd-story", `
# sd-story | 🍞 | The second / oven
@title 🍞 🔥
- When does a small bakery need a second oven? {hop 1}
@stall
r: This is the story of PulseStream. People watch live videos there, and they shop. {sign PulseStream}
r: On the first evening: three people, one server, about 100 viewers. {sign 3 people, 1 server}
j: Only one? I'd build it big from the start, for the whole world!
p: Do you buy ten ovens before you sell the first bread? {table 🍞🔥}
@map a 📱 Viewers > b 🖥️ One server > c 🗄️ Database ; b > d 🎬 Videos
- One server did everything. For a small crowd, that was fine. {a>b hello} {ok b}
- Then somebody shared the link in a big group. 2,000 came. {sign 2,000 viewers} {hot b}
- Each app asked for news every second. The picture stopped, and nobody could buy. {num 100% | the server is full} {no b}
@decide After the bad evening, the team meets | 🖥️🔥
- Now you. The one server was too weak. What do you do next?
A Build the biggest system now = It costs a lot, and you don't know the real problems yet. C is better: fix the one you can name.
B Change nothing and hope = The next crowd will come. C is better: name the problem, then fix it.
C* Name the problem, fix that = Good choice! Too many questions, one busy disk. Now each fix has a reason.
@place 1 | 🔥 A problem | +💡 An idea | +🧱 One new part
- This course works the same way. Every chapter starts with a bad day. {hot 1}
- Then comes the idea, in simple words. And you compare the choices. {show 2}
- Only then we build one new part. {show 3}
@compare 🌱 At the start | 🌍 At the end
- It grows from 100 users on one machine to 100 million every day. {left 100 users} {right 100 million a day}
- Every new part also costs money and care. So it needs a reason. {rule No new part | without a problem.}
@lesson 🍞 | The problem comes first. | Then compare the choices. | One oven at a time
r: First feel the problem, then learn the idea.
j: And I can say why each part is there.
p: When the queue is long, buy the second oven. Not before! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
