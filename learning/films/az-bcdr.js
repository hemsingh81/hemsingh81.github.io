LabFilm.kit("az-bcdr", `
# az-bcdr | 🏪 | The second shop / has no oven
@title 🏪 🔥 🏪
- Two shops. If one burns down, the other one bakes. That's the plan. {hop 3}
@scene home | Kiran, operations lead
- Tuesday, 06:40. Half a packed lunch, and a phone that won't stop. {table 🥪📱} {alarm}
Kiran: Our customers can't book. Four of ten requests fail! {num 40% | of all requests fail}
Kiran: But we have a plan. It says: back in 4 hours. {sign 📄 14 pages: 4 hours}
- "So we move to the other region? Is this a failover?" asks Manoj on the phone. {look kiran}
- Four people are on the call. Nobody answers. {alarm off} {dark}
@place 1 | 🗄️ Data | +🖥️ Servers | +🏷️ Address
- They look into the other region. The data is there. Good! {ok 1}
- But there are no servers. Only an old file that should build them. {show 2} {no 2}
- And eleven apps still know only the old address. {show 3} {no 3}
@stall
p: My sister's shop has all my recipes. But she has no oven! {table 📖🏪}
r: And you learn that on the day of the fire. {sign 🔥 A bad day to learn it}
@time 06:40 🔴 Down | +11:15 🔧 Region fixed | +11:40 ✅ Back
- So they wait. At 11:15, the first region is repaired. {show 2}
- Five hours are gone. And the plan never ran. {show 3} {sign Five hours. No failover.}
@decide Everything works again. What now? | 🏙️
- Now you. The next bad Tuesday will come. What helps most?
A* Practise on a quiet day = Good choice! Then you find the missing oven before the fire.
B Write a longer plan = Nobody has tried that one, either. A is better: practise on a quiet day.
C Copy the data once more = The data was there. The rest was missing. A is better: practise on a quiet day.
@scene office | Kiran, operations lead ; Manoj, platform lead
Kiran: Nothing is broken today. And I say: failover! Start the clock. {sign ⏱️ Goal: 60 minutes}
Manoj: The other region takes bookings. And I have three new jobs on my list. {num 50 | minutes}
Kiran: Better today than on a bad Tuesday. {rule A plan is only a guess, | until you try it.}
@lesson 🏪 | Say who decides. | Keep the second place ready. | Try it before the fire
r: Say today who decides on the bad day.
j: Keep the second place ready, with everything in it.
p: I gave my sister an oven. Now her bread is better than mine! {hop thing}
- On the page, a customer has a big promise in writing. You calculate if it was ever true.
`);
