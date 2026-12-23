LabFilm.kit("net-modern-dotnet", `
# net-modern-dotnet | 🏃 | New shoes / on marathon day
@title 👟 🏃
- Your old running shoes have a hole. The marathon is very soon. New shoes, today? {shake 1}
@stall
r: Two weeks before the busiest time, we found 11 services on an old .NET version. {sign 11 services on an old version}
r: Its support had ended. No more fixes, not even for security. {sign 🛑 No more security fixes}
j: Then upgrade all of them, this week!
p: My son bought new shoes for his race. He came home without shoes! {table 👟🩹}
@compare 👟 Stay on the old | ✨ Change it all now
- The old version is a risk. But you know this risk. {left No more fixes} {left One known risk}
- Changing all 11 now makes many risks that you don't know. {right New behaviour} {right 11 unknown risks}
@map a 🧪 Test place > b 1️⃣ First wave > c 2️⃣ Next wave ; a > +d 🐛 Surprise
- So they learned in December, in a test place. Real users felt nothing. {hot a} {sign December: learn}
- There, one service built well and passed its tests. But it started in a new order. {show d} {a>d found!}
- In January they shipped, one group after the other. {sign January: ship} {a>b go} {b>c go}
@decide Which version is the new standard? | 📅
- Now you. .NET 10 has long support, and .NET 11 is newer. Which one for all services?
A The newest one, always = The newest isn't always the long-term one. C is better: one long-term standard.
B Each team chooses = Then nobody knows which support ends when. C is better: one long-term standard.
C* The long-term one = Good choice! All services share one date, and you can plan for it.
@place 📅 End dates | 🧪 Tests | 👥 Small groups
- Know the end date of each version. Put it in the plan. {hot 1}
- It costs time. You read what changed, and turn it into tests. {cool 1} {hot 2}
- Upgrade early, and in small groups. {rule Upgrade early, | and in small groups.}
@lesson 🏃 | Know your end dates. | Test how it behaves, not only builds. | Walk in them first
r: Know the day when your support ends.
j: Test how it behaves. A good build isn't enough.
p: Buy the shoes early, and walk to my stall in them. Every day! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
