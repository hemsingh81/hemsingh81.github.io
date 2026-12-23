LabFilm.kit("azs-compute", `
# azs-compute | 🏠 | A whole house / for one night
@title 🧳 🏠
- You need a bed for one night. Do you buy a house? {hop 2}
@stall
r: At HorizonCloud, a small report ran every night. It had a whole machine for itself. {sign 🌙 One small report}
r: The machine waited 23 hours a day, and the bill kept running. {sign ⏳ 23 hours idle}
j: A machine of our own is safe. We control everything!
p: And who repairs the roof, for one night of sleep? {table 🏠🔧}
@place | 🏠 Own machine | +🏨 App Service | +🚕 Functions
- A virtual machine is like your own house. You control all, and repair all. {hot 1}
- App Service is like a hotel room. You bring your website, and Azure does the rest. {cool 1} {show 2}
- Functions are like a taxi. A small piece of code runs, and you pay for the ride. {show 3}
- Between them is Container Apps, for several small services. {hot 2 3}
@compare 🪜 Higher up | 🔧 Lower down
- Think of a ladder. Higher up, Azure does more. {left Less work for you}
- But you also control less up there. {left Less control}
- Lower down, you control more, and you do more. {right More control} {right More work for you}
- Put each job as high as it can go. {rule Climb high, and name | what holds you back.}
@decide A report runs once every night | 🌙
- Now you. The report needs a few minutes every night, and nothing special. Where should it run?
A On its own machine = It works, but the machine waits all day, and you must look after it. B is better: a timed job.
B* As a timed job = Good choice! It starts at night, does its work, and stops. No machine waits all day.
C On a full Kubernetes cluster = That's a big system for many containers, and it needs a team. B is better: a timed job.
@map a ⚡ Function > b 🗄️ Database ; +c ⚡ Function > b ; +d ⚡ Function > b
- One warning. High on the ladder, code can make many copies of itself. {show c} {show d}
- The database can't take endless calls. So set a limit on the copies. {shake b} {hot b}
@lesson 🏠 | Put each job as high as it can go. | Say what holds it lower. | No house for one night
r: Put each job as high on the ladder as it can go.
j: And if it must stay lower, say why.
p: For one night, take a room. Don't buy the house! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);
