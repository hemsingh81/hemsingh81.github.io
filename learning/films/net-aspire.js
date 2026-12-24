LabFilm.kit("net-aspire", `
# net-aspire | 🎺 | One whistle, / and the band plays
@title 🎺 🥁 🎷
- Many players, and all must start together. Who tells them? {hop 1}
@scene desk | Manoj, platform lead ; Neha, developer
- Day one. A new colleague, a new laptop, and a page with 40 steps. {table 💻☕} {sign 📄 40 steps}
Neha: I wrote down everything that helped me.
Manoj: And the rest is in three people's heads. {look manoj}
- Day two. Seven windows are open, and no parcel. {dark}
- Day three. One program runs at last! {dark off} {sign 🎉 It runs!}
@scene office | Deepak, test lead ; Manoj, platform lead
Deepak: My test just lost 300 labels. Who took them? {num 300 | labels are gone}
Manoj: The new laptop. We all share one queue. {shake manoj}
- The new colleague did every step right. The page was the trap. {look deepak}
@stall
j: Then let's write a better page!
p: My nephew's band had a long page too. Now he blows one whistle. {table 🎺🥁}
@map a 📋 AppHost > b 📦 Services ; a > c 🗄️ Database ; a > +d 📨 Own queue
- Aspire is that whistle. One small program, the AppHost, lists all the parts. {hot a}
- One command, and they start on your laptop. {a>b start} {a>c start}
- And this queue is only yours. {show d} {ok d}
@decide It works on every laptop | 🚀
- Now you. Somebody says: let it run production too. What do you do?
A Yes, it works already = It only starts things for one developer. C is better: production needs a real platform.
B Go back to the page = Then the three days come back. C is better: keep it for laptops.
C* Keep it for laptops and tests = Good choice! In production, a real platform does that job.
@scene desk | Manoj, platform lead ; Neha, developer
- January. The next colleague, the next laptop. {table 💻☕}
Neha: There's the parcel! After 25 minutes. {num 25 | minutes, not three days}
Manoj: And the coffee is still warm. {hop manoj}
- The long page is gone. {rule Write the parts as code. | Then a machine can start them.}
@lesson 🎺 | The list is code now. | It's for laptops and tests. | One whistle!
r: The list is code now, and people can check it.
j: It starts my laptop, but not production.
p: One whistle, and all play. But at the wedding, somebody else leads! {hop thing}
- On the page, you can look for each old step, and see what became of it.
`);
