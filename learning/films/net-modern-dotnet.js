LabFilm.kit("net-modern-dotnet", `
# net-modern-dotnet | 🏃 | New shoes / on marathon day
@title 👟 🏃
- Your running shoes have a hole. And the marathon starts now. New shoes? {shake 1}
@time 10 Nov 🛑 Support ends | +1 Dec 📄 A list | +15 Dec 📦 Peak week
- 10 November. A normal Tuesday. No alarm, no message. {hot 1}
- Three weeks later, Arjun starts at ParcelPath, and opens a list. {show 2} {hot 2}
- 11 of 40 services run on a .NET version with no more fixes. {num 11 | services, no more fixes}
- And peak week is 14 days away. {show 3} {shake 3}
@scene office | Vikram, CTO ; Sanjay, security engineer
Vikram: But everything runs fine. What has really changed? {sign ✅ All green}
Sanjay: If somebody finds a hole tomorrow, it stays open. {sign 🕳️ It stays open}
Vikram: Then upgrade all eleven. This week!
- Nobody says a word. {dark}
@stall
p: My son got new shoes on the morning of his race. {table 👟🏁}
p: He came home without shoes!
@decide 11 old services, 14 days | 👟
- Now you. What do you do with the eleven?
A Upgrade all this week = One risk that you know becomes eleven that you don't. C is better: learn first.
B Wait, and say nothing = Then a hole comes, and nothing is ready. C is better: learn first.
C* Learn now, ship later = Good choice! And if a hole comes, the new version is ready.
@scene desk | Neha, developer ; Kavita, staff engineer
- December, in the test system. Neha's upgrade is green. {sign ✅ 8 → 10}
Neha: Wait. Why does it call the database all the time? {alarm}
Kavita: It starts in a new order now. {look kavita}
Kavita: Your change was right. Our checklist was too short. {alarm off} {sign 📋 One more test}
@place 🧪 Test system | +👟 First group | +👟 Next group
- In January, they go live, one small group after the other. {show 2} {ok 2}
- Is the first group fine? Then the next one goes. {show 3}
- That's slower, and it's safer. {rule Learn before peak week. | Ship after it.}
@lesson 🏃 | Know the day when support ends. | Test how it behaves. | Walk in them first
r: Put the last day of support in your calendar.
j: And test how it behaves. A green build isn't enough.
p: His new shoes are a month old now. They look terrible, and they stay on! {hop thing}
- On the page, December finds more surprises. The most expensive one hides in a night job.
`);
